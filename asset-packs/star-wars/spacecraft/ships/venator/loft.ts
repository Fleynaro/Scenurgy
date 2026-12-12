import type { Vec3 } from "@scenurgy/contracts";

/** Frames of the outer profile in reference metres. +Z points toward the bow.
 * The inboard rail narrows with the bay, the outer rail takes a deep step at
 * the side hangars. A continuous centre deck carries the elevated bridge.
 */
export type Frame = readonly [z: number, root: number, rim: number, ridge: number, edge: number];
export const frames: readonly Frame[] = [
  [-355, 71, 143, 44, 28],
  [-311, 71, 241, 44, 11],
  [-278, 71, 241, 44, 11],
  [-157, 71, 119, 44, 14],
  [-81, 71, 119, 44, 14],
  [-20, 71, 166, 44, 11],
  [18, 41, 157, 42, 11],
  [157, 37, 121, 34, 10],
  [236, 34, 101, 29, 10],
  [242, 34, 96, 28.7, 10],
  [293, 31, 83, 26, 10],
  [299, 31, 85, 25.7, 10],
  [467, 23, 39, 15, 8],
  [492, 20, 32, 13.5, 8],
  [500, 18, 25, 13, 8],
];

/** @param z - Longitudinal station, including both terminal bulkheads.
 * @returns Interpolated section without snapping intermediate landmarks to a model LOD.
 */
export function section(z: number): Frame {
  for (const [i, a] of frames.entries()) {
    const b = frames[i + 1];
    if (!b || z > b[0]) continue;
    const f = (z - a[0]) / (b[0] - a[0]);
    return [
      z,
      a[1] + (b[1] - a[1]) * f,
      a[2] + (b[2] - a[2]) * f,
      a[3] + (b[3] - a[3]) * f,
      a[4] + (b[4] - a[4]) * f,
    ];
  }
  throw new RangeError("Station outside hull");
}

/** @param f - Drawing frame. @returns Width of armoured perimeter band before the rolled return. */
export const trim = (f: Frame) => Math.min(13, (f[2] - f[1]) * 0.32);

/** @param f - Drawing frame. @param x - Across the sponson.
 * @param sign - Dorsal (+1) or ventral (-1). @param lift - Relief measured along Y.
 * @returns A point on the armour rake or one of its details. The rim is independent
 * of the centre height, leaving room for the side recess on both decks.
 */
export function plate(f: Frame, x: number, sign = 1, lift = 0): Vec3 {
  const [z, l, r, h, e] = f;
  const u = (x - l) / (r - trim(f) - l);
  const height = h * (sign === 1 ? 1 : 0.86);
  return [x, sign * (height + (e + 1 - height) * u + lift), z];
}
