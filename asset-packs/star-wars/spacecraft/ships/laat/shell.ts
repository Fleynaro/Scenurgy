import type { Vec3 } from "@scenurgy/contracts";
import { down, bow, aft } from "../cruiser/mesh";
import { sample } from "../../shared/paint";
import { chinId, chinFace } from "./layout";
import type { Paint, Skin } from "./skin";
import { mix, rail, oval, tau, count } from "./round";

/** Longitudinal station, widest point, outer shoulder, chine and belly height. */
type Section = readonly [z: number, girth: number, shoulder: number, chine: number, base: number];
const nose: readonly Section[] = [
  [1.62, 1.95, 1.295, 2.05, 0.04],
  [2.57, 2.04, 1.347, 2.08, 0],
  [3.45, 2.035, 1.291, 2.127, 0],
  [4.32, 2.0, 1.21, 2.139, 0],
  [5.07, 1.965, 1.101, 2.168, 0],
  [5.61, 1.9, 1.034, 2.196, 0.023],
  [6.03, 1.78, 0.898, 2.215, 0.049],
  [6.36, 1.59, 0.797, 2.237, 0.1],
  [6.65, 1.328, 0.701, 2.273, 0.137],
  [6.86, 0.819, 0.537, 2.28, 0.195],
  [7.03, 0.455, 0.321, 2.28, 0.3],
  [7.095, 0.186, 0.173, 2.274, 0.374],
];
const tail: readonly Section[] = [
  [-8.795, 0.22, 0.22, 3.42, 3.17],
  [-8.66, 0.67, 0.63, 3.158, 2.68],
  [-8.23, 0.886, 0.826, 2.9, 2.27],
  [-7.87, 1.02, 0.953, 2.57, 1.91],
  [-7.1, 1.264, 1.154, 2.24, 0.96],
  [-6.31, 1.82, 1.26, 2.125, 0.12],
  [-5.65, 1.974, 1.31, 2.08, 0.024],
  [-4.41, 2.025, 1.365, 2.071, 0.021],
  [-3.69, 1.973, 1.345, 2.085, 0.041],
];
/** @param f - Cross section. @param side - Signed half. @param rear - Sweep taper aft.
 * @returns Perimeter from keel to the common lower roof lip.
 */
function outline(f: Section, side: number, rear: boolean): Vec3[] {
  const [z, w, a, h, b] = f;
  const level = rear ? Math.max(3.08, h + 0.32) : 2.967;
  const shift = rear
    ? Math.min(0.54, 0.54 * Math.max(0, (z + 7.05) / 3.36))
    : Math.min(0.49, 0.49 * Math.max(0, (3.5 - z) / 1.88));
  const sweep = z <= -7.87 ? 0 : shift;
  const at = (x: number, y: number, t: number): Vec3 => [side * x, y, z + t * sweep];
  const m = h - b;
  return [
    at(0, b, 0),
    at(0.55 * w, b, 0),
    at(0.758 * w, b + 0.043 * m, 0.02),
    at(0.877 * w, b + 0.106 * m, 0.09),
    at(0.963 * w, b + 0.195 * m, 0.18),
    at(w, b + 0.301 * m, 0.26),
    at(0.978 * w, b + 0.426 * m, 0.38),
    at(mixWidth(w, a, 0.45), b + 0.766 * m, 0.565),
    at(mixWidth(w, a, 0.77), h - 0.035 * m, 0.73),
    at(a, h, 0.78),
    at(a * 0.996, h + 0.079 * (level - h), 0.805),
    at(a * 0.994, level, 1),
  ];
}
/** @param w - Belt width. @param a - Shoulder. @param t - Fraction of shoulder transition.
 * @returns Width at intermediate chine. */
function mixWidth(w: number, a: number, t: number) {
  return w + (a - w) * t;
}
/** @param m - Hull. @param sections - Stations increasing toward the bow. @param rear - Aft stock.
 * @param seed - Stable key for scuff locations independent of traversal and other parts.
 */
function sweep(m: Skin, sections: readonly Section[], rear: boolean, seed: number) {
  for (const side of [-1, 1])
    for (const [i, f] of sections.entries()) {
      const a = outline(f, side, rear),
        next = sections[i + 1];
      if (i === 0 || !next) {
        const centre: Vec3 = [0, (f[3] + f[4]) * 0.5, f[0]];
        const dir = i === 0 ? aft : bow;
        for (const [j, v] of a.entries()) {
          const end = a[j + 1] ?? [0, v[1], v[2]];
          m.face(i === 0 || rear ? "steel" : "shell", dir, v, end, centre);
        }
      }
      if (!next) break;
      const b = outline(next, side, rear);
      for (const [j, p] of a.entries()) {
        const q = a[j + 1],
          r = b[j + 1],
          s = b[j];
        if (!q || !r || !s) break;
        const normal: Vec3 = [side * (q[1] - p[1]), side * (p[0] - q[0]), 0];
        const wrap = !rear && ((i >= 8 && j < 8) || (i >= 6 && j === 7));
        const coat: Paint = wrap
          ? "olive"
          : j === 9
            ? "ash"
            : rear && j === 10
              ? "ash"
              : j < 2
                ? "ash"
                : "shell";
        m.face(coat, normal, p, q, r, s);
        if (m.level === 2) continue;
        const pos = (u: number, v: number, off = 0.006): Vec3 => {
          const k = mix(mix(p, q, u), mix(s, r, u), v);
          const front = rear && i < 5 ? -1 : !rear && i > 6 ? 1 : 0;
          return [
            k[0] + (j > 0 ? side * off : 0),
            Math.max(0.001, k[1] + (j < 3 ? -1 : j > 5 ? 1 : 0) * off * 0.5),
            k[2] + front * off,
          ];
        };
        const patch = (c: Paint, u: number, t: number, l: number, h: number, d = 0.006) => {
          m.face(c, normal, pos(u, l, d), pos(t, l, d), pos(t, h, d), pos(u, h, d));
        };
        if (i % 2 === 1 && !wrap) patch("seam", 0, 1, 0, 0.024);
        if (j === 8 || j === 10 || j === 1) patch("seam", 0.01, 0.043, 0, 1);
        if (!rear && j === 10 && i === 2) {
          m.face(
            "gold",
            normal,
            pos(0.19, 0.08, 0.021),
            pos(0.21, 0.76, 0.021),
            pos(0.74, 0.38, 0.021),
          );
        }
        if (!rear && j === 7 && i === 5)
          m.face("olive", normal, pos(0.97, 0), pos(0.97, 1), pos(0.08, 1));
        if (m.level === 0 && sample(seed, i * 31 + j) > 0.72 && !wrap) {
          patch("ash", 0.14, 0.19, 0.06, 0.62, 0.016);
          patch("pale", 0.23, 0.28, 0.06, 0.37, 0.016);
        }
      }
    }
}
/** @param m - Fuselage. @param seed - Weathering address. The paired decorative
 * forward projections are fixed elements of the miniature's silhouette.
 */
export function prow(m: Skin, seed: number) {
  sweep(m, nose, false, seed);
  const spine: readonly [number, number, number][] = [
    [0.18, 6.854, 0.046],
    [0.4, 7.12, 0.09],
    [1.62, 7.147, 0.078],
    [2.37, 7.138, 0.081],
    [2.56, 7.128, 0.168],
    [2.99, 7.124, 0.178],
  ];
  for (const [i, [y, z, w]] of spine.entries()) {
    const r = spine[i + 1];
    if (!r) break;
    m.face(
      i >= 4 ? "ash" : "steel",
      bow,
      [-w, y, z],
      [w, y, z],
      [r[2], r[0], r[1]],
      [-r[2], r[0], r[1]],
    );
    for (const sign of [-1, 1])
      m.face(
        "seam",
        [sign, 0, 0],
        [w * sign, y, z],
        [w * sign, y, z - 0.15],
        [r[2] * sign, r[0], r[1] - 0.15],
        [r[2] * sign, r[0], r[1]],
      );
  }
  m.box("shell", [-0.18, 2.561, 6.98], [0.18, 3.23, 7.162]);
  m.box("pale", [-0.145, 3.051, 7.135], [0.145, 3.223, 7.197]);
  for (const side of [-1, 1]) {
    const c: Vec3 = [side * 0.998, 0.979, 6.484];
    const n = count(m, 36, 22, 9);
    const axis: Vec3 = [0.375 * side, 0, 1];
    // Oblique escutcheons blend into the rounded cheek instead of sitting on a flat bulkhead.
    const rim = (j: number, r: number, d: number): Vec3 => {
      const u = Math.cos((tau * j) / n),
        v = Math.sin((tau * j) / n);
      return [c[0] + side * r * u, c[1] + r * v, c[2] + d - 0.402 * r * u - 0.091 * u * u];
    };
    for (let j = 0; j < n; j++) {
      const draw = (coat: Paint, r1: number, z1: number, r2: number, z2: number) => {
        m.face(coat, axis, rim(j, r1, z1), rim(j + 1, r1, z1), rim(j + 1, r2, z2), rim(j, r2, z2));
      };
      draw("shell", 0.917, -0.49, 0.843, 0.222);
      draw("shell", 0.843, 0.222, 0.803, 0.429);
      draw("ash", 0.803, 0.429, 0.747, 0.481);
      draw("seam", 0.747, 0.481, 0.691, 0.461);
      draw("trench", 0.691, 0.461, 0.577, 0.425);
      // Keep the dark liner in front of the olive cheek all the way to the
      // centre. A cone falling back to c lets the underlying shell break through.
      m.face("carbon", axis, rim(j, 0.577, 0.425), rim(j + 1, 0.577, 0.425), [
        c[0],
        c[1],
        c[2] + 0.456,
      ]);
    }
    oval(
      m,
      "ash",
      [side * 0.986, 0.968, 6.713],
      [0.593, 0.617, 0.572],
      count(m, 32, 16, 8),
      count(m, 18, 12, 6),
    );
    const pt = (z: number): Vec3 => [side * (0.984 + (z - 7.14) * 0.093), 0.98, z];
    rail(m, "seam", pt(7.209), pt(7.353), 0.137, 0.107, count(m, 16, 12, 6));
    rail(m, "steel", pt(7.3), pt(8.795), 0.058, 0.042, count(m, 16, 10, 6));
    // Isolate the existing cap inside the same paint batch in the furnished
    // edition only. Older hulls keep their original semantic ranges.
    if (m.furnished) m.select(chinId(side));
    rail(m, "ash", chinFace(side, 8.76), chinFace(side, 8.845), 0.049, 0.049, count(m, 16, 10, 6));
    if (m.furnished) m.select();
    if (m.level !== 2) {
      rail(m, "ash", pt(7.631), pt(8.708), 0.069, 0.052, 12);
      for (let j = 0; j < 3; j++)
        rail(m, "shell", pt(7.32 + j * 0.046), pt(7.35 + j * 0.046), 0.084, 0.082, 10);
    }
  }
}
/** @param m - Rear envelope, lower service ramp and inspection panels.
 * Aft details are an interpretation of the swept silhouette visible beside the bay.
 */
export function stern(m: Skin) {
  sweep(m, m.level === 2 ? tail.filter((_, i) => i !== 2 && i !== 6) : tail, true, 541);
  const frame = (x: number, t: number, h = 0): Vec3 => [
    (1.255 - 0.507 * t) * x,
    0.076 + 2.64 * t - h,
    -6.31 - 2.401 * t - h,
  ];
  const normal: Vec3 = [0, -1, -1];
  const panel = (c: Paint, l: number, r: number, s: number, t: number, h: number) => {
    m.face(c, normal, frame(l, s, h), frame(r, s, h), frame(r, t, h), frame(l, t, h));
  };
  panel("steel", -1, 1, 0, 1, 0.017);
  panel("ash", -0.955, 0.955, 0.052, 0.983, 0.029);
  panel("seam", -0.82, 0.82, 0.085, 0.96, 0.049);
  panel("shell", -0.775, 0.775, 0.101, 0.942, 0.057);
  panel("stripe", -0.16, 0.16, 0.12, 0.923, 0.066);
  for (const sign of [-1, 1]) {
    rail(
      m,
      "steel",
      frame(sign * 0.977, 0.019, 0.028),
      frame(sign * 0.977, 0.961, 0.028),
      0.085,
      0.062,
      count(m, 14, 8, 6),
    );
    if (m.level !== 2) {
      for (let i = 0; i < 13; i++)
        panel("seam", 0.27 * sign, 0.7 * sign, 0.17 + 0.049 * i, 0.193 + 0.049 * i, 0.075);
      for (let j = 0; j < 4; j++)
        panel("pale", 0.865 * sign, 0.91 * sign, 0.12 + j * 0.19, 0.26 + j * 0.19, 0.047);
    }
    if (m.level < 2) {
      m.tile("seam", 0.026, sign * 0.33, sign * 1.58, -4.79, 1.61, down);
      for (let i = 0; i < 6; i++) {
        const z = i * 1.041 - 4.73;
        m.tile(
          i % 3 === 0 ? "ash" : "shell",
          0.019,
          sign * 0.376,
          sign * 1.532,
          z,
          z + 0.974,
          down,
        );
        m.tile("steel", 0.014, sign * 0.458, sign * 0.77, z + 0.191, z + 0.71, down);
        if (!m.level)
          for (let j = 0; j < 6; j++)
            m.tile(
              "seam",
              0.009,
              sign * 0.49,
              sign * 0.74,
              z + 0.221 + j * 0.078,
              z + 0.25 + j * 0.078,
              down,
            );
      }
    }
  }
  rail(m, "steel", [0, 3.807, -8.29], [0, 3.807, -8.693], 0.36, 0.294, count(m, 24, 14, 9));
  rail(m, "ash", [0, 3.807, -8.66], [0, 3.807, -8.812], 0.24, 0.21, count(m, 22, 12, 8));
  rail(m, "trench", [0, 3.807, -8.81], [0, 3.807, -8.845], 0.161, 0.136, count(m, 22, 12, 8));
  // Keep navigation beacons present at every range, even with both side blisters omitted.
  for (const k of [-1, 1])
    rail(
      m,
      "signal",
      [k * 0.308, 4.292, -8.405],
      [k * 0.308, 4.292, -8.453],
      0.062,
      0.053,
      count(m, 10, 7, 5),
    );
}
