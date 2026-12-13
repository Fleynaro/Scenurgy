import type { GalleryStage, GallerySurfaceMap } from "@scenurgy/asset-sdk";

/** A finite survey is itself the ground. Putting a second infinite plane
 * underneath it creates a duplicate horizon and a floating sheet shadow.
 * Use the daylight rig, a neutral surround and a high, fitted view instead. */
export const surveyStage = {
  profile: "landscape",
  sky: "none",
  floor: "none",
  elevation: 0.69,
} as const satisfies GalleryStage;

/** @param i - Signed horizontal lattice coordinate.
 * @param j - Signed vertical lattice coordinate.
 * @param mask - Period (power of two) minus one.
 * @returns A stable sample of the inspector's shared mineral stock in [0,1).
 * The wrap belongs to the lattice, not to interpolated colour: camera motion
 * and adjacent bilinear lookups cannot expose a chart seam. */
function sample(i: number, j: number, mask: number) {
  let h = Math.imul(i & mask, 0x7feb352d) ^ Math.imul(j & mask, 0x846ca68b) ^ 0xe87d1207;
  h = Math.imul(h ^ (h >>> 16), 0x21f0aaad);
  h = Math.imul(h ^ (h >>> 15), 0x735a2d97);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

/** @param u - Chart coordinate across the stock. @param v - Along the stock.
 * @param n - Number of lattice cells per repeat (power of two).
 * @returns Smooth mixture of the four surrounding mineral concentrations. */
function field(u: number, v: number, n: number): number {
  const x = u * n,
    y = v * n,
    i = Math.floor(x),
    j = Math.floor(y);
  const fx = x - i,
    fy = y - j,
    dx = fx * fx * (3 - 2 * fx),
    dy = fy * fy * (3 - 2 * fy);
  const a = sample(i, j, n - 1),
    b = sample(i + 1, j, n - 1);
  const c = sample(i, j + 1, n - 1),
    d = sample(i + 1, j + 1, n - 1);
  return (a + dx * (b - a)) * (1 - dy) + (c + dx * (d - c)) * dy;
}

/** @param v - Unclamped tint, already expressed in byte-scaled sRGB. */
function byte(v: number): number {
  return Math.max(0, Math.min(255, Math.round(v)));
}

/** @param positions - Positions as surveyed, in metres. No resampling of the bank.
 * @param stock - Damp ground or water; stone also works on vertical voxel ledges.
 * @param faces - Face normals of a faceted solid only, used solely for chart orientation.
 * @param along - Dominant streak direction, set by the surveyed river axis.
 * @returns Bounded, light-independent pigment for one draw. Water is a sediment tint, not
 * a reflected sky; changes in view, light and roughness remain Babylon's job.
 * Every call owns its pixels so a worker transfer cannot detach a future build.
 */
export function mineralStock(
  positions: Float32Array,
  stock: "bank" | "water" | "stone",
  faces?: Float32Array,
  along: "x" | "z" = "x",
): GallerySurfaceMap {
  const water = stock === "water",
    stone = stock === "stone";
  const side = water ? 128 : 256;
  const cells = water || faces ? 4 : 8;
  const rgba = new Uint8Array(side * side * 4);
  for (let y = 0, index = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const u = (x + 0.5) / side,
        v = (y + 0.5) / side;
      // Two integer skews break up the grid. Stretched wash streaks vary
      // more quickly across the flow than along its length.
      const bed = field(u + v, v, cells) - 0.5;
      const wash = field(u + 0.08 * bed, (water ? 4 : 1) * v + 0.04 * bed, cells * 4) - 0.5;
      const grit = sample(x, y, side - 1) - 0.5;
      const sediment = water ? 40 * bed + 38 * wash + 7 * grit : 47 * bed + 61 * wash + 47 * grit;
      const soil = stone || water ? 0 : Math.max(0, Math.min(1, 1.6 * bed + wash + 0.21));
      rgba[index++] = byte((water ? 151 : 201) + sediment + 47 * soil);
      rgba[index++] = byte((water ? 189 : 213) + sediment - 67 * soil);
      rgba[index++] = byte((water ? 194 : 201) + 0.85 * sediment - 69 * soil);
      rgba[index++] = 255;
    }
  }
  // Indexing, physical height, normals, part IDs and bank clipping are
  // untouched. Use the original metre coordinates instead of vertex order:
  // the pattern survives changes to survey subdivisions or water level.
  const span = water ? 12 : faces ? 8 : 64;
  const uv = new Float32Array((positions.length / 3) * 2);
  for (let i = 0, j = 0; i < positions.length; i += 3) {
    const x = positions[i] ?? 0,
      y = positions[i + 1] ?? 0,
      z = positions[i + 2] ?? 0;
    const vertical = faces && Math.abs(faces[i + 1] ?? 0) < 0.5;
    const sideWall = vertical && Math.abs(faces[i] ?? 0) > 0.5;
    uv[j++] = (sideWall || along === "z" ? z : x) / span;
    uv[j++] = (vertical ? y : along === "z" ? x : z) / span;
  }
  return {
    width: side,
    height: side,
    rgba,
    uv,
    repeatV: true,
    grain: water ? 0.04 : stone ? 0.25 : 0.17,
  };
}
