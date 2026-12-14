import { clip } from "../karst-check";
import type { Triangle } from "../cavern-check";
import type { SitePoint } from "../stream";

/** @param groups - Material-enforced claims, in actual draw order.
 * @param a - Start of one unbroken grade in owner-local metres.
 * @param b - End of that grade. @param half - Required half-width.
 * @returns Whether the projected support covers the entire exact strip.
 * Sampling just the turns would miss an intermediate hole. Clip only
 * upward wearing surfaces, then integrate the signed horizontal area
 * in the walking plane. An untouched upper floor cannot fill a gap below. */
export function supported(
  groups: ReadonlyMap<string, readonly Triangle[]>,
  a: SitePoint,
  b: SitePoint,
  half: number,
): boolean {
  const dx = b[0] - a[0],
    dz = b[2] - a[2],
    length = Math.hypot(dx, dz);
  if (!(length > 0)) return false;
  const ux = dx / length,
    uz = dz / length,
    slope = (b[1] - a[1]) / length;
  const project = (v: SitePoint): SitePoint => {
    const x = v[0] - a[0],
      z = v[2] - a[2],
      s = x * ux + z * uz;
    return [s, v[1] - a[1] - s * slope, z * ux - x * uz];
  };
  const left = Math.min(a[0], b[0]) - half,
    right = Math.max(a[0], b[0]) + half;
  const rear = Math.min(a[2], b[2]) - half,
    front = Math.max(a[2], b[2]) + half;
  let area = 0;
  for (const [name, faces] of groups) {
    if (name !== "approach" && name !== "floor" && !name.endsWith(":floor")) continue;
    for (const [p, q, r] of faces) {
      if (
        Math.min(p[0], q[0], r[0]) > right ||
        Math.max(p[0], q[0], r[0]) < left ||
        Math.min(p[2], q[2], r[2]) > front ||
        Math.max(p[2], q[2], r[2]) < rear
      )
        continue;
      let poly = clip(clip([project(p), project(q), project(r)], 0, 0, true), 0, length, false);
      poly = clip(clip(poly, 2, -half, true), 2, half, false);
      if (poly.length < 3 || poly.every((v) => v[1] < -0.2) || poly.every((v) => v[1] > 0.2))
        continue;
      let last = poly.at(-1),
        sum = 0;
      if (!last) return false;
      for (const next of poly) {
        sum += last[2] * next[0] - last[0] * next[2];
        last = next;
      }
      // A neighbouring nonparallel shelf can meet only an endpoint,
      // whose zero projected area is not a step or a second support.
      if (Math.abs(sum) < 1e-10) continue;
      if (sum < 0 || poly.some((v) => Math.abs(v[1]) > 0.008)) return false;
      area += 0.5 * sum;
    }
  }
  return Math.abs(area - 2 * half * length) < 0.00001;
}
