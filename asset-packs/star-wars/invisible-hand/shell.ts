import type { Vec3 } from "@scenurgy/contracts";
import { aft, bow, out } from "../cruiser/mesh";
import { frames, contour, rail, bay } from "./loft";
import { knots, painter } from "./markings";
import { sample } from "./skin";
import type { Paint, Skin } from "./skin";
import { cheek } from "./cheek";

const bands = [
  [-173, -145],
  [-134, -121],
  [-110, -96],
  [-87, -74],
  [19, 26],
  [33, 40],
] as const;
const ribs = [-355, -348, -331, -324, -297, -289];
const gates = [
  [-285, -269],
  [-222, -208],
  [-153, -137],
  [-82, -70],
  [1, 20],
  [52, 68],
  [118, 134],
  [184, 201],
  [260, 274],
] as const;
const scallops = [
  [4, 19],
  [49, 62],
  [105, 127],
  [169, 208],
  [224, 237],
  [251, 269],
] as const;
const warnings = [210, 215, 225, 229, 246, 249, 266, 270, 337, 340, 346, 349, 354, 357, 364, 370];
const between = (z: number, intervals: readonly (readonly [number, number])[]) =>
  intervals.some(([a, b]) => z > a && z < b);

/** @param m - Detail and scheme. @returns Sorted frames shared by every course, including stripe boundaries. */
function stations(m: Skin): number[] {
  const sites = new Set<number>([...frames.map(([z]) => z), ...bands.flat()]);
  if (m.level === 2) {
    for (const z of [-357, -280, -130, -45, -21, 18, 94, 260, 307, 371, 433]) sites.delete(z);
  }
  if (m.params.livery === "separatist") {
    for (const k of knots)
      if (
        m.level < 2 ||
        ![124, 188, 247, 119, 195, 290, 321, 328, 337, 342, 366, 397, 425].includes(k)
      )
        sites.add(k);
  } else if (m.params.livery === "blockade") for (const k of warnings) sites.add(k);
  if (m.level === 0) {
    for (const z of [
      ...gates.flat(),
      ...scallops.flat(),
      ...ribs,
      -314,
      -58,
      -38,
      235,
      316,
      379,
      -59,
      -55,
      -51,
      -335,
      -328,
      -304,
    ])
      sites.add(z);
  }
  if (!m.level) {
    for (let z = -378; z < 440; z += 19) {
      if (!sites.has(z - 1) && !sites.has(z + 1)) sites.add(z);
    }
  }
  return [...sites].sort((a, b) => a - b);
}

/** @param m - Parameters. @param z - Longitudinal midpoint. @param i - Course.
 * @param noise - One deterministic sample per plate. @returns Paint outside the curved inlays.
 */
function colour(m: Skin, z: number, i: number, noise: number): Paint {
  const notch = z < 316 && i >= 7 && i < 10;
  if (notch) return i === 8 ? "carbon" : "trench";
  if (z > -14 && i >= 18 && i < 21) return i === 19 ? "carbon" : "trench";
  if (!m.level) {
    if (i === 6 && between(z, gates)) return "trench";
    if (i >= (z > 168 && z < 209 ? 13 : 16) && i < 18 && between(z, scallops)) return "trench";
  }
  if (z < -33 && z > -336 && i >= 13 && i < 17) {
    if (i === 14) return z < -325 || z > -41 ? "slate" : "steel";
    if (i === 13 || i === 15) return "ash";
    return "dusk";
  }
  if (z > -45 && z < -30 && i < 6 && i > 2) return "gold";
  if (m.params.livery === "blockade") {
    if (z > 210 && z < 370 && i < 16) {
      const yellow = warnings.filter((t) => t < z).length % 2 === 1;
      if (yellow && (z < 229 || i >= 10)) return "gold";
      if ((z < 210.5 || (z >= 215 && z <= 225) || (z >= 229 && z <= 246)) && i <= 11)
        return "stripe";
      if (z > 258 && i >= 4 && i <= 15) return "steel";
    }
  }
  if (between(z, bands) && (z > 0 ? i < 7 : i < 12 || (i >= 17 && z > -136)))
    return noise < 0.28 ? "faded" : "stripe";
  if ((z < -285 && ribs.filter((t) => t < z).length % 2 === 1) || (z < -10 && z > -21))
    return "ash";
  if (i === 0 && z > -36 && z < 370) return z > 300 ? "steel" : "slate";
  if (i >= 21 && z > 205 && z < 446 && i < 23) return i === 21 ? "steel" : "slate";
  if (i >= 20) return noise < 0.14 ? "slate" : noise < 0.52 ? "ash" : "dusk";
  if (i === 7 || i === 17) return "ash";
  return noise < 0.07 ? "ash" : noise < 0.32 ? "dusk" : noise > 0.85 ? "pale" : "shell";
}

/** @param m - Target. @param a - Aft frame. @param b - Forward frame.
 * @param i - Shadow course. @param key - Per-panel address. @param stride - Pitch of the lit windows.
 */
function lights(m: Skin, a: Vec3[], b: Vec3[], i: number, key: number, stride: number) {
  const start = rail(a, i),
    end = rail(b, i);
  const n = Math.floor((end[2] - start[2]) / stride);
  const point = (f: number, h: number): Vec3 => [
    start[0] + (end[0] - start[0]) * f + 0.47,
    start[1] + (end[1] - start[1]) * f + h,
    start[2] + (end[2] - start[2]) * f,
  ];
  for (let j = 0; j < n; j++) {
    const v = sample(key, j);
    if (v < 0.36) continue;
    const f = (j + 0.17) / n,
      t = (j + 0.39 + 0.54 * sample(key, j + 27)) / n;
    const y = v > 0.8 ? 0.4 : -0.65;
    m.face(
      v > 0.91 ? "signal" : "window",
      out,
      point(f, y),
      point(t, y),
      point(t, y + 0.54),
      point(f, y + 0.54),
    );
  }
}

const courses = [
  Array.from({ length: 27 }, (_, i) => i),
  [0, 2, 3, 4, 5, 6, 7, 10, 12, 13, 14, 15, 17, 18, 21, 22, 24, 26],
  [0, 3, 5, 7, 10, 14, 15, 18, 21, 24, 26],
];

/** @param m - One reflected armoured side. @param seed - Prepared detail key.
 * Leave the whole transverse passage open. Its deck, lining and gates are a
 * separate pickable assembly. The forked bow starts on the last frame.
 */
export function wing(m: Skin, seed: number): void {
  const sweep = stations(m);
  const rows = courses[m.level];
  if (!rows) throw new RangeError("Unknown shell detail");
  let a = contour(-382);
  for (const [j, to] of sweep.entries()) {
    const from = sweep[j - 1];
    if (from === undefined) continue;
    const b = contour(to);
    const z = (from + to) / 2;
    const paint = painter(m, a, b, from, to);
    for (const [r, lo] of rows.entries()) {
      const hi = rows[r + 1];
      if (hi === undefined) break;
      if (j === 1) m.face("trench", aft, [0, 0, -382], rail(a, lo), rail(a, hi));
      if (to === 448) m.face("ash", bow, [0, -8, 448], rail(b, lo), rail(b, hi));
      if (lo === 14 && z > bay.aft && z < bay.fore) continue;
      const key = (from + 500) * 32 + lo;
      const noise = sample(seed, key);
      const stain = noise * 100 < m.params.panelDensity ? noise : 0.54;
      paint(lo, hi, colour(m, z, lo, stain));
      if (m.level === 0 && ((lo === 8 && z < 313) || (lo === 19 && z > -10))) {
        lights(m, a, b, lo + 0.44, seed ^ key, lo === 8 ? 3.1 : 2.3);
      }
    }
    a = b;
  }
  cheek(m, seed);
}
