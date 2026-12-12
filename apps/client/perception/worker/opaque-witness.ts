import { applyPose, validateLocalPose } from "@scenurgy/asset-sdk";
import type { AssetBounds, AssetConstruction, GeometryBatch, LocalPose } from "@scenurgy/asset-sdk";
import type { DurableId, LocalId, Vec3 } from "@scenurgy/contracts";
import { opticalTriangle, sharesOpticalPlane, subtract } from "../geometry";
import type { OpticalAttribution, OpticalFacet, OpticalTriangle } from "../geometry";
import { coveredPrefix, crossingTolerance, intersect } from "../intersections";
import type { Segment } from "../intersections";
import type { OpticalRayResult, OpticalSegment } from "../static-rays";

type Blocker = Extract<OpticalRayResult, { kind: "Blocked" }>;
interface PackedBatch {
  readonly positions: number;
  readonly indices: number;
  readonly indexWidth: number;
  readonly surfaces: GeometryBatch["surfaces"];
}
interface PackedInstance {
  readonly id: DurableId;
  readonly pose: LocalPose;
  readonly prepared: { readonly construction: Pick<AssetConstruction, "slots"> };
  readonly thinSheets: readonly LocalId[];
  readonly built: { readonly geometry: readonly PackedBatch[] };
}
interface Range {
  readonly first: number;
  readonly end: number;
  readonly face: OpticalAttribution;
  /** A zero-transmission interface binds only after proving one thin plane. */
  readonly zero: boolean;
  verified: boolean;
}
interface Batch {
  readonly positions: Float32Array;
  readonly indices: Uint16Array | Uint32Array;
  readonly ranges: readonly (Range | undefined)[];
}

/** @param values - Positions in asset-local metres. @param i - Validated vertex index.
 * @param pose - Snapshot's accepted rigid transformation. @returns One indexed frame point. */
function point(values: Float32Array, i: number | undefined, pose: LocalPose): Vec3 {
  if (i === undefined || i >= values.length / 3) throw RangeError("Unbound optical vertex");
  return applyPose(
    [Number(values[3 * i]), Number(values[3 * i + 1]), Number(values[3 * i + 2])],
    pose,
  );
}

/** @param pose - Preserved capture frame. @param batch - Exact detached host stream.
 * @param range - Declared terminal slot. @param source - Source location issued by the worker.
 * @returns Independently reconstructed terminal triangle. */
function triangle(pose: LocalPose, batch: Batch, range: Range, source: OpticalFacet) {
  const offset = source[3];
  const vertex = (i: number) => point(batch.positions, batch.indices[offset + i], pose);
  return opticalTriangle(vertex(0), vertex(1), vertex(2), range.face, source, { kind: "opaque" });
}

/** @param segment - Original endpoints submitted by the host, never a worker's direction.
 * @returns The physical segment for checking measured coverage and terminal contact. */
function witnessRay(segment: OpticalSegment): Segment | undefined {
  const delta = subtract(segment.to, segment.from),
    length = Math.hypot(...delta);
  if (!Number.isFinite(length) || length <= crossingTolerance) return;
  return {
    origin: segment.from,
    direction: [delta[0] / length, delta[1] / length, delta[2] / length],
    length,
  };
}

/**
 * Keep only positions, indices and the relevant range metadata from the already
 * bounded packet. A receipt selects one candidate index; the host checks it
 * directly and does not rebuild the worker's BVH or search all occluders.
 * @param rows - Same accepted instance/range order serialized by the host.
 * @param buffers - Exact copies about to be transferred, never live render arrays.
 * @param covered - The host's independent complete-coverage boxes.
 * @returns Bounded retained bytes, coverage and direct geometric witness checks.
 */
export function retainOpaqueWitness(
  rows: readonly PackedInstance[],
  buffers: readonly ArrayBuffer[],
  covered: readonly AssetBounds[],
) {
  let bytes = 0;
  const cells = structuredClone(covered);
  const instances = rows.map((row, i) => {
    const pose = structuredClone(row.pose);
    validateLocalPose(pose, "/optics/witness/pose");
    const slots = new Map(row.prepared.construction.slots.map((slot) => [slot.id, slot]));
    const declared = new Set(row.thinSheets);
    const batches = row.built.geometry.map((data): Batch | undefined => {
      const p = buffers[data.positions],
        ix = buffers[data.indices];
      if (!p || !ix) throw RangeError("Missing optical witness buffers");
      const limit = ix.byteLength / data.indexWidth;
      let next = 0;
      const ranges = data.surfaces.map((r): Range | undefined => {
        if (
          r.firstIndex !== next ||
          !Number.isSafeInteger(r.indexCount) ||
          r.indexCount <= 0 ||
          r.indexCount % 3 ||
          r.indexCount > limit - next
        )
          throw RangeError("Invalid optical witness partition");
        next += r.indexCount;
        const slot = slots.get(r.slot);
        if (!slot) return;
        const zero =
          slot.optical.kind === "transmissive" &&
          slot.optical.transmittance === 0 &&
          declared.has(slot.id);
        if (slot.optical.kind !== "opaque" && !zero) return;
        return {
          first: r.firstIndex,
          end: r.firstIndex + r.indexCount,
          face: { instance: row.id, part: slot.part, slot: slot.id },
          zero,
          verified: !zero,
        };
      });
      if (next !== limit) throw RangeError("Incomplete optical witness partition");
      if (!ranges.some(Boolean)) return;
      bytes += p.byteLength + ix.byteLength;
      return {
        positions: new Float32Array(p.slice(0)),
        indices:
          data.indexWidth === 2 ? new Uint16Array(ix.slice(0)) : new Uint32Array(ix.slice(0)),
        ranges,
      };
    });
    // Preserve the existing zero-transmission convention, but independently
    // verify its whole slot. Ordinary opaque assets have no extra plane scan.
    const zeros = new Map<LocalId, { plane?: OpticalTriangle; valid: boolean; ranges: Range[] }>();
    for (const [b, batch] of batches.entries()) {
      if (!batch) continue;
      for (const [r, range] of batch.ranges.entries()) {
        if (!range?.zero) continue;
        const z = zeros.get(range.face.slot) ?? { valid: true, ranges: [] };
        zeros.set(range.face.slot, z);
        z.ranges.push(range);
        if (!z.valid) continue;
        try {
          for (let at = range.first; at < range.end; at += 3) {
            const face = triangle(pose, batch, range, [i, b, r, at]);
            z.plane ??= face;
            if (!sharesOpticalPlane(z.plane, face)) {
              z.valid = false;
              break;
            }
          }
        } catch {
          z.valid = false;
        }
      }
    }
    for (const z of zeros.values())
      if (z.valid && z.plane) for (const range of z.ranges) range.verified = true;
    return { batches, pose };
  });

  return {
    bytes,
    /** @param segment - Original host request. @returns Whether its full length
     * belongs to the captured continuous envelope, not whether light can cross it.
     * Endpoints in two resident cells are insufficient: there may be a gap between them. */
    covers(segment: OpticalSegment): boolean {
      const ray = witnessRay(segment);
      return ray !== undefined && coveredPrefix(ray, cells) >= ray.length;
    },
    /** @param hit - Decoded positive claim. @param segment - Original host request.
     * @param raw - Untrusted facet ordinal. @returns Proof of this terminal facet only. */
    verify: (hit: Blocker, segment: OpticalSegment, raw: unknown): boolean => {
      if (
        !Array.isArray(raw) ||
        raw.length !== 4 ||
        Object.keys(raw).length !== 4 ||
        !(raw as readonly unknown[]).every(
          (n) => typeof n === "number" && Number.isSafeInteger(n) && n >= 0,
        )
      )
        return false;
      const [i, b, r, at] = raw.map(Number);
      if (i === undefined || b === undefined || r === undefined || at === undefined || at % 3)
        return false;
      const instance = instances[i],
        batch = instance?.batches[b],
        range = batch?.ranges[r];
      if (
        !instance ||
        !batch ||
        !range?.verified ||
        at < range.first ||
        at + 3 > range.end ||
        at + 3 > batch.indices.length ||
        hit.surface.instance !== range.face.instance ||
        hit.surface.part !== range.face.part ||
        hit.surface.slot !== range.face.slot
      )
        return false;
      const ray = witnessRay(segment);
      if (!ray) return false;
      try {
        const tri = triangle(instance.pose, batch, range, [i, b, r, at]);
        const geometry = intersect(ray, tri);
        if (
          !geometry ||
          geometry.uncertain ||
          Math.abs(geometry.distance - hit.distance) > crossingTolerance
        )
          return false;
        const prefix = coveredPrefix(ray, cells);
        return (
          prefix > 0 && (prefix >= ray.length || geometry.distance + crossingTolerance < prefix)
        );
      } catch {
        return false;
      }
    },
  };
}
