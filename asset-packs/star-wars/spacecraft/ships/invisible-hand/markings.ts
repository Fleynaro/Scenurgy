import type { Vec3 } from "@scenurgy/contracts";
import { outward, rail } from "./loft";
import type { Paint, Skin } from "./skin";

/** Station, upper and lower rail of the enamel, then optional light centre. */
type Line = readonly [number, number, number, number?, number?];
// Each long pennant starts in a fine trailing point and curves over the cheek.
// Keep the recognition marks in the skin, so grazing cameras see no offset plane.
const pennant: readonly Line[] = [
  [101, 10.6, 10.6],
  [124, 11.1, 12.3],
  [159, 11.35, 13.55],
  [188, 11.1, 15.9],
  [220, 10.75, 17.1],
  [247, 10.1, 17.25],
  [271, 10.15, 15.8],
  [295, 10.2, 12.9],
  [313, 10.2, 10.2],
];
const plume: readonly Line[] = [
  [95, 4.5, 4.5],
  [119, 5.24, 6.34],
  [145, 5.69, 7],
  [195, 5.55, 7.3],
  [235, 4.45, 7.4],
  [268, 3.68, 7.58],
  [290, 4.44, 7.37],
  [313, 6.78, 6.78],
];
const eye: readonly Line[] = [
  [320, 10.83, 10.83],
  [321, 9.49, 12.1],
  [324, 8.25, 13.15],
  [328, 7.45, 13.71],
  [334, 6.67, 14.12, 10.85, 10.85],
  [337, 6.44, 14.25, 9.25, 12.17],
  [342, 6.15, 14.36, 8.42, 12.6],
  [352, 5.87, 14.48, 7.86, 12.89],
  [366, 5.92, 14.51, 7.81, 12.98],
  [381, 6.41, 14.46, 8.26, 12.98],
  [397, 7.63, 14.26, 9.21, 12.85],
  [411, 9.13, 13.88, 10.48, 12.62],
  [425, 11.02, 13.41, 12.21, 12.21],
  [435, 12.37, 12.37],
];
const paths = [pennant, plume, eye];
export const knots = paths.flatMap((path) => path.map(([z]) => z));

/** @param path - Inlay boundaries. @param z - Section. @returns Four ordered rail cuts. */
function cuts(path: readonly Line[], z: number): number[] {
  for (const [i, a] of path.entries()) {
    const b = path[i + 1];
    if (!b || z > b[0]) continue;
    const t = (z - a[0]) / (b[0] - a[0]);
    const mix = (l: number, r: number) => l + (r - l) * t;
    return [
      mix(a[1], b[1]),
      mix(a[3] ?? a[2], b[3] ?? b[2]),
      mix(a[4] ?? a[2], b[4] ?? b[2]),
      mix(a[2], b[2]),
    ];
  }
  throw new RangeError("Drawing outside a hull marking");
}

/** @param m - Mirrored shell. @param a - Aft section. @param b - Fore section.
 * @param from - First longitudinal station. @param to - Second station.
 * @returns A painter for the panel rows between those two stations.
 */
export function painter(m: Skin, a: Vec3[], b: Vec3[], from: number, to: number) {
  const marks =
    m.params.livery === "separatist"
      ? paths
          .filter((path) => from >= Number(path[0]?.[0]) && to <= Number(path.at(-1)?.[0]))
          .map((path) => ({ aft: cuts(path, from), fore: cuts(path, to) }))
      : [];
  return (lo: number, hi: number, base: Paint) => {
    const edge = outward(rail(a, lo), rail(a, hi));
    const mark =
      (lo >= 10 || hi <= 7 || from >= 320) && hi <= 18
        ? marks.find(
            ({ aft, fore }) =>
              Math.min(Number(aft[0]), Number(fore[0])) < hi &&
              Math.max(Number(aft[3]), Number(fore[3])) > lo,
          )
        : undefined;
    const p = rail(a, lo),
      q = rail(b, lo),
      r = rail(b, hi),
      s = rail(a, hi);
    if (!mark) {
      m.face(base, edge, p, q, r, s);
      return;
    }
    // Intersect in rail space. Clamping both ends of an oblique stroke to
    // the same panel edge creates a sawtooth wherever it crosses several rows.
    const position = (t: number, row: number): Vec3 => {
      const u = (row - lo) / (hi - lo);
      const coord = (axis: 0 | 1) =>
        (p[axis] * (1 - u) + s[axis] * u) * (1 - t) + (q[axis] * (1 - u) + r[axis] * u) * t;
      return [coord(0), coord(1), from + (to - from) * t];
    };
    const times = new Set([0, 1]);
    for (const [i, x] of mark.aft.entries()) {
      const y = Number(mark.fore[i]);
      if (x === y) continue;
      for (const row of [lo, hi]) {
        const t = (row - x) / (y - x);
        if (t > 1e-7 && t < 1 - 1e-7) times.add(t);
      }
    }
    const stops = [...times].sort((x, y) => x - y);
    const clamp = (v: number) => (v < lo + 0.00001 ? lo : v > hi - 0.00001 ? hi : v);
    for (const [i, t] of stops.entries()) {
      const u = stops[i + 1];
      if (u === undefined) break;
      let left = lo,
        right = lo;
      for (const [k, paint] of ([base, "stripe", "ceramic", "stripe", base] as const).entries()) {
        const l = mark.aft[k] ?? hi,
          h = mark.fore[k] ?? hi;
        const x = clamp(l + (h - l) * t),
          y = clamp(l + (h - l) * u);
        if (x === left && y === right) continue;
        const a0 = position(t, left),
          b0 = position(u, right);
        if (x === left) m.face(paint, edge, a0, b0, position(u, y));
        else if (y === right) m.face(paint, edge, a0, b0, position(t, x));
        else m.face(paint, edge, a0, b0, position(u, y), position(t, x));
        left = x;
        right = y;
      }
    }
  };
}
