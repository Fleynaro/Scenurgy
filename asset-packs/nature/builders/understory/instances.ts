import { parseLocalId } from "@scenurgy/contracts";
import type { LocalId, Vec3 } from "@scenurgy/contracts";
import type { GeometryBatch } from "@scenurgy/asset-sdk";

/** This is an already selected pose, not a growth site or a request to place
 * anything. Positive uniform scale lets the renderer transform normals with
 * the same rotation as positions without mirroring their winding. */
export interface Occurrence {
  /** Stable occurrence key, unique within this stock group. */ readonly id: string;
  /** Metres in the caller's local frame, not a remote World origin. */ readonly at: Vec3;
  /** Rotation about +Y in radians. */ readonly yaw: number;
  /** Uniform visual multiplier. */ readonly scale: number;
  /** Linear RGB multiplier, independent of stock colour. */ readonly tint?: Vec3;
}

/** @param geometry - One immutable-by-convention batch for the selected tier.
 * @param sites - Approved visual transforms. No terrain queries or placement.
 * @param maxBytes - Host's available *instance* bytes. Master charged separately.
 * @returns One pair of contiguous instancing buffers and an occurrence-aware
 * surface resolver. Matches the tree bank's 16 + 4 float convention. */
export function instanceUnderstory(
  geometry: GeometryBatch,
  sites: readonly Occurrence[],
  maxBytes: number,
) {
  const bytes = 80 * sites.length;
  if (!Number.isSafeInteger(maxBytes) || bytes > maxBytes)
    throw Error("Instance byte allowance exceeded");
  const ids: LocalId[] = [],
    seen = new Set<LocalId>();
  const matrices = new Float32Array(16 * sites.length),
    colours = new Float32Array(4 * sites.length);
  for (const [i, { id, at, yaw, scale, tint = [1, 1, 1] }] of sites.entries()) {
    const key = parseLocalId(id, "/understory/occurrence");
    if (seen.has(key)) throw Error("Duplicate understory occurrence");
    seen.add(key);
    ids.push(key);
    const c = scale * Math.cos(yaw),
      s = scale * Math.sin(yaw);
    if (
      !(Math.fround(scale) > 0 && Number.isFinite(Math.fround(scale))) ||
      Number(at.length) !== 3 ||
      Number(tint.length) !== 3 ||
      !Number.isFinite(yaw) ||
      !at.every((x) => Number.isFinite(Math.fround(x))) ||
      !tint.every((x) => Number.isFinite(x) && x >= 0 && x <= 1)
    )
      throw Error("Invalid understory transform");
    // Column-major, right handed: positive yaw rotates +X toward -Z.
    matrices.set([c, 0, -s, 0, 0, scale, 0, 0, s, 0, c, 0, ...at, 1], 16 * i);
    colours.set([...tint, 1], 4 * i);
  }
  /** @param occurrence - Local instance index returned by a ray adapter.
   * @param triangle - Zero-based face in this exact level only. This resolves
   * actual surface metadata; it neither traces through occluders nor grants
   * an observer knowledge of a feature absent from the hit. */
  function hit(occurrence: number, triangle: number) {
    const instance = ids[occurrence];
    if (
      !instance ||
      !Number.isInteger(triangle) ||
      triangle < 0 ||
      triangle >= geometry.indices.length / 3
    )
      return undefined;
    const ranges = geometry.surfaces,
      offset = 3 * triangle;
    let a = 0,
      b = ranges.length;
    while (a < b) {
      const mid = Math.floor((a + b) / 2),
        range = ranges[mid];
      if (!range) throw Error("Missing surface partition");
      if (offset < range.firstIndex) b = mid;
      else if (offset >= range.firstIndex + range.indexCount) a = mid + 1;
      else return { instance, slot: range.slot };
    }
    throw Error("Unmapped understory index");
  }
  return { geometry, matrices, colours, bytes, hit };
}
