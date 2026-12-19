import { survey, type SurveyState, type HorizonRadius } from "./horizon";
import { LIMITS } from "@scenurgy/generation-pack/authoring";
import type { Bounds, Instance, Issue, Lod, Page, VectorMap } from "@scenurgy/generation-pack";
import { Telemetry } from "@scenurgy/telemetry";
import { ComputePool } from "../compute/compute-pool";
import type { ComputeWorkerPort } from "../compute/compute-pool";
import { telemetryOptions } from "../diagnostics/telemetry-config";
import type { BuildingDelta, Breach } from "@scenurgy/asset-runtime";
import type { BreachWork, PageWork } from "./generation.worker";
import { measureBuilding, readPacket, packetBytes, PAGE_BYTE_BUDGET_MESSAGE } from "./packet";
import type { Packet, PacketSky, Stamp } from "./packet";
import { pageKey, visiblePages, windowBounds } from "./window";

export type Focus = Readonly<{ center: Page; radius: 0 | 1; lod: Lod; hour: number }>;
export interface WindowRequest extends Focus {
  readonly map: VectorMap;
  readonly horizon?: HorizonRadius;
  /** Optional mixed foreground: keep the observer's page at Near and
   * its eight neighbours and outside owners at Mid, never eight more
   * inspection pages. Omitted for uniform editor/export requests. */
  readonly focusDetail?: boolean;
}
export interface FrameData extends WindowRequest {
  /** Desired Near for the next handoff when this frame itself is admitted at Mid. */
  readonly requestedLod?: 0;
  /** One fixed preview choice on the owning gateway, never part of the authored map. */
  readonly horizonEntries?: true;
  readonly instances: readonly Instance[];
  readonly sky?: PacketSky;
  /** Purely visual: no collisions, interactions or picking. */
  readonly surround?: readonly Instance[];
  readonly apron?: Instance;
  readonly stats: Readonly<{
    epoch: number;
    revision: number;
    pages: number;
    owners: number;
    bytes: number;
    workers: number;
    workerMs: number;
    wallMs: number;
    cacheHits: number;
    horizon?: SurveyState["stats"];
  }>;
}

export class RequestIssue extends Error {
  constructor(readonly issues: readonly Issue[]) {
    super(issues.map((i) => [i.source, i.message].filter(Boolean).join(": ")).join(" · "));
  }
}

/** A complete foreground window did not fit. Keep this distinct from an
 * individual packet, terrain survey or source-document budget refusal:
 * only a change to the across-page geometry policy can address this gate. */
export class WindowCapacityIssue extends RequestIssue {
  /** @param bounds - Requested window, while the last successful lease remains live. */
  constructor(bounds: Bounds) {
    super([
      {
        code: "budget",
        message: "The visible set exceeds the resident byte limit.",
        bounds,
      },
    ]);
  }
}

/** @param reply - Frame-validated response for the current full observer job.
 * @returns Whether this is the worker's exact empty packet-size refusal, not
 * a rejected stamp, source/owner/window capacity failure or partial geometry. */
function isObserverByteRefusal(reply: Packet): boolean {
  const { issues, instances, dependencies } = reply.result;
  return !reply.sky && instances.length === 0 && dependencies.length === 0 &&
    issues.length === 1 && issues[0]?.code === "budget" &&
    issues[0].message === PAGE_BYTE_BUDGET_MESSAGE;
}

interface GenerationPolicy {
  /** Permit one genuine Mid page only for a Fly handoff in exterior single-page Detail only. */
  readonly allowObserverMidFallback?: true;
}

/** A single coordinator per MPA document. Unrelated World compute handlers
 * cannot be installed here, even by a stale page or a malformed Worker. */
function connect(): ComputeWorkerPort {
  const worker = new Worker(new URL("./generation.worker.ts", import.meta.url), { type: "module" });
  return {
    listen(receive, fail) {
      worker.onmessage = (event: MessageEvent<unknown>) => {
        receive(event.data);
      };
      worker.onmessageerror = worker.onerror = fail;
    },
    send(command, transfer) {
      worker.postMessage(command, [...transfer]);
    },
    dispose() {
      worker.terminate();
    },
  };
}

/** Foreground first. Extra owners are one hop, ordered and clipped. Each
 * job can own a packet, a transfer clone and a bounded source document.
 * Only a successful request replaces the last live geometry cache. */
export class VectorGateway {
  private epoch = 0;
  private revision = 0;
  private document: VectorMap | undefined;
  private active: AbortController | undefined;
  private sectors = new Map<string, Packet>();
  private cache = new Map<string, Packet>();
  // A light sample follows the sun, not the observer. Coupling it to the
  // centre page invalidated two otherwise identical pages at every handoff.
  private light: { key: string; sky: PacketSky; bytes: number } | undefined;
  private readonly pool: ComputePool;
  private readonly horizonEntries: boolean;
  private readonly telemetry = new Telemetry(
    "scenurgy.vector",
    import.meta.env.DEV,
    telemetryOptions(),
  );
  constructor(
    workers: 1 | 2 = navigator.hardwareConcurrency >= 4 ? 2 : 1,
    launch: () => ComputeWorkerPort = connect,
    options: Readonly<{ horizonEntries?: true }> = {},
  ) {
    this.horizonEntries = options.horizonEntries === true;
    this.pool = new ComputePool(launch, {
      workers,
      jobs: workers,
      bytes: LIMITS.residentBytes,
      watchdogMs: 45000,
    });
  }
  cancel() {
    if (!this.active) return;
    this.active.abort();
    this.active = undefined;
    // Dedicated pool: no other client or root job can lose a lease here.
    this.pool.retireUnusedRealm();
  }
  /** During initial City mount the non-active planner holds no authority over the admitted packet. */
  releaseIdleWorkers() {
    if (!this.active) this.pool.retireUnusedRealm();
  }

  /** @param target - Currently visible instance, never the whole page.
   * @param hit - Local-space impact. @param signal - Mount and stream lifetime.
   * @returns A validated, still unpublished candidate and its resident charge. */
  async breach(target: Instance, hit: Breach, signal: AbortSignal) {
    const span = this.telemetry.start("city.breach", { occurrence: target.id, provider: target.providerId });
    let ok = false;
    try {
      signal.throwIfAborted();
      const input: BreachWork = {kind:"building.breach",meshes:target.meshes,hit,trace:this.telemetry.inject(span)};
      const reply = await this.pool.submit({
        key: "breach/" + target.id, priority: 3, portable: true,
        reserveBytes: 3 * LIMITS.pageBytes, input, signal,
        decode(value) {
          if (!value || typeof value !== "object") throw Error("Missing building replacement");
          const delta = value as BuildingDelta;
          if (!Array.isArray(delta.meshes) || !Array.isArray(delta.debris) ||
              (delta.span && (![delta.span.x,delta.span.z,delta.span.yMin,delta.span.yMax,
                delta.span.halfWidth,delta.span.halfLength,delta.span.yaw,delta.span.deck].every(Number.isFinite) ||
                (delta.span.upright!==undefined&&delta.span.upright!==true) ||
                delta.span.halfWidth<=0 || delta.span.halfLength<=0 || delta.span.yMin>=delta.span.yMax)) ||
              delta.debris.length > 48 || !Number.isSafeInteger(delta.changed) || delta.changed < 0 ||
              !Number.isSafeInteger(delta.panes) || delta.panes < 0 || delta.panes > delta.changed ||
              delta.debris.some((b:BuildingDelta["debris"][number]) => typeof b.stock !== "string" ||
                ![b.x,b.z,b.yMin,b.yMax,b.halfWidth,b.halfLength,b.yaw].every(Number.isFinite) ||
                b.halfWidth <= 0 || b.halfLength <= 0 || b.yMax <= b.yMin))
            throw Error("Invalid building replacement");
          return {delta, bytes:measureBuilding(delta.meshes,false).bytes};
        }
      });
      ok = true;
      return reply;
    } finally {
      this.telemetry.finish(span,signal.aborted?"cancelled":ok?"ok":"error");
    }
  }

  dispose() {
    this.cancel();
    this.pool.dispose();
    this.cache.clear();
    this.sectors.clear();
    this.light = undefined;
    void this.telemetry.shutdown();
  }

  /** @param request - Map, signed center and desired visual geometry; the map is never mutated.
   * @param progress - Synchronous status callback; it may cancel this transaction.
   * @param policy - Opt-in Fly policy. Ordinary Generate and other callers remain strict.
   * @returns An atomic window with the actual admitted LOD and any distinct desired Near LOD. */
  async generate(
    request: WindowRequest,
    progress: (status: string) => void,
    policy: GenerationPolicy = {},
  ): Promise<FrameData> {
    this.cancel();
    const { map, center, lod, radius, hour } = request;
    const entries = this.horizonEntries ? { horizonEntries: true as const } : {};
    const started = performance.now();
    const visible = visiblePages(center, radius);
    const bounds = windowBounds(center, radius);
    const keys = new Set(visible.map(pageKey));
    if (this.document !== map) {
      this.document = map;
      this.revision++;
    }
    const epoch = ++this.epoch,
      revision = this.revision;
    const span = this.telemetry.start("vector.window", { lod, radius });
    const controller = new AbortController();
    this.active = controller;
    const { signal } = controller;
    const trace = this.telemetry.inject(span);
    const workers = this.pool.parallelism;
    const next = new Map<string, Packet>();
    let effectiveLod = lod;
    const permitsObserverMid = policy.allowObserverMidFallback === true &&
      map.mode === "exterior" && radius === 0 && lod === 0 &&
      !request.horizon && !request.focusDetail;
    const lightKey = (tier: Lod) => [map.seed, hour, tier].join("/");
    let sunKey = lightKey(effectiveLod);
    const cachedLight = () => map.mode === "exterior" && this.light?.key === sunKey
      ? this.light
      : undefined;
    let light = cachedLight();
    const owners = new Map<string, Page>();
    const byPage = new Map<string, Packet>();
    const ids = new Set<string>();
    let bytes = 0,
      workerMs = 0,
      cacheHits = 0;
    let outcome: "ok" | "error" | "cancelled" = "error";
    const fetchPages = async (addresses: readonly Page[], extra: boolean) => {
      let index = 0;
      const perform = async () => {
        for (let page = addresses[index++]; page; page = addresses[index++]) {
          signal.throwIfAborted();
          const key = pageKey(page);
          const observer = key === pageKey(center) && map.mode === "exterior";
          // The signed page/tier pair owns its own result, cache key and
          // lighting request. An accepted Mid packet must never look like Near
          // to the decoder or inherit a Near sky-only cache ticket.
          const acquire = async (pageLod: Lod) => {
            signal.throwIfAborted();
            const id = [
              revision,
              pageLod,
              key,
              extra ? [pageKey(center), radius].join(":") : "",
              ...(this.horizonEntries ? ["entries-v1"] : []),
            ].join("/");
            let packet = this.cache.get(id);
            const sample = observer && !light;
            if (packet) cacheHits++;
            const stamp: Stamp = { epoch, revision, page, lod: pageLod, ...entries };
            const input: PageWork = {
              stamp,
              map,
              trace,
              ...(extra && { crop: bounds }),
              ...(sample && { sky: { seed: map.seed, hour, only: !!packet } }),
            };
            if (!packet || sample) {
              const reply = await this.pool.submit({
                key: id,
                priority: observer ? 3 : extra ? 1 : 2,
                portable: true,
                reserveBytes: 2 * LIMITS.pageBytes + LIMITS.sourceBytes,
                input,
                signal,
                decode: (value) => readPacket(value, stamp, "frame"),
              });
              workerMs += reply.elapsedMs;
              signal.throwIfAborted();
              if (reply.result.issues.length)
                return { kind: "refused", reply } as const;
              if (sample) {
                if (!reply.sky) throw Error("Missing light sample for the observer page.");
                // Split ownership, not buffers: only one sky lives across all
                // pages. A time-only response must never replace geometry.
                const geometry = { stamp, result: reply.result, elapsedMs: reply.elapsedMs };
                light = {
                  key: sunKey,
                  sky: reply.sky,
                  bytes: packetBytes(reply) - packetBytes(geometry),
                };
                packet ??= geometry;
              } else packet = reply;
            }
            return { kind: "admitted", id, packet } as const;
          };
          const pageLod = request.focusDetail && effectiveLod === 0 && !observer ? 1 : effectiveLod;
          let admission = await acquire(pageLod);
          if (
            admission.kind === "refused" &&
            permitsObserverMid &&
            observer && !extra && pageLod === 0 &&
            isObserverByteRefusal(admission.reply)
          ) {
            // Stay in this window transaction and cancellation signal; this is
            // the only attempt at Mid, even if it is itself refused. Outside
            // owners are resolved at Mid only after the observer is admitted.
            effectiveLod = 1;
            sunKey = lightKey(effectiveLod);
            light = cachedLight();
            span.addEvent("vector.observer_mid_retry", { reason: "page-byte-budget" });
            progress("Near exceeded the page budget · Preparing Mid");
            admission = await acquire(effectiveLod);
          }
          if (admission.kind === "refused") throw new RequestIssue(admission.reply.result.issues);
          const { id, packet } = admission;
          signal.throwIfAborted();
          bytes += packetBytes(packet) + (observer && light ? light.bytes : 0);
          if (bytes > LIMITS.residentBytes) throw new WindowCapacityIssue(bounds);
          for (const item of packet.result.instances) {
            if (ids.has(item.id))
              throw new RequestIssue([
                {
                  code: "conflict",
                  source: item.id,
                  message: "Two pages returned the same owner.",
                  bounds,
                },
              ]);
            ids.add(item.id);
          }
          if (!extra)
            for (const p of packet.result.dependencies) {
              const owner = pageKey(p);
              if (!keys.has(owner)) owners.set(owner, p);
            }
          if (owners.size > LIMITS.dependencyPages)
            throw new RequestIssue([
              { code: "budget", message: "Too many external owners in the visible set.", bounds },
            ]);
          next.set(id, packet);
          byPage.set(key, packet);
          progress(
            [
              extra ? "Resolving owners" : "Building pages",
              byPage.size,
              "of",
              visible.length + owners.size,
            ].join(" "),
          );
        }
      };
      await Promise.all(Array.from({ length: Math.min(workers, addresses.length) }, perform));
    };
    try {
      await fetchPages(visible, false);
      signal.throwIfAborted();
      const external = [...owners.values()].sort((a, b) => a.x - b.x || a.z - b.z);
      await fetchPages(external, true);
      signal.throwIfAborted();
      // Ordering is spatial, not dependent on wall time or the worker count.
      const instances = [...visible, ...external].flatMap(
        (p) => byPage.get(pageKey(p))?.result.instances ?? [],
      );
      const distant =
        map.mode === "exterior" && request.horizon
          ? await survey({
              epoch,
              revision,
              ...entries,
              center,
              detail: keys,
              native: ids,
              radius: request.horizon,
              signal,
              workers,
              available: LIMITS.residentBytes - bytes,
              cache: this.sectors,
              progress,
              load: (stamp, key) =>
                this.pool.submit({
                  key,
                  priority: 0,
                  portable: true,
                  reserveBytes: 2 * LIMITS.pageBytes + LIMITS.sourceBytes,
                  input: { stamp, map, trace } satisfies PageWork,
                  signal,
                  decode: (value) => readPacket(value, stamp, "frame"),
                }),
            })
          : undefined;
      signal.throwIfAborted();
      bytes += distant?.stats.bytes ?? 0;
      workerMs += distant?.stats.workerMs ?? 0;
      this.sectors = distant?.packets ?? new Map<string, Packet>();
      const sky = light?.sky;
      this.light = light;
      this.cache = next;
      outcome = "ok";
      if (effectiveLod !== lod) span.setAttribute("scenurgy.vector.admitted_lod", effectiveLod);
      const stats = {
        epoch,
        revision,
        pages: visible.length,
        owners: external.length,
        workers,
        bytes,
        cacheHits,
        ...(distant && { horizon: distant.stats }),
        wallMs: performance.now() - started,
        workerMs,
      };
      return {
        ...request,
        lod: effectiveLod,
        ...(effectiveLod !== lod && { requestedLod: 0 as const }),
        ...entries,
        instances,
        stats,
        ...(sky && { sky }),
        ...(distant && { surround: distant.instances }),
        ...(distant?.apron && { apron: distant.apron }),
      };
    } catch (e) {
      if (signal.aborted) outcome = "cancelled";
      if (this.active === controller) this.cancel();
      throw e;
    } finally {
      if (this.active === controller) this.active = undefined;
      this.telemetry.finish(span, outcome);
    }
  }
}
