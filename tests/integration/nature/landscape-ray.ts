import type { TerrainTile } from "@scenurgy/nature-pack";

/** Independent planar fit to actual triangle vertices at the vertical ray.
 * @param mesh - Owned indexed surface. @param x - Local metres. @param z - Local metres.
 * @returns Absolute elevation or undefined in an uncovered hole. */
export function ray(
  mesh: Pick<TerrainTile["geometry"], "positions" | "indices">,
  x: number,
  z: number,
) {
  const { positions: p, indices } = mesh;
  for (let i = 0; i < indices.length; i += 3) {
    const a = 3 * Number(indices[i]),
      b = 3 * Number(indices[i + 1]),
      c = 3 * Number(indices[i + 2]);
    const cross = (i: number, j: number) =>
      (Number(p[i + 2]) - z) * (Number(p[j]) - x) - (Number(p[i]) - x) * (Number(p[j + 2]) - z);
    const wa = cross(b, c),
      wb = cross(c, a),
      wc = cross(a, b);
    if (wa >= 0 && wb >= 0 && wc >= 0 && wa + wb + wc > 0)
      return (
        (wa * Number(p[a + 1]) + wb * Number(p[b + 1]) + wc * Number(p[c + 1])) / (wa + wb + wc)
      );
  }
  return undefined;
}
