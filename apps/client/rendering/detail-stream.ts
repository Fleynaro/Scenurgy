import type { AssetLod } from "@scenurgy/asset-sdk";
import type { Telemetry, TraceCarrier } from "@scenurgy/telemetry";
import { chooseVisualLevel } from "./detail-choice";

/** The level source keeps its own authority and recipe fences. A checked CPU reply
 * is still provisional until the renderer samples the next actual camera frame. */
export interface DetailSource<T> {
  readonly levels: readonly AssetLod[];
  /** @returns Whether the original binding and its features are still current. */
  current(): boolean;
  /** @param level - Requested provider index. @param signal - Cancelled on supersession or eviction.
   * @returns The exact checked replacement, without changing any rendered object. */
  load(level: number, signal: AbortSignal): Promise<T>;
}

/** Mutable demand and independent ownership of one active resource in a small scene. */
export interface DetailSlot<T> {
  readonly source: DetailSource<T>;
  /** @returns Screen densities of the visible views in drawing-buffer pixels per metre. */
  densities(): readonly number[];
  /** @param data - Fresh result. @returns Release callback after successful atomic upload. */
  upload(data: T): () => void;
  /** Level zero must be installed before the slot joins this queue. */
  level: number;
  /** Owns this specific representation only, independent of any receiver. */
  release: () => void;
}

/**
 * One replacement reservation shared by all visible owners. Worker input is
 * processed serially. Even a simultaneous camera cut admits at most one native
 * upload per frame, and an old response cannot resurrect a disposed scene.
 * @param slots - Active level-zero leases in a bounded group.
 * @param wake - Request one render after worker delivery or a successful swap.
 * @param telemetry - Existing diagnostic scope. Idle frames create no spans.
 * @param parent - Parent trace for this group.
 * @returns Paint-boundary update, readiness and deterministic teardown.
 */
export function streamDetail<T>(
  slots: readonly DetailSlot<T>[],
  wake: () => void,
  telemetry: Telemetry,
  parent: TraceCarrier,
) {
  type Flight = {
    slot: DetailSlot<T>;
    level: number;
    controller: AbortController;
    staged?: { data: T };
  };
  let flight: Flight | undefined;
  let closed = false;
  // A broken provider must not become an unbounded retry loop. A changed
  // demand or a new view can re-admit that level.
  const failed = new Map<DetailSlot<T>, number>();
  function stop() {
    const prior = flight;
    flight = undefined;
    prior?.controller.abort();
  }
  /** @param job - Captured request identity. Even an adapter ignoring AbortSignal
   * must return through both identity and active binding checks. */
  async function stage(job: Flight) {
    const span = telemetry.start("renderer.detail.prepare", {}, telemetry.extract(parent));
    span.setAttribute("scenurgy.detail.level", job.level);
    let status: "ok" | "error" | "cancelled" = "cancelled";
    try {
      const data = await job.slot.source.load(job.level, job.controller.signal);
      if (flight !== job || closed) return;
      job.staged = { data };
      status = "ok";
      wake();
    } catch {
      if (flight !== job || closed) return;
      status = "error";
      telemetry.log("warn", "renderer.detail.load-failed", span);
      failed.set(job.slot, job.level);
      flight = undefined;
      wake();
    } finally {
      telemetry.finish(span, status);
    }
  }
  return {
    /** @returns True only after all required active levels have actually painted.
     * Call after the render reads camera controls, before the next scene draw. */
    painted(): boolean {
      if (closed) return false;
      let ready = true;
      let next: Pick<Flight, "slot" | "level"> | undefined;
      for (const slot of slots) {
        const level = slot.source.current()
          ? chooseVisualLevel(slot.source.levels, slot.level, slot.densities(), () => true)
          : undefined;
        if (failed.get(slot) !== level) failed.delete(slot);
        if (flight?.slot === slot && flight.level !== level) stop();
        if (level === slot.level) continue;
        ready = false;
        if (level === undefined || failed.has(slot)) continue;
        // The current flight may be cancelled by a *later* slot in this loop.
        // Keep the first unmet demand so an earlier owner cannot be stranded
        // after the last camera event. Allocate only when dispatching.
        if (!next) next = { slot, level };
      }
      if (flight?.staged) {
        const { slot, level, staged } = flight;
        flight = undefined;
        const span = telemetry.start("renderer.detail.swap", {}, telemetry.extract(parent));
        span.setAttribute("scenurgy.detail.level", level);
        const old = slot.release;
        try {
          slot.release = slot.upload(staged.data);
        } catch {
          failed.set(slot, level);
          telemetry.log("warn", "renderer.detail.upload-failed", span);
          telemetry.finish(span, "error");
          wake();
          return false;
        }
        // No asynchronous boundary is permitted between the successful upload
        // and retirement. No pick or frame can see both owners at once.
        slot.level = level;
        old();
        telemetry.finish(span, "ok");
        wake();
        return false;
      }
      if (next && !flight) {
        flight = { ...next, controller: new AbortController() };
        void stage(flight);
      }
      return ready && !flight;
    },
    /** Cancel staging, then release each installed native resource once. */
    dispose() {
      if (closed) return;
      closed = true;
      stop();
      for (const slot of slots) slot.release();
      failed.clear();
    },
  };
}
