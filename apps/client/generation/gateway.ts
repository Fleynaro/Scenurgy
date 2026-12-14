import { flightProfile as traceFlight } from "./flight-profile";
import { survey, type SurveyState, type HorizonRadius } from "./horizon";
import { LIMITS } from "@scenurgy/generation-pack/authoring";
import type { Instance, Issue, Lod, Page, VectorMap } from "@scenurgy/generation-pack";
import { Telemetry } from "@scenurgy/telemetry";
import { ComputePool } from "../compute/compute-pool";
import type { ComputeWorkerPort } from "../compute/compute-pool";
import { telemetryOptions } from "../diagnostics/telemetry-config";
import type { PageWork } from "./generation.worker";
import { readPacket, packetBytes } from "./packet";
import type { Packet, PacketSky, Stamp } from "./packet";
import { pageKey, visiblePages, windowBounds } from "./window";

export type Focus = Readonly<{ center: Page; radius: 0 | 1; lod: Lod; hour: number }>;
export interface WindowRequest extends Focus {
  readonly map: VectorMap;
  readonly horizon?: HorizonRadius;
}
export interface FrameData extends WindowRequest {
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
  private forecast:
    | {
        key: string;
        task: Promise<Packet | undefined>;
        done: boolean;
      }
    | undefined;
  private readonly telemetry = new Telemetry(
    "scenurgy.vector",
    import.meta.env.DEV,
    telemetryOptions(),
  );
  constructor(
    workers: 1 | 2 = navigator.hardwareConcurrency >= 4 ? 2 : 1,
    launch: () => ComputeWorkerPort = connect,
  ) {
    this.pool = new ComputePool(launch, {
      workers,
      jobs: workers,
      bytes: LIMITS.residentBytes,
      watchdogMs: 45000,
    });
  }
  /** One entirely optional full native page, never a second GPU window.
   * @param current - Already admitted candidate whose upload blocks the next request.
   * @param page - Estimate of the catch-up address, not permission to move. */
  warm(current: FrameData, page: Page) {
    if (
      current.map.mode !== "exterior" ||
      !current.radius ||
      !current.horizon ||
      this.active ||
      this.forecast ||
      this.pool.parallelism < 2 ||
      this.epoch !== current.stats.epoch ||
      this.revision !== current.stats.revision ||
      this.document !== current.map ||
      current.stats.bytes + LIMITS.pageBytes > LIMITS.residentBytes ||
      !Number.isSafeInteger(page.x) ||
      !Number.isSafeInteger(page.z) ||
      Math.max(Math.abs(page.x), Math.abs(page.z)) >= LIMITS.pageIndex
    )
      return;
    const { lod, map } = current;
    const key = [this.revision, lod, pageKey(page), ""].join("/");
    if (this.cache.has(key)) return;
    const stamp: Stamp = { lod, page, revision: this.revision, epoch: this.epoch };
    const span = this.telemetry.start("vector.forecast", { lod });
    traceFlight?.push("forecast", { x: page.x, z: page.z, epoch: stamp.epoch });
    const task = this.pool
      .submit({
        key,
        priority: 0,
        portable: true,
        reserveBytes: 2 * LIMITS.pageBytes + LIMITS.sourceBytes,
        input: { stamp, map, trace: this.telemetry.inject(span) } satisfies PageWork,
        decode: (value) => readPacket(value, stamp, "frame"),
      })
      .then(
        (p) => (p.result.issues.length || p.sky ? undefined : p),
        () => undefined,
      );
    const candidate = { key, task, done: false };
    this.forecast = candidate;
    void task.then((packet) => {
      candidate.done = true;
      traceFlight?.push("forecastReady", {
        x: page.x,
        z: page.z,
        epoch: stamp.epoch,
        bytes: packet ? packetBytes(packet) : 0,
        build: packet?.elapsedMs ?? 0,
      });
      this.telemetry.finish(span, packet ? "ok" : "error");
    });
  }
  /** Exit may fall in the one-tick gap after publishing the current
   * candidate but before requesting the next one. Revoke only our slot. */
  discardForecast() {
    if (this.forecast) {
      const running = !this.forecast.done;
      this.forecast = undefined;
      if (running) this.pool.retireUnusedRealm();
    }
  }
  cancel() {
    this.discardForecast();
    if (!this.active) return;
    this.active.abort();
    this.active = undefined;
    // Dedicated pool: no other client or root job can lose a lease here.
    this.pool.retireUnusedRealm();
  }
  dispose() {
    this.cancel();
    this.pool.dispose();
    this.cache.clear();
    this.sectors.clear();
    this.light = undefined;
    void this.telemetry.shutdown();
  }

  async generate(request: WindowRequest, progress: (status: string) => void): Promise<FrameData> {
    const { map, center, lod, radius, hour } = request;
    // A match takes the first (observer) job's slot, never an uncharged
    // third inflight job. Mismatches and aborted experiments are retired.
    const key = [this.revision, lod, pageKey(center), ""].join("/");
    const warm = map === this.document && this.forecast?.key === key ? this.forecast : undefined;
    if (warm) this.forecast = undefined;
    this.cancel();
    const started = performance.now();
    function decode(value: unknown, stamp: Stamp, owner = false) {
      const at = traceFlight ? performance.now() : 0;
      const carrier = value as { profile?: Record<string, number> } | undefined;
      const d = traceFlight && carrier?.profile;
      if (d) delete carrier.profile;
      const p = readPacket(value, stamp, "frame");
      if (traceFlight) {
        if (d)
          traceFlight.push("page", {
            epoch: stamp.epoch,
            x: stamp.page.x,
            z: stamp.page.z,
            layer: stamp.apron ? "apron" : stamp.horizon ? "survey" : owner ? "owner" : "native",
            build: p.elapsedMs,
            ...d,
            receivedAt: performance.timeOrigin + at,
            decode: performance.now() - at,
            bytes: packetBytes(p),
          });
      }
      return p;
    }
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
    const sunKey = [map.seed, hour, lod].join("/");
    let light = map.mode === "exterior" && this.light?.key === sunKey ? this.light : undefined;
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
          const id = [revision, lod, key, extra ? [pageKey(center), radius].join(":") : ""].join(
            "/",
          );
          let packet = this.cache.get(id);
          if (!packet && warm?.key === id) {
            packet = await warm.task;
            signal.throwIfAborted();
            traceFlight?.push("forecastUsed", { epoch, hit: +!!packet });
          }
          const sample = observer && !light;
          if (packet) cacheHits++;
          const stamp: Stamp = { epoch, revision, page, lod };
          const input: PageWork = {
            ...(traceFlight && { profileAt: performance.timeOrigin + performance.now() }),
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
              decode: (value) => decode(value, stamp, extra),
            });
            workerMs += reply.elapsedMs;
            signal.throwIfAborted();
            if (reply.result.issues.length) throw new RequestIssue(reply.result.issues);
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
          signal.throwIfAborted();
          bytes += packetBytes(packet) + (observer && light ? light.bytes : 0);
          if (bytes > LIMITS.residentBytes)
            throw new RequestIssue([
              {
                code: "budget",
                message: "The visible set exceeds the resident byte limit.",
                bounds,
              },
            ]);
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
      traceFlight?.push("request", { epoch, x: center.x, z: center.z });
      await fetchPages(visible, false);
      const visibleAt = traceFlight ? performance.now() : 0;
      signal.throwIfAborted();
      const external = [...owners.values()].sort((a, b) => a.x - b.x || a.z - b.z);
      await fetchPages(external, true);
      const ownersAt = traceFlight ? performance.now() : 0;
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
                  input: {
                    stamp,
                    map,
                    trace,
                    ...(traceFlight && { profileAt: performance.timeOrigin + performance.now() }),
                  } satisfies PageWork,
                  signal,
                  decode: (value) => decode(value, stamp),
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
      traceFlight?.push("packet", {
        epoch,
        x: center.x,
        z: center.z,
        visible: visibleAt - started,
        adjacent: ownersAt - visibleAt,
        horizon: performance.now() - ownersAt,
        wall: stats.wallMs,
        cacheHits,
        workers,
        workerMs,
        bytes,
      });
      return {
        ...request,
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
