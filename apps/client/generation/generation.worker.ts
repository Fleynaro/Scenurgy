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
import { readPacket, buffers } from "./packet";
import type { Packet, Stamp } from "./packet";
import { prepareChannels } from "./channels";
import { intersects } from "./window";

declare const self: DedicatedWorkerGlobalScope;
const telemetry = new Telemetry("scenurgy.vector.worker", import.meta.env.DEV, telemetryOptions());
let runner: { revision: number; session: PageGeneration } | undefined;
let active: { id: number; controller: AbortController } | undefined;

export interface PageWork {
  readonly stamp: Stamp;
  readonly map: unknown;
  readonly trace: TraceCarrier;
  readonly profileAt?: number;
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
function send(id: number, data: Packet, profile?: Record<string, number>) {
  const started = profile ? performance.now() : 0;
  const packet = structuredClone(data);
  const cloned = profile ? performance.now() : 0;
  prepareChannels(packet);
  const transfers = buffers(packet);
  if (profile) {
    const sent = performance.now();
    Object.assign(packet, {
      profile: {
        ...profile,
        clone: cloned - started,
        channels: sent - cloned,
        sendAt: sent + performance.timeOrigin,
        transfers: transfers.length,
      },
    });
  }
  self.postMessage({ kind: "compute.completed", version: 1, id, output: packet }, transfers);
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
    if (runner?.revision !== revision)
      runner = { revision, session: openVectorGeneration(work.map) };
    let prior = started;
    const stages: Record<string, number> | undefined = work.profileAt ? {} : undefined;
    const raw: PageResult = sky?.only
      ? { version: 1, page, bounds: pageBounds(page), instances: [], dependencies: [], issues: [] }
      : await runner.session.page(
          {
            page,
            lod,
            ...(crop && { crop }),
            ...(stamp.horizon && { horizon: true }),
            ...(stamp.apron && { apron: stamp.apron }),
          },
          signal,
          stages
            ? (stage) => {
                const now = performance.now();
                stages[stage] = now - prior;
                prior = now;
              }
            : undefined,
        );
    signal.throwIfAborted();
    const light = sky
      ? await (await import("@scenurgy/generation-pack/sky")).skyFor(sky.seed, sky.hour, lod)
      : undefined;
    signal.throwIfAborted();
    const result: PageResult = crop
      ? { ...raw, instances: raw.instances.filter((i) => intersects(i, crop)), dependencies: [] }
      : raw;
    const checkAt = work.profileAt ? performance.now() : 0;
    const packet = readPacket(
      { stamp, result, elapsedMs: performance.now() - started, ...(light && { sky: light }) },
      stamp,
    );
    send(
      id,
      packet,
      work.profileAt
        ? {
            ...stages,
            startAt: performance.timeOrigin + started,
            submitAt: work.profileAt,
            check: performance.now() - checkAt,
          }
        : undefined,
    );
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

self.addEventListener("message", (event: MessageEvent<unknown>) => {
  const command = event.data;
  if (!isComputeCommand(command)) return;
  const { id } = command;
  if (command.kind === "compute.cancel") {
    if (active?.id === id) active.controller.abort();
  } else if (active || !request(command.input))
    self.postMessage({ kind: "compute.failed", version: 1, id });
  else {
    const controller = new AbortController();
    active = { id, controller };
    void run(id, command.input, controller.signal);
  }
});
