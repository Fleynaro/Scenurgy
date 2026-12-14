import type { Vec3 } from "@scenurgy/contracts";
import type { RouteMesh } from "@scenurgy/generation/routes/mesh";

export type Block = readonly [
  xMin: number,
  yMin: number,
  zMin: number,
  xMax: number,
  yMax: number,
  zMax: number,
];
export type Frame = (x: number, y: number, z: number) => Vec3;
export type Stream = "geometry" | "collision";
/** Closed solids in local metres; each face winds outwards, including the
 * soffit. No road graph or production projection is used to produce a triangle.
 * @param place - Orientation-preserving affine map per block into the shared survey.
 * @param blocks - Solid pavement, piers or an independently owned replacement.
 * @param stream - Exercise both legal index layouts without sharing storage. */
export function mesh(place: Frame, blocks: readonly Block[], stream: Stream): RouteMesh {
  const xyz: number[] = [],
    indices: number[] = [];
  for (const [a, b, c, x, y, z] of blocks) {
    const base = xyz.length / 3;
    for (const h of [b, y])
      xyz.push(...place(a, h, c), ...place(x, h, c), ...place(x, h, z), ...place(a, h, z));
    // Bottom ring then top ring; preserve the vertical edges between them.
    for (const [i, j, k, l] of [
      [0, 1, 2, 3],
      [4, 7, 6, 5],
      [0, 3, 7, 4],
      [1, 5, 6, 2],
      [0, 4, 5, 1],
      [3, 2, 6, 7],
    ] as const) {
      indices.push(base + i, base + j, base + k, base + i, base + k, base + l);
    }
  }
  return {
    positions: new Float32Array(xyz),
    indices: stream === "geometry" ? new Uint32Array(indices) : new Uint16Array(indices),
  };
}
