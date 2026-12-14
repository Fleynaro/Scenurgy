import { validateAssetBounds } from "@scenurgy/asset-sdk";
import type { AssetBounds } from "@scenurgy/asset-sdk";
import { parseDurableId } from "@scenurgy/contracts";
import type { DurableId, Vec3 } from "@scenurgy/contracts";
import type { OperationObservation } from "@scenurgy/telemetry";
import { captureTriangles, subtract, validPoint } from "./geometry";
import type { OpticalAttribution, OpticalFacet, StaticOpticalInstance } from "./geometry";
import { coveredPrefix, crossingTolerance, intersect, interval } from "./intersections";
import type { Crossing, Segment } from "./intersections";
import { buildPatchIndex } from "./patch-index";
import type { PatchNode } from "./patch-index";
import { countOpticalWork } from "./work";

export type { OpticalAttribution, StaticOpticalInstance } from "./geometry";

/** A coherent host capture. Pose/coverage epochs may change without a durable World event. */
export interface OpticalStamp {
  /** Distinguish two Worlds or timelines that reuse frame names and numerical counters. */
  readonly world: DurableId;
  readonly timeline: DurableId;
  /** Coordinate basis of every captured triangle, coverage cell and endpoint. */
  readonly frame: DurableId;
  /** World head from which the static resources were projected. */
  readonly worldRevision: number;
  /** Coherent pose/physics observation tick in this session. */
  readonly tick: number;
  /** Advance on changed geometry, poses, coverage, or session replacement. */
  readonly snapshotEpoch: number;
}
/** @param a - Stamp of the certified capture. @param b - Latest live stamp if still available.
 * @returns Whether a result may describe the same optical frame, including transient pose and coverage. */
export function sameOpticalStamp(a: OpticalStamp, b: OpticalStamp | undefined): boolean {
  return (
    b !== undefined &&
    a.world === b.world &&
    a.timeline === b.timeline &&
    a.frame === b.frame &&
    a.worldRevision === b.worldRevision &&
    a.tick === b.tick &&
    a.snapshotEpoch === b.snapshotEpoch
  );
}
/** Private evidence receiver; neither the actor nor the display sees source indices. */
type RecordFacet = (source: OpticalFacet) => void;

/** A single privileged point-to-point query, not an actor-facing observation. */
export interface OpticalRay {
  /** Reject stale requests before returning any spatial attribution. */
  readonly expected: OpticalStamp;
  /** Closed eye-to-sample segment in the captured frame (metres). */
  readonly from: Vec3;
  readonly to: Vec3;
}
/** Unknown discloses no potential hidden blockers. Known results refer only to this segment. */
export type OpticalRayResult =
  | { readonly kind: "Clear"; readonly transmission: number; readonly crossings: number }
  | {
      readonly kind: "Blocked";
      readonly surface: OpticalAttribution;
      readonly distance: number;
      /** Incoming fraction immediately before the opaque terminal hit. Older producers may omit it. */
      readonly incidentTransmission?: number;
      readonly transmission: 0;
      readonly crossings: number;
    }
  | {
      readonly kind: "Unknown";
      readonly reason:
        | "StaleSnapshot"
        | "CoverageGap"
        | "AmbiguousCrossing"
        | "UnsupportedOptics"
        | "WorkBudget"
        | "HitBudget"
        | "NumericalRange";
    };
/** Ordered eye-to-sample segment for either a reference or worker batch in local metres. */
export type OpticalSegment = { readonly from: Vec3; readonly to: Vec3 };

/** Missing/stale/retired execution returns no partial identities. Individual geometric uncertainty
 * such as an unknown coverage interval remains a separate result for the corresponding ray. */
export type OpticalBatchReading =
  | {
      readonly kind: "Observed";
      readonly stamp: OpticalStamp;
      readonly rays: readonly OpticalRayResult[];
    }
  | {
      readonly kind: "Unknown";
      readonly reason: "Cancelled" | "StaleSnapshot" | "WorkerUnavailable" | "AdmissionBusy";
    };

export interface OpticalProfile {
  /** Maximum ray length in metres and bound on BVH/triangle probes per call. */
  readonly maxDistance: number;
  readonly maxVisits: number;
  /** Raw triangle hits before seam deduplication, so repeated geometry cannot evade the cap. */
  readonly maxHits: number;
}
/** Adapter for explicitly parented low-cardinality project OpenTelemetry spans. */
type Observer = (name: string) => Pick<OperationObservation, "finish">;
interface Work {
  visits: number;
  hits: number;
}

/**
 * Build a synchronous, read-only optical reference service. This reports
 * propagation along one segment, not detection/recognition or an actor's view.
 * A positive clear result requires host-certified complete optical coverage
 * over the entire ray. Missing coverage *after* a proven blocker is irrelevant.
 * @param stamp - Frame, World revision, tick and exact optical snapshot version.
 * @param covered - Individually complete optical cells at that stamp; not object bounds.
 * @param instances - All relevant resident occluders within those cells, including non-targets.
 * @param profile - Trusted distance, work and allocation caps.
 * @param observe - Optional tracing adapter; failure must not change the optical result.
 * @returns A reusable query closure over detached geometry and coverage. No World or Babylon writes.
 */
export function createStaticOpticalRays(
  stamp: OpticalStamp,
  covered: readonly AssetBounds[],
  instances: readonly StaticOpticalInstance[],
  profile: OpticalProfile = { maxDistance: 1000, maxVisits: 120000, maxHits: 512 },
  observe?: Observer,
): (query: OpticalRay, recordFacet?: RecordFacet) => OpticalRayResult {
  return createPatchOpticalRays(
    stamp,
    covered,
    () => {
      const root = buildPatchIndex(captureTriangles(instances));
      return root ? [root] : [];
    },
    profile,
    observe,
  );
}

/** Host-private common tracer over already checked, detached optical patches.
 * Using one hit stream preserves real ordering, material attenuation, seam
 * deduplication and global work budgets across static and moving indexes. */
export function createPatchOpticalRays(
  stamp: OpticalStamp,
  covered: readonly AssetBounds[],
  prepare: () => readonly PatchNode[],
  profile: OpticalProfile = { maxDistance: 1000, maxVisits: 120000, maxHits: 512 },
  observe?: Observer,
): (query: OpticalRay, recordFacet?: RecordFacet) => OpticalRayResult {
  parseDurableId(stamp.world, "/optics/world");
  parseDurableId(stamp.timeline, "/optics/timeline");
  parseDurableId(stamp.frame, "/optics/frame");
  const pinned = { ...stamp },
    limits = { ...profile };
  if (
    ![stamp.worldRevision, stamp.tick, stamp.snapshotEpoch].every(
      (n) => Number.isSafeInteger(n) && n >= 0,
    ) ||
    !Number.isFinite(limits.maxDistance) ||
    limits.maxDistance <= 0 ||
    limits.maxDistance > 100000 ||
    !Number.isSafeInteger(limits.maxHits) ||
    limits.maxHits < 1 ||
    limits.maxHits > 50000 ||
    !Number.isSafeInteger(limits.maxVisits) ||
    limits.maxVisits < 1 ||
    limits.maxVisits > 150000 ||
    covered.length > 512
  )
    throw new RangeError("Invalid optical snapshot or work profile");
  const cells = covered.map((cell) => {
    validateAssetBounds(cell, "/optics/coverage");
    if (!validPoint(cell.min) || !validPoint(cell.max))
      throw new RangeError("Coverage outside optical frame precision");
    return structuredClone(cell);
  });
  const roots = prepare();

  const trace = (query: OpticalRay, work: Work, recordFacet?: RecordFacet): OpticalRayResult => {
    const expected = query.expected;
    if (!sameOpticalStamp(pinned, expected)) return { kind: "Unknown", reason: "StaleSnapshot" };
    if (!validPoint(query.from) || !validPoint(query.to))
      throw new RangeError("Invalid optical endpoints");
    const delta = subtract(query.to, query.from),
      length = Math.hypot(...delta);
    if (length <= crossingTolerance || length > limits.maxDistance)
      throw new RangeError("Optical segment outside profile");
    const ray: Segment = {
      origin: query.from,
      direction: [delta[0] / length, delta[1] / length, delta[2] / length],
      length,
    };
    const prefix = coveredPrefix(ray, cells);
    if (prefix === 0) return { kind: "Unknown", reason: "CoverageGap" };
    const hits: Crossing[] = [];
    const stack: PatchNode[] = [...roots];
    while (stack.length > 0) {
      const node = stack.pop();
      if (node === undefined) break;
      if (++work.visits > limits.maxVisits) return { kind: "Unknown", reason: "WorkBudget" };
      const bounds = interval(ray, node.bounds);
      if (bounds === undefined || bounds[0] > prefix) continue;
      if (node.kind === "branch") {
        stack.push(node.left, node.right);
        continue;
      }
      for (const tri of node.triangles) {
        if (++work.visits > limits.maxVisits) return { kind: "Unknown", reason: "WorkBudget" };
        // An explicitly nonoptical construction slot neither blocks nor reveals its owner.
        if (tri.response.kind === "ignored") continue;
        const hit = intersect(ray, tri);
        if (hit === undefined || hit.distance > prefix) continue;
        if (++work.hits > limits.maxHits) return { kind: "Unknown", reason: "HitBudget" };
        hits.push(hit);
      }
    }
    hits.sort((a, b) => a.distance - b.distance);
    let throughput = 1,
      crossings = 0;
    for (let i = 0; i < hits.length; ) {
      const first = hits[i];
      if (first === undefined) throw new Error("Missing sorted optical hit");
      const surface = first.triangle.face;
      if (prefix < length && first.distance + crossingTolerance >= prefix)
        return { kind: "Unknown", reason: "CoverageGap" };
      // Coalesce only matching physical interfaces at one resolvable crossing.
      // Two panes using the same material at different distances each attenuate.
      let j = i;
      for (; j < hits.length; j++) {
        const other = hits[j];
        if (other === undefined || other.distance - first.distance > crossingTolerance) break;
        const identity = other.triangle.face;
        if (
          other.uncertain ||
          identity.instance !== surface.instance ||
          identity.slot !== surface.slot
        )
          return { kind: "Unknown", reason: "AmbiguousCrossing" };
      }
      const material = first.triangle.response;
      if (material.kind === "unsupported") return { kind: "Unknown", reason: "UnsupportedOptics" };
      crossings++;
      if (
        material.kind === "opaque" ||
        (material.kind === "transmissive" && material.transmittance === 0)
      ) {
        recordFacet?.(first.triangle.source);
        return {
          kind: "Blocked",
          surface,
          distance: first.distance,
          incidentTransmission: throughput,
          transmission: 0,
          crossings,
        };
      }
      if (material.kind === "transmissive") {
        throughput *= material.transmittance;
        if (throughput === 0) return { kind: "Unknown", reason: "NumericalRange" };
      }
      i = j;
    }
    return prefix < length
      ? { kind: "Unknown", reason: "CoverageGap" }
      : { kind: "Clear", transmission: throughput, crossings };
  };
  return (query, recordFacet) => {
    countOpticalWork("ray");
    const work: Work = { visits: 0, hits: 0 };
    let span: ReturnType<Observer> | undefined, result: OpticalRayResult | undefined;
    try {
      span = observe?.("perception.static_optical_ray");
    } catch {
      /* Observation is not evidence. */
    }
    try {
      result = trace(query, work, recordFacet);
      return result;
    } finally {
      try {
        span?.finish(
          result === undefined ? "error" : "ok",
          result?.kind === "Unknown" ? result.reason : (result?.kind ?? "InvalidQuery"),
          { "scenurgy.optics.visits": work.visits, "scenurgy.optics.raw_hits": work.hits },
        );
      } catch {
        /* Preserve actual outcome. */
      }
    }
  };
}
