import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { StockBox } from "./structural";

/** @param mesh - A single construction batch. @param start - First index of a box.
 * @returns Measured local yaw prism from the native six-quad layout. Inclined
 * trim and triangular panels must not become horizontal support. */
export function readStockBox(mesh: GalleryMesh, start: number): StockBox | undefined {
  const { indices, positions: p } = mesh;
  // Draft emits the -X side first, with corners 0,4,6,2. The +X side
  // starts at corner 1. This basis recovers the member yaw independently
  // of the parcel's world rotation and without assuming an axis-aligned facade.
  const a = 3 * Number(indices[start]),
    b = 3 * Number(indices[start + 1]),
    c = 3 * Number(indices[start + 5]),
    e = 3 * Number(indices[start + 6]);
  const x = Number(p[a]),
    y = Number(p[a + 1]),
    z = Number(p[a + 2]);
  const dx = Number(p[e]) - x,
    dz = Number(p[e + 2]) - z,
    ux = Number(p[b]) - x,
    uz = Number(p[b + 2]) - z;
  const w = Math.hypot(dx, dz),
    l = Math.hypot(ux, uz),
    h = Number(p[c + 1]) - y;
  if (!Number.isFinite(x + y + z + w + l + h)) throw RangeError("Invalid building prism");
  // Packed floats may move a corner by a few microns at the end of a long block.
  if (
    Math.min(w, l, h) <= 0 ||
    Math.abs(dx * ux + dz * uz) > 0.0001 * (w + l) ||
    Math.abs(Number(p[c]) - x) + Math.abs(Number(p[c + 2]) - z) > 0.0001 ||
    Math.abs(Number(p[e + 1]) - y) + Math.abs(Number(p[b + 1]) - y) > 0.0001
  )
    return;

  return {
    x: x + (dx + ux) / 2,
    z: z + (dz + uz) / 2,
    yMin: y,
    yMax: y + h,
    halfWidth: w / 2,
    halfLength: l / 2,
    yaw: Math.atan2(-dz, dx),
  };
}
