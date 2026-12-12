import { canonicalJson } from "@scenurgy/contracts";
import { subtract } from "../../../apps/client/perception/geometry";
import type { OpticalTriangle } from "../../../apps/client/perception/geometry";
import {
  coveredPrefix,
  crossingTolerance,
  intersect,
  interval,
} from "../../../apps/client/perception/intersections";
import type { Crossing, Segment } from "../../../apps/client/perception/intersections";
import { sameOpticalStamp } from "../../../apps/client/perception/static-rays";
import type {
  OpticalStamp,
  OpticalSegment,
  OpticalRayResult,
} from "../../../apps/client/perception/static-rays";
import {
  decodeOpticalSegments,
  opticalWorkerLimits as limits,
} from "../../../apps/client/perception/worker/wire";
import type { WorkerOpticalSnapshot } from "../../../apps/client/perception/worker/wire";
import { bytes, digest, freezeBatches } from "./frozen-batches";
import type { Resident } from "./frozen-batches";

/** @param line - Canonical, finite segment endpoints.
 * @returns Closed ray in the exact metre frame used by the full CPU reference. */
function normalized(line: OpticalSegment): Segment {
  const vector = subtract(line.to, line.from);
  const length = Math.hypot(...vector);
  if (length <= crossingTolerance || length > 1000) throw Error("Ray outside worker range");
  return {
    origin: line.from,
    direction: [vector[0] / length, vector[1] / length, vector[2] / length],
    length,
  };
}

/** @param ray - One original segment. @param prefix - Contiguous certified metres from its origin.
 * @param faces - The whole union, not the nearest batch so far.
 * @returns First unambiguous opaque hit, exactly clear segment or explicit uncertainty.
 * Full CPU optics sorts all crossings. For opaque-only stock we instead take
 * the metric minimum, then test every competing raw hit against that minimum.
 * Neither branch traversal nor supplier order may break a near tie. */
function opaque(ray: Segment, prefix: number, faces: readonly OpticalTriangle[]): OpticalRayResult {
  const gap = { kind: "Unknown", reason: "CoverageGap" } as const;
  if (prefix === 0) return gap;
  const raw: Crossing[] = [];
  let first: Crossing | undefined;
  for (const face of faces) {
    const hit = intersect(ray, face);
    if (!hit || hit.distance > prefix) continue;
    if (raw.length >= 512) return { kind: "Unknown", reason: "HitBudget" };
    raw.push(hit);
    if (!first || hit.distance < first.distance) first = hit;
  }
  if (!first) return prefix < ray.length ? gap : { kind: "Clear", crossings: 0, transmission: 1 };
  const {
    distance,
    triangle: { face: surface },
  } = first;
  if (prefix < ray.length && distance + crossingTolerance >= prefix) return gap;
  for (const hit of raw) {
    if (hit.distance - distance > crossingTolerance) continue;
    const { instance, slot } = hit.triangle.face;
    if (hit.uncertain || instance !== surface.instance || slot !== surface.slot)
      return { kind: "Unknown", reason: "AmbiguousCrossing" };
  }
  return {
    kind: "Blocked",
    surface,
    distance,
    crossings: 1,
    incidentTransmission: 1,
    transmission: 0,
  };
}

/** All candidate failures suppress the whole privileged partial result. */
const incomplete = (reason: string) => ({ kind: "Incomplete" as const, reason });

/**
 * @param snapshot - Full checked reference source, not a collection of arbitrary per-ray instances.
 * @param ledger - Complete owner grant independent of submitted coverage or candidates.
 * @returns A private test-only certificate checker. This intentionally retains
 * the entire offline reference source. There is no sliced asset or worker lease.
 */
export function candidates(snapshot: WorkerOpticalSnapshot, ledger: readonly Resident[]) {
  const { batches, stamp, covered, source } = freezeBatches(snapshot, ledger);
  function select(segments: readonly OpticalSegment[]) {
    const rays = decodeOpticalSegments(segments).map(normalized);
    // Inclusive slabs over the entire input segment. Even anything behind
    // a putative blocker is kept until an exact crossing has been proved.
    const selected = batches.filter((b) =>
      rays.some((ray) => interval(ray, b.record.bounds) !== undefined),
    );
    const receipt = {
      source: source.hash,
      request: digest({ stamp, segments }),
      rows: selected.map(({ record }) => ({
        owner: record.id,
        slot: record.slot,
        hash: record.hash,
      })),
    };
    return { rays, selected, receipt };
  }
  return {
    source: Object.freeze({ ...source }),
    issue: (segments: readonly OpticalSegment[]) => select(segments).receipt,
    check(
      segments: readonly OpticalSegment[],
      offered: ReturnType<typeof select>["receipt"],
      current: () => OpticalStamp | undefined,
    ) {
      if (!sameOpticalStamp(stamp, current())) return incomplete("StaleSnapshot");
      const { rays, selected, receipt } = select(segments);
      // Recompute from the closed-over roster; a valid subset of individual
      // hashes is not a complete answer. No caller-provided boxes are trusted.
      if (canonicalJson(offered) !== canonicalJson(receipt)) return incomplete("MissingEvidence");
      const sum = (key: "count" | "size" | "buffers") =>
        selected.reduce((n, b) => n + b.record[key], 0);
      const triangles = sum("count"),
        buffers = sum("buffers"),
        copied = sum("size");
      // Source backing stores count once. Reserve two more copies of every
      // candidate stream and both control receipts, even for near-identical rays.
      // The offline reference index itself is not a resident worker allocation.
      const charged = source.bytes + 2 * copied;
      const metadata = source.metadata + bytes(segments).length + 2 * bytes(receipt).length;
      const visits = rays.length * (2 * batches.length + covered.length + triangles);
      if (
        triangles > limits.triangles ||
        buffers > limits.buffers ||
        charged > limits.bytes ||
        metadata > limits.metadata ||
        visits > 120000
      )
        return incomplete("WorkBudget");
      const faces = selected.flatMap((b) => b.faces);
      const readings: OpticalRayResult[] = [];
      for (const ray of rays) {
        const answer = opaque(ray, coveredPrefix(ray, covered), faces);
        if (answer.kind === "Unknown") return incomplete(answer.reason);
        readings.push(answer);
      }
      const total = metadata + bytes({ stamp, readings }).length;
      if (total > limits.metadata) return incomplete("WorkBudget");
      if (!sameOpticalStamp(stamp, current())) return incomplete("StaleSnapshot");
      return {
        kind: "Observed" as const,
        readings,
        cost: { triangles, buffers, copied, charged, metadata: total, visits },
      };
    },
  };
}
