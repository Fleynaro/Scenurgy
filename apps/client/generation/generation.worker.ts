import {
  openVectorGeneration,
  LIMITS,
  pageBounds,
  sectorBounds,
  apronBounds,
} from "@scenurgy/generation-pack";
import type { Bounds, PageGeneration, Issue, PageResult } from "@scenurgy/generation-pack";
import { Telemetry } from "@scenurgy/telemetry";
import type { TraceCarrier } from "@scenurgy/telemetry";
import { telemetryOptions } from "../diagnostics/telemetry-config";
import { isComputeCommand, isWorkerTrace } from "../compute/compute-protocol";
import type { Breach } from "@scenurgy/asset-runtime";
import type { Instance } from "@scenurgy/generation-pack";
import { measureBuilding, readPacket, buffers, streetFrontFits } from "./packet";
import type { Packet, Stamp } from "./packet";
import { packBreach } from "./breach-packet";
import { prepareChannels } from "./channels";
import { intersects } from "./window";

declare const self: DedicatedWorkerGlobalScope;
const telemetry = new Telemetry("scenurgy.vector.worker", import.meta.env.DEV, telemetryOptions());
let runner: { revision: number; horizonEntries: boolean; session: PageGeneration } | undefined;
let active: { id: number; controller: AbortController } | undefined;

export interface PageWork {
  readonly stamp: Stamp;
  readonly map: unknown;
  readonly trace: TraceCarrier;
  /** Only an off-window owner response needs filtering. */
  readonly crop?: Bounds;
  /** Illumination travels once on the observer's page, never per building. */
  readonly sky?: { seed: number; hour: number; only: boolean };
}

function request(value: unknown): value is PageWork {
  if (!value || typeof value !== "object") return false;
  const { stamp, crop, trace, sky } = value as Partial<PageWork>;
  return (
    "map" in value &&
    !!stamp &&
    isWorkerTrace(trace) &&
    Number.isSafeInteger(stamp.epoch) &&
    Number.isSafeInteger(stamp.revision) &&
    Boolean((stamp as Partial<Stamp>).page) &&
    [stamp.page.x, stamp.page.z].every(
      (n) => Number.isSafeInteger(n) && Math.abs(n) <= LIMITS.pageIndex,
    ) &&
    [0, 1, 2].includes(stamp.lod) &&
    (stamp.horizonEntries === undefined || Object.is(stamp.horizonEntries, true)) &&
    (stamp.apron === undefined ||
      ([3, 5].includes(stamp.apron) && stamp.lod === 2 && !stamp.horizon && !crop && !sky)) &&
    (stamp.horizon === undefined ||
      (Object.is(stamp.horizon, true) &&
        stamp.lod === 2 &&
        !sky &&
        !crop &&
        stamp.page.x % 2 === 0 &&
        stamp.page.z % 2 === 0)) &&
    (!crop ||
      (Boolean((crop as Partial<Bounds>).min) &&
        Boolean((crop as Partial<Bounds>).max) &&
        [crop.min.x, crop.max.x, crop.min.z, crop.max.z].every(Number.isFinite) &&
        crop.max.x > crop.min.x &&
        crop.max.z > crop.min.z)) &&
    (!sky ||
      (typeof sky.only === "boolean" &&
        Number.isSafeInteger(sky.seed) &&
        Number.isFinite(sky.hour) &&
        sky.hour >= 0 &&
        sky.hour <= 24))
  );
}

/** Transferred storage must not alias the prepared map's pinned assets or
 * module-local provider caches. Clone once *after* verification and culling.
 * structuredClone preserves repeated typed-array aliases inside a packet. */
function send(id: number, data: Packet) {
  const packet = structuredClone(data);
  prepareChannels(packet);
  self.postMessage({ kind: "compute.completed", version: 1, id, output: packet }, buffers(packet));
}

async function run(id: number, work: PageWork, signal: AbortSignal) {
  const started = performance.now();
  const { stamp, sky, crop } = work;
  const { revision, page, lod } = stamp;
  const span = telemetry.start(
    stamp.apron ? "vector.apron" : stamp.horizon ? "vector.survey" : "vector.page",
    { lod, owner: !!crop },
    telemetry.extract(work.trace),
  );
  let ok = false;
  try {
    const horizonEntries = stamp.horizonEntries === true;
    if (runner?.revision !== revision || runner.horizonEntries !== horizonEntries)
      runner = {
        revision,
        horizonEntries,
        session: openVectorGeneration(work.map, horizonEntries ? { horizonEntries: true } : {}),
      };
    const light = sky
      ? await (await import("@scenurgy/generation-pack/sky")).skyFor(sky.seed, sky.hour, lod)
      : undefined;
    signal.throwIfAborted();
    const wire = (result: PageResult): Packet => ({
      stamp,
      result,
      elapsedMs: 0,
      ...(light && { sky: light }),
    });
    const raw: PageResult = sky?.only
      ? { version: 1, page, bounds: pageBounds(page), instances: [], dependencies: [], issues: [] }
      : await runner.session.page(
          {
            page,
            lod,
            ...(crop && { crop }),
            ...(stamp.horizon && { horizon: true }),
            ...(stamp.apron && { apron: stamp.apron }),
            ...(lod < 2 &&
              !crop && {
                admitStreetFront: (base: PageResult, detail: PageResult) =>
                  streetFrontFits(wire(base), wire(detail)),
              }),
          },
          signal,
        );
    signal.throwIfAborted();
    const result: PageResult = crop
      ? { ...raw, instances: raw.instances.filter((i) => intersects(i, crop)), dependencies: [] }
      : raw;
    const packet = readPacket(
      { stamp, result, elapsedMs: performance.now() - started, ...(light && { sky: light }) },
      stamp,
    );
    send(id, packet);
    ok = true;
  } catch (error) {
    if (signal.aborted) self.postMessage({ kind: "compute.cancelled", version: 1, id });
    else {
      const message = error instanceof Error ? error.message.slice(0, 400) : "Page failed.";
      const bounds = stamp.apron
        ? apronBounds(page, stamp.apron)
        : stamp.horizon
          ? sectorBounds(page)
          : pageBounds(page);
      const issue: Issue = {
        code: /budget|capacity/i.test(message) ? "budget" : "failed",
        message,
        bounds,
      };
      send(id, {
        stamp,
        elapsedMs: performance.now() - started,
        result: { version: 1, page, bounds, instances: [], dependencies: [], issues: [issue] },
      });
    }
  } finally {
    telemetry.finish(span, signal.aborted ? "cancelled" : ok ? "ok" : "error");
    if (active?.id === id) active = undefined;
  }
}

/** Immutable snapshot of just the struck occurrence. Source buffers are cloned
 * by the worker transport because the old render lease is still drawing them. */
export interface BreachWork {
  readonly kind: "building.breach";
  readonly meshes: Instance["meshes"];
  readonly hit: Breach;
  readonly trace: TraceCarrier;
}

/** @param input - Portable request. @returns Whether this is a finite blast envelope.
 * Mesh channels are checked separately inside the worker error boundary. */
function isBreach(input: unknown): input is BreachWork {
  if (!input || typeof input !== "object") return false;
  const { kind, meshes, hit, trace } = input as Partial<BreachWork>;
  return (
    kind === "building.breach" &&
    Array.isArray(meshes) &&
    isWorkerTrace(trace) &&
    !!hit &&
    Array.isArray(hit.point) &&
    (hit.point as readonly unknown[]).length === 3 &&
    hit.point.every(Number.isFinite) &&
    hit.radius > 0 &&
    hit.radius <= 8
  );
}

/** @param id - Pool ticket. @param work - Scoped transport copy.
 * @param signal - Session lifetime. @returns After transferring the verified replacement
 * or reporting a rejected cut. The planner and its source cache stay alive. */
async function fracture(id: number, work: BreachWork, signal: AbortSignal) {
  const span = telemetry.start(
    "building.fracture",
    { radius: work.hit.radius },
    telemetry.extract(work.trace),
  );
  let ok = false;
  try {
    const { breachBuilding } = await import("@scenurgy/asset-runtime");
    signal.throwIfAborted();
    measureBuilding(work.meshes, true);
    const delta = breachBuilding(work.meshes, work.hit, signal);
    const { output, transfers } = packBreach(work.meshes, delta);
    span.setAttribute("building.edited_members", delta.changed);
    span.setAttribute("building.reply_buffer_bytes", transfers.reduce((sum, t) => sum + t.byteLength, 0));
    self.postMessage({ kind: "compute.completed", version: 1, id, output }, transfers);
    ok = true;
  } catch {
    self.postMessage({
      kind: signal.aborted ? "compute.cancelled" : "compute.failed",
      version: 1,
      id,
    });
  } finally {
    telemetry.finish(span, signal.aborted ? "cancelled" : ok ? "ok" : "error");
    if (active?.id === id) active = undefined;
  }
}

self.addEventListener("message", (event: MessageEvent<unknown>) => {
  const command = event.data;
  if (!isComputeCommand(command)) return;
  const { id } = command;
  if (command.kind === "compute.cancel") {
    if (active?.id === id) active.controller.abort();
  } else if (!active && isBreach(command.input)) {
    const controller = new AbortController();
    active = { id, controller };
    void fracture(id, command.input, controller.signal);
  } else if (active || !request(command.input))
    self.postMessage({ kind: "compute.failed", version: 1, id });
  else {
    const controller = new AbortController();
    active = { id, controller };
    void run(id, command.input, controller.signal);
  }
});
