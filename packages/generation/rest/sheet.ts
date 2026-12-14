import type { AssetConstruction, BuiltAsset } from "@scenurgy/asset-sdk";
import type { LocalId, Vec2, Vec3 } from "@scenurgy/contracts";
import { covers, maxCoverFaces } from "../spatial/routes/coverage";
import type { Face, Point } from "../spatial/routes/mesh";

// Keep every bit of ordinary Float32 local coordinates down to 1 mm from
// the origin. Do not weld edges or round the surface into a proof. An input
// outside this edition's precision domain is simply not usable as evidence.
const scale = 2 ** 34;

/**
 * Prove the entire requested contact rectangle, not just its centre. The
 * support plane must be one actual Float32 elevation at every LOD. In XZ
 * we grow the *demand* outward to integer ticks, never the supplied mesh.
 * Only the original triangles bound to the named stock piece participate.
 */
export function coversSeat(
  construction: AssetConstruction,
  built: BuiltAsset,
  part: LocalId,
  [x, y, z]: Vec3,
  [width, depth]: Vec2,
): boolean {
  const slots = new Set(
    construction.slots.filter((slot) => slot.part === part).map((slot) => slot.id),
  );
  const faces: Face[] = [];
  const plane = Math.fround(y);
  const patch = {
    normal: 1,
    sign: 1,
    plane: 0,
    u: 0,
    v: 2,
    u0: Math.floor((x - width / 2) * scale),
    u1: Math.ceil((x + width / 2) * scale),
    v0: Math.floor((z - depth / 2) * scale),
    v1: Math.ceil((z + depth / 2) * scale),
  } as const;
  if (
    !Number.isFinite(plane) ||
    Math.abs(y - plane) > 1e-7 ||
    ![patch.u0, patch.u1, patch.v0, patch.v1].every(
      (n) => Number.isSafeInteger(n) && Math.abs(n) <= scale * 128,
    )
  )
    return false;
  for (const batch of built.geometry) {
    if (batch.skin) return false;
    const at = (i: number): Point => {
      const p = (batch.indices[i] ?? -1) * 3;
      return [
        (batch.positions[p] ?? NaN) * scale,
        batch.positions[p + 1] ?? NaN,
        (batch.positions[p + 2] ?? NaN) * scale,
      ];
    };
    for (const range of batch.surfaces) {
      if (!slots.has(range.slot)) continue;
      for (let i = range.firstIndex; i < range.firstIndex + range.indexCount; i += 3) {
        const a = at(i),
          b = at(i + 1),
          c = at(i + 2);
        if (a[1] !== plane || b[1] !== plane || c[1] !== plane) continue;
        const min: Point = [Math.min(a[0], b[0], c[0]), 0, Math.min(a[2], b[2], c[2])];
        const max: Point = [Math.max(a[0], b[0], c[0]), 0, Math.max(a[2], b[2], c[2])];
        if (min[0] >= patch.u1 || max[0] <= patch.u0 || min[2] >= patch.v1 || max[2] <= patch.v0)
          continue;
        if (
          ![a, b, c].every((p) =>
            [p[0], p[2]].every((n) => Number.isSafeInteger(n) && Math.abs(n) <= scale * 128),
          )
        )
          return false;
        // Cross products can exceed 53 bits. This proof needs only the sign,
        // never a normalized, rounded vector supplied by the renderer.
        if (BigInt(b[2] - a[2]) * BigInt(c[0] - a[0]) <= BigInt(b[0] - a[0]) * BigInt(c[2] - a[2]))
          continue;
        if (faces.length >= maxCoverFaces) return false;
        const flat = (p: Point): Point => [p[0], 0, p[2]];
        faces.push({ points: [flat(a), flat(b), flat(c)], min, max, normal: [0, 1, 0] });
      }
    }
  }
  return covers(faces, patch) === "Covered";
}
