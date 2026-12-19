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

/** @param mesh - Construction batch containing a column interval.
 * @param start - First index of the closed structural heart.
 * @param count - Total indices including the rounded casing.
 * @returns The single measured core when all remaining faces run around
 * its axis at its two end elevations. A run of equal-height posts must
 * remain distinct prisms. The sleeve cannot be cut using box strides. */
export function cladPost(mesh: GalleryMesh, start: number, count: number): StockBox | undefined {
  // Reject truncated packets before reading the first prism. Ranges
  // are indexed triangles and the last stride may be a partial sleeve.
  if (
    !Number.isSafeInteger(start) ||
    start < 0 ||
    start % 3 ||
    !Number.isSafeInteger(count) ||
    count <= 36 ||
    count > 4096 ||
    count % 3 ||
    start + count > mesh.indices.length
  )
    return;
  const core = readStockBox(mesh, start);
  if (!core) return;
  const size = Math.max(core.halfWidth, core.halfLength);
  if (Math.abs(core.halfWidth - core.halfLength) > 1e-4 || core.yMax - core.yMin < size * 2) return;
  let minX = Infinity,
    maxX = -Infinity,
    minZ = Infinity,
    maxZ = -Infinity;
  for (let i = start + 36; i < start + count; i++) {
    const j = Number(mesh.indices[i]) * 3,
      dx = Number(mesh.positions[j]) - core.x,
      dz = Number(mesh.positions[j + 2]) - core.z;
    const y = Number(mesh.positions[j + 1]);
    if (
      Math.min(Math.abs(y - core.yMin), Math.abs(y - core.yMax)) > 0.0001 ||
      Math.hypot(dx, dz) > size * 2.6
    )
      return;
    minX = Math.min(minX, dx);
    maxX = Math.max(maxX, dx);
    minZ = Math.min(minZ, dz);
    maxZ = Math.max(maxZ, dz);
  }
  // Opposed overhangs distinguish a wrap from a batched neighbour.
  return Math.min(-minX, maxX, -minZ, maxZ) > size * 1.12 ? core : undefined;
}
