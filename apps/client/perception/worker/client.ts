import { canonicalJson } from "@scenurgy/contracts";
import type { Telemetry, TraceCarrier } from "@scenurgy/telemetry";
import type { ComputePool } from "../../compute/compute-pool";
import { logicalFields } from "../../compute/logic/logic-input";
import { sameOpticalStamp } from "../static-rays";
import type { OpticalStamp, OpticalRayResult } from "../static-rays";
import {
  decodeOpticalRayResult,
  decodeOpticalSegments,
  decodeOpticalStamp,
  opticalMetadataLimits,
  opticalWorkerLimits,
  packOpticalSnapshot,
} from "./wire";
import type { OpticalSegment, OpticalWork, WorkerOpticalSnapshot } from "./wire";

/** Missing/stale/retired execution returns no partial identities. Individual geometric uncertainty
 * such as an unknown coverage interval remains a separate result for the corresponding ray. */
export type WorkerOpticalReading =
  | {
      readonly kind: "Observed";
      readonly stamp: OpticalStamp;
      readonly rays: readonly OpticalRayResult[];
    }
  | {
      readonly kind: "Unknown";
      readonly reason: "Cancelled" | "StaleSnapshot" | "WorkerUnavailable";
    };

/** @param pool - Existing shared compute owner; the lease may never terminate it.
 * @param telemetry - Host OTel facade. @param snapshot - Independent full optical coverage and pinned geometry.
 * @param current - Authoritative latest live stamp, including session/geometry/pose replacement.
 * @param lifetime - Cancels installation and every accepted query.
 * @param parent - Optional enclosing trace. @returns A lease after worker construction and live acknowledgment.
 * Stale installations reject. A later worker replacement, slot eviction or stale batch yields unknown evidence. */
export async function installWorkerOptics(
  pool: ComputePool,
  telemetry: Telemetry,
  snapshot: WorkerOpticalSnapshot,
  current: () => OpticalStamp | undefined,
  lifetime: AbortSignal,
  parent?: TraceCarrier,
) {
  lifetime.throwIfAborted();
  const stamp = Object.freeze(decodeOpticalStamp(snapshot.stamp)),
    lease = crypto.randomUUID(),
    local = new AbortController();
  const live = () => sameOpticalStamp(stamp, current());
  if (!live()) throw new Error("Optical snapshot changed before install");
  const owned = packOpticalSnapshot(snapshot);
  // Capture allowed attribution independently before the first await. A worker may not attribute
  // a ray to an instance/part/slot outside the exact membership submitted by this lease.
  const faces = new Set(
    snapshot.instances.flatMap((i) =>
      i.prepared.construction.slots.map((s) => JSON.stringify([i.id, s.part, s.id])),
    ),
  );
  let retired = false;
  /** @param action - Registry operation. @param metadata - Bounded immutable wire text.
   * @param buffers - Private transfer copies. @param reservation - Combined source/scratch/output accounting.
   * @param signal - Lifetime of this individual job. @param read - Task-specific decoder executed inside pool ownership.
   * @returns Validated result from a child of this exact dispatch span. */
  async function dispatch<T>(
    action: OpticalWork["action"],
    metadata: string,
    buffers: ArrayBuffer[],
    reservation: number,
    signal: AbortSignal | undefined,
    read: (raw: unknown) => T,
  ): Promise<T> {
    const span = telemetry.start(
      "perception.optics." + action,
      {},
      parent ? telemetry.extract(parent) : undefined,
    );
    const trace = telemetry.inject(span);
    let ok = false;
    try {
      const work: OpticalWork = {
        kind: "optics.static",
        version: 1,
        action,
        lease,
        metadata,
        buffers,
        trace,
      };
      const result = await pool.submit({
        key: "world.optics." + action,
        priority: 0,
        input: work,
        transfer: buffers,
        reserveBytes: reservation,
        ...(signal && { signal }),
        observe: () => telemetry.observe("compute.dispatch", telemetry.extract(trace)),
        decode: (raw) => {
          const r = logicalFields(raw, ["action", "lease", "traceId", "spanId", "parent", "data"]);
          if (
            r.action !== action ||
            r.lease !== lease ||
            r.traceId !== span.spanContext().traceId ||
            r.parent !== trace.traceparent ||
            typeof r.spanId !== "string" ||
            !/^[a-f0-9]{16}$/u.test(r.spanId) ||
            r.spanId === span.spanContext().spanId
          )
            throw new RangeError("Mismatched optical worker reply");
          return read(r.data);
        },
      });
      ok = true;
      return result;
    } finally {
      telemetry.finish(span, signal?.aborted ? "cancelled" : ok ? "ok" : "error");
    }
  }
  /** Release is scoped by token. A racing old release must never destroy a newer worker snapshot. */
  function dispose(): void {
    if (retired) return;
    retired = true;
    local.abort();
    lifetime.removeEventListener("abort", dispose);
    // Failure to enqueue this message cannot retain unbounded resources. The worker has
    // exactly one capped slot; the next install replaces it and realm teardown always frees it.
    void dispatch("release", "null", [], 256, undefined, (raw) => {
      if (logicalFields(raw, ["kind"]).kind !== "Released")
        throw new Error("Invalid optical release");
    }).catch(() => {});
  }
  lifetime.addEventListener("abort", dispose, { once: true });
  try {
    const bytes = owned.buffers.reduce((n, b) => n + b.byteLength, 0);
    await dispatch(
      "install",
      owned.metadata,
      owned.buffers,
      2 * bytes + owned.metadata.length * 4 + owned.triangles * 1024 + 4096,
      local.signal,
      (raw) => {
        const r = logicalFields(raw, ["kind", "stamp"]);
        if (r.kind !== "Installed" || !sameOpticalStamp(stamp, decodeOpticalStamp(r.stamp)))
          throw new RangeError("Mismatched installed optical snapshot");
      },
    );
    local.signal.throwIfAborted();
    if (!live()) throw new Error("Optical snapshot changed during install");
  } catch (error) {
    dispose();
    throw error;
  }
  return {
    dispose,
    /** @param input - Ordered privileged eye-to-sample segments. @param signal - Optional per-batch cancellation.
     * @returns An immutable-stamp observation at the release barrier, or classified ignorance with no hidden attribution.
     * An invalid request is rejected before dispatch. No synchronous fallback can bypass the producer's work envelope. */
    async query(
      input: readonly OpticalSegment[],
      signal?: AbortSignal,
    ): Promise<WorkerOpticalReading> {
      const job = signal ? AbortSignal.any([local.signal, signal]) : local.signal;
      const cancelled = () => job.aborted;
      if (cancelled()) return { kind: "Unknown", reason: "Cancelled" };
      if (!live()) return { kind: "Unknown", reason: "StaleSnapshot" };
      const segments = decodeOpticalSegments(input);
      for (const r of segments) {
        const length = Math.hypot(r.from[0] - r.to[0], r.from[1] - r.to[1], r.from[2] - r.to[2]);
        if (length <= 1e-7 || length > 1000)
          throw new RangeError("Optical segment outside worker profile");
      }
      try {
        const rays = await dispatch(
          "batch",
          canonicalJson({ expected: stamp, segments }, opticalMetadataLimits),
          [],
          opticalWorkerLimits.metadata,
          job,
          (raw) => {
            if (typeof raw === "object" && raw && "kind" in raw && raw.kind === "Unavailable")
              return undefined;
            const row = logicalFields(raw, ["kind", "stamp", "results"]);
            if (
              row.kind !== "Observed" ||
              !sameOpticalStamp(stamp, decodeOpticalStamp(row.stamp)) ||
              !Array.isArray(row.results) ||
              row.results.length !== segments.length
            )
              throw new RangeError("Invalid optical batch reply");
            const hits: readonly unknown[] = row.results;
            return segments.map((segment, i) => {
              const r = decodeOpticalRayResult(hits[i], segment);
              if (
                r.kind === "Blocked" &&
                !faces.has(JSON.stringify([r.surface.instance, r.surface.part, r.surface.slot]))
              )
                throw new RangeError("Unknown optical attribution");
              return r;
            });
          },
        );
        // A pose tick can advance while the worker owns a perfectly valid historical result.
        // Discard the entire result before any old privileged surface can reach a live caller.
        if (cancelled()) return { kind: "Unknown", reason: "Cancelled" };
        if (!live()) return { kind: "Unknown", reason: "StaleSnapshot" };
        return rays
          ? { kind: "Observed", stamp, rays }
          : { kind: "Unknown", reason: "WorkerUnavailable" };
      } catch {
        return {
          kind: "Unknown",
          reason: cancelled() ? "Cancelled" : !live() ? "StaleSnapshot" : "WorkerUnavailable",
        };
      }
    },
  };
}
