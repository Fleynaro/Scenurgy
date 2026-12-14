import type { GeometryBatch } from "@scenurgy/asset-sdk";
import {
  canonicalJson,
  defaultInputLimits,
  parseDurableId,
  parseLocalId,
} from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import type { TraceCarrier } from "@scenurgy/telemetry";
import { isWorkerTrace } from "../../compute/compute-protocol";
import { logicalCount, logicalFields } from "../../compute/logic/logic-input";
import type { StaticOpticalInstance } from "../geometry";
import { countOpticalWork } from "../work";
import type { OpticalStamp, OpticalRayResult, OpticalSegment } from "../static-rays";
export type { OpticalSegment } from "../static-rays";
import type { AssetBounds } from "@scenurgy/asset-sdk";
import { retainOpaqueWitness } from "./opaque-witness";

/** A single bounded static capture. Host-certified complete coverage remains independent of asset bounds. */
export interface WorkerOpticalSnapshot {
  readonly stamp: OpticalStamp;
  readonly covered: readonly AssetBounds[];
  readonly instances: readonly StaticOpticalInstance[];
}
/** Explicitly local worker profile: at most 2,048 triangles per bounded construction slice.
 * Tighter budgets than the synchronous reference allow one nonpreemptive BVH construction slice. */
export const opticalWorkerLimits = Object.freeze({
  triangles: 2048,
  buffers: 60,
  bytes: 1024 * 1024,
  instances: 32,
  cells: 256,
  rays: 64,
  metadata: 128 * 1024,
});
export const opticalMetadataLimits = {
  ...defaultInputLimits,
  maxBytes: opticalWorkerLimits.metadata,
};
/** Small control envelope. Numerical arrays are distinct exact-length copies transferred once on install. */
export interface OpticalWork {
  readonly kind: "optics.static";
  readonly version: 1;
  readonly action: "install" | "batch" | "release";
  readonly lease: string;
  readonly trace: TraceCarrier;
  readonly metadata: string;
  readonly buffers: readonly ArrayBuffer[];
}
/** @param raw - Common transport payload. @returns A bounded envelope; task decoders still validate its contents. */
export function isOpticalWork(raw: unknown): raw is OpticalWork {
  if (
    typeof raw !== "object" ||
    !raw ||
    !("kind" in raw) ||
    raw.kind !== "optics.static" ||
    !("version" in raw) ||
    raw.version !== 1 ||
    !("lease" in raw) ||
    typeof raw.lease !== "string" ||
    !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u.test(raw.lease) ||
    !("action" in raw) ||
    !["install", "batch", "release"].some((v) => v === raw.action) ||
    !("trace" in raw) ||
    !isWorkerTrace(raw.trace) ||
    !("metadata" in raw) ||
    typeof raw.metadata !== "string" ||
    raw.metadata.length > opticalWorkerLimits.metadata ||
    !("buffers" in raw) ||
    !Array.isArray(raw.buffers) ||
    raw.buffers.length > opticalWorkerLimits.buffers
  )
    return false;
  let bytes = 0;
  for (const b of raw.buffers) {
    if (!(b instanceof ArrayBuffer) || b.byteLength === 0) return false;
    bytes += b.byteLength;
  }
  return (
    bytes <= opticalWorkerLimits.bytes && (raw.action === "install" || raw.buffers.length === 0)
  );
}

/** @param raw - Structured-cloned stamp. @returns Checked exact World and transient generation fields. */
export function decodeOpticalStamp(raw: unknown): OpticalStamp {
  const s = logicalFields(raw, [
    "world",
    "timeline",
    "frame",
    "worldRevision",
    "tick",
    "snapshotEpoch",
  ]);
  return {
    world: parseDurableId(s.world, "/optics/world"),
    timeline: parseDurableId(s.timeline, "/optics/timeline"),
    frame: parseDurableId(s.frame, "/optics/frame"),
    worldRevision: logicalCount(s.worldRevision),
    tick: logicalCount(s.tick),
    snapshotEpoch: logicalCount(s.snapshotEpoch),
  };
}

/** @param raw - Wire value. @param maximum - Trusted item cap. @returns Dense array of undecoded records. */
export function opticalList(raw: unknown, maximum: number): readonly unknown[] {
  if (!Array.isArray(raw) || raw.length > maximum || Object.keys(raw).length !== raw.length)
    throw new RangeError("Invalid optical list");
  return raw;
}
/** @param raw - Numeric wire tuple. @returns Finite local coordinates for the reference kernel. */
export function opticalPoint(raw: unknown): Vec3 {
  const p = opticalList(raw, 3);
  if (
    p.length !== 3 ||
    !p.every((v) => typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= 100000)
  )
    throw new RangeError("Invalid optical point");
  return [Number(p[0]), Number(p[1]), Number(p[2])];
}
/** @param raw - Bounded JSON list. @returns Ordered, independently checked segment endpoints. */
export function decodeOpticalSegments(raw: unknown): readonly OpticalSegment[] {
  const rows = opticalList(raw, opticalWorkerLimits.rays);
  if (!rows.length) throw new RangeError("Empty optical batch");
  return rows.map((row) => {
    const p = logicalFields(row, ["from", "to"]);
    return { from: opticalPoint(p.from), to: opticalPoint(p.to) };
  });
}

type OpticalWitness = Pick<ReturnType<typeof retainOpaqueWitness>, "verify" | "covers">;

/** @param raw - Potentially stale or malformed worker result. @param ray - The host's original segment.
 * @param witness - Installed host coverage and geometry, required for a positive worker report.
 * @returns A checked privileged ray outcome. No private source index escapes decoding. */
export function decodeOpticalRayResult(
  raw: unknown,
  ray: OpticalSegment,
  witness?: OpticalWitness,
): OpticalRayResult {
  if (typeof raw !== "object" || !raw || !("kind" in raw))
    throw new RangeError("Invalid optical outcome");
  if (raw.kind === "Unknown") {
    const { reason } = logicalFields(raw, ["kind", "reason"]);
    switch (reason) {
      case "StaleSnapshot":
      case "CoverageGap":
      case "AmbiguousCrossing":
      case "UnsupportedOptics":
      case "WorkBudget":
      case "HitBudget":
      case "NumericalRange":
        return { kind: "Unknown", reason };
      default:
        throw new RangeError("Invalid optical refusal");
    }
  }
  const v = logicalFields(
    raw,
    raw.kind === "Blocked"
      ? ["kind", "transmission", "crossings", "surface", "distance"]
      : ["kind", "transmission", "crossings"],
    raw.kind === "Blocked" ? ["incidentTransmission", "facet"] : [],
  );
  const crossings = logicalCount(v.crossings);
  if (crossings > 512) throw new RangeError("Optical hit count outside profile");
  if (
    raw.kind === "Clear" &&
    typeof v.transmission === "number" &&
    v.transmission > 0 &&
    v.transmission <= 1
  )
    // Coverage is a host prerequisite, not part of the worker's transmission
    // assertion. Refuse only the uncovered ray and preserve other observations.
    return witness?.covers(ray)
      ? { kind: "Clear", transmission: v.transmission, crossings }
      : { kind: "Unknown", reason: "CoverageGap" };
  const distance = Math.hypot(
    ray.to[0] - ray.from[0],
    ray.to[1] - ray.from[1],
    ray.to[2] - ray.from[2],
  );
  if (
    raw.kind !== "Blocked" ||
    v.transmission !== 0 ||
    !crossings ||
    typeof v.distance !== "number" ||
    !Number.isFinite(v.distance) ||
    v.distance < 0 ||
    v.distance > distance + 1e-7
  )
    throw new RangeError("Invalid optical crossing");
  const incident = v.incidentTransmission;
  if (incident !== undefined && (typeof incident !== "number" || !(incident > 0 && incident <= 1)))
    throw new RangeError("Invalid incident light transmission");
  const s = logicalFields(v.surface, ["instance", "slot", "part"]);
  const result = {
    kind: "Blocked" as const,
    crossings,
    distance: v.distance,
    ...(incident !== undefined && { incidentTransmission: incident }),
    transmission: 0 as const,
    surface: {
      instance: parseDurableId(s.instance, "/optics/instance"),
      part: parseLocalId(s.part, "/optics/part"),
      slot: parseLocalId(s.slot, "/optics/slot"),
    },
  };
  if (!witness?.verify(result, ray, v.facet)) throw RangeError("Unverified optical facet");
  return result;
}

/** @param snapshot - Trusted complete membership; independently resident source arrays stay caller-owned.
 * @returns Bounded copied transfer payload. Inspect backing-store sizes before allocating new buffers or entering the pool. */
export function packOpticalSnapshot(snapshot: WorkerOpticalSnapshot) {
  countOpticalWork("pack");
  const cap = opticalWorkerLimits;
  if (snapshot.instances.length > cap.instances || snapshot.covered.length > cap.cells)
    throw new RangeError("Optical capture too large");
  const buffers: ArrayBuffer[] = [];
  let bytes = 0,
    copiedBytes = 0,
    triangles = 0;
  const seen = new Set<ArrayBuffer>();
  /** @param a - Original SDK stream. @returns Index of its private, exact-width aligned transfer copy. */
  function copy(a: Float32Array | Uint16Array | Uint32Array): number {
    if (!(a.buffer instanceof ArrayBuffer) || !a.length || buffers.length >= cap.buffers)
      throw new RangeError("Invalid optical transfer");
    if (!seen.has(a.buffer)) {
      seen.add(a.buffer);
      bytes += a.buffer.byteLength;
    }
    copiedBytes += a.byteLength;
    if (bytes > cap.bytes || copiedBytes > cap.bytes)
      throw new RangeError("Optical transfer budget");
    return buffers.push(a.slice().buffer) - 1;
  }
  function packBatch(b: GeometryBatch) {
    triangles += b.indices.length / 3;
    if (triangles > cap.triangles || b.surfaces.length > 2048)
      throw new RangeError("Optical triangle budget");
    return {
      id: b.id,
      surfaces: b.surfaces,
      positions: copy(b.positions),
      normals: copy(b.normals),
      indices: copy(b.indices),
      indexWidth: b.indices.BYTES_PER_ELEMENT,
      mapping: b.mapping.kind === "uv0" ? { kind: "uv0", uv: copy(b.mapping.uv) } : b.mapping,
    };
  }
  const instances = snapshot.instances.map(({ id, pose, prepared, built, thinSheets }) => {
    if (built.geometry.length > cap.buffers || thinSheets.length > 1024)
      throw new RangeError("Optical geometry budget");
    return {
      id,
      pose,
      // Provider-specific recipe extensions may contain unrelated authoring data. Optics
      // receives only the SDK construction and the pins of this already admitted binding.
      prepared: {
        provider: prepared.provider,
        packageDigest: prepared.packageDigest,
        catalog: prepared.catalog,
        dependencyFingerprint: prepared.dependencyFingerprint,
        recipeVersion: prepared.recipeVersion,
        digest: prepared.digest,
        construction: prepared.construction,
      },
      thinSheets,
      built: {
        schemaVersion: built.schemaVersion,
        recipe: built.recipe,
        level: built.level,
        geometry: built.geometry.map(packBatch),
      },
    };
  });
  const metadata = canonicalJson(
    { stamp: snapshot.stamp, covered: snapshot.covered, instances },
    opticalMetadataLimits,
  );
  return {
    metadata,
    buffers,
    triangles,
    witness: retainOpaqueWitness(instances, buffers, snapshot.covered),
  };
}
