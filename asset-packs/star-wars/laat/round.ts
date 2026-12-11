import type { Vec3 } from "@scenurgy/contracts";
import type { Paint, Skin } from "./skin";
export const tau = 2 * Math.PI;
/** @param m - Active tessellator. @param close - Close samples. @param medium - Middle samples.
 * @param distant - Coarse samples. @returns Angular sample count for only the requested level.
 */
export function count(m: Skin, close: number, medium: number, distant: number): number {
  return m.level === 0 ? close : m.level === 1 ? medium : distant;
}
/** @param a - First point. @param b - Second point. @param t - Fraction. @returns Affine point along a seam. */
export function mix(a: Vec3, b: Vec3, t: number): Vec3 {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
/** @param a - Reference point. @param b - Offset. @returns Translated drawing position. */
export function shift(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}
/** @param a - First basis vector. @param b - Second basis vector. @returns Orthogonal direction. */
function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
/** @param p - Nonzero vector. @returns Normalised direction in drawing space. */
function unit(p: Vec3): Vec3 {
  const n = Math.hypot(...p);
  return [p[0] / n, p[1] / n, p[2] / n];
}
/** Cylinder or frustum between two arbitrary drawing points. Hidden caps at
 * intersecting joins may be skipped, keeping the many small rails inexpensive.
 * @param m - Target owner. @param paint - Role. @param a - Base. @param b - End.
 * @param r - Base radius. @param s - End radius. @param n - Facets. @param caps - Close both ends.
 */
export function rail(
  m: Skin,
  paint: Paint,
  a: Vec3,
  b: Vec3,
  r: number,
  s = r,
  n = count(m, 10, 7, 5),
  caps = true,
): void {
  const axis = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
  const u = unit(cross(axis, Math.abs(axis[1]) > 0.96 ? [1, 0, 0] : [0, 1, 0])),
    v = cross(axis, u);
  const at = (i: number): Vec3 => {
    const theta = (tau * (i % n)) / n,
      x = Math.cos(theta),
      y = Math.sin(theta);
    return [x * u[0] + y * v[0], x * u[1] + y * v[1], x * u[2] + y * v[2]];
  };
  const point = (p: Vec3, t: Vec3, f: number): Vec3 => [
    p[0] + t[0] * f,
    p[1] + t[1] * f,
    p[2] + t[2] * f,
  ];
  for (let i = 0; i < n; i++) {
    const e = at(i),
      f = at(i + 1),
      p = point(a, e, r),
      q = point(a, f, r),
      l = point(b, e, s),
      k = point(b, f, s);
    m.face(paint, e, p, q, k, l);
    if (caps) {
      m.face(paint, [-axis[0], -axis[1], -axis[2]], a, p, q);
      m.face(paint, axis, b, l, k);
    }
  }
}
/** @param m - Owner. @param paint - Finish. @param c - Local centre. @param d - Principal radii.
 * @param n - Longitude divisions. @param rows - Meridional count. Polar fans avoid axial degeneracies.
 */
export function oval(m: Skin, paint: Paint, c: Vec3, d: Vec3, n: number, rows: number): void {
  // The gradient of the ellipsoid equation gives a continuous optical
  // normal even where the topology switches from quad strips to polar fans.
  const gradient = (v: Vec3): Vec3 => [
    (v[0] - c[0]) / (d[0] * d[0]),
    (v[1] - c[1]) / (d[1] * d[1]),
    (v[2] - c[2]) / (d[2] * d[2]),
  ];
  const point = (i: number, j: number): Vec3 => {
    if (j === 0 || j === rows) return [c[0], c[1] + (j === 0 ? -d[1] : d[1]), c[2]];
    const a = (tau * (i % n)) / n,
      b = Math.PI * (j / rows - 0.5);
    return [
      c[0] + d[0] * Math.cos(a) * Math.cos(b),
      c[1] + d[1] * Math.sin(b),
      c[2] + d[2] * Math.sin(a) * Math.cos(b),
    ];
  };
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < n; i++) {
      const p = point(i, j),
        q = point(i + 1, j),
        r = point(i + 1, j + 1),
        t = point(i, j + 1);
      const centre = mix(p, r, 0.5),
        dir: Vec3 = [centre[0] - c[0], centre[1] - c[1], centre[2] - c[2]];
      if (j === 0) m.face(paint, dir, p, r, t, undefined, gradient);
      else if (j === rows - 1) m.face(paint, dir, p, q, r, undefined, gradient);
      else m.face(paint, dir, p, q, r, t, gradient);
    }
}
