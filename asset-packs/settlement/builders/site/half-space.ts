import type { SitePoint } from "./stream";

/** @param points - Current convex fragment in walk coordinates.
 * @param axis - Forward, vertical or transverse.
 * @param interpolate - Optional observer to interpolate attributed corners in original order.
 * @param bound - Signed clipping plane. @param positive - Keep the positive half.
 * @returns The part not yet excluded from the clearance prism. Triangles
 * with no individual corner inside can still cross a complete walking route. */
export function clip(
  points: readonly SitePoint[],
  axis: 0 | 1 | 2,
  bound: number,
  positive: boolean,
  interpolate?: (a: SitePoint, b: SitePoint, t: number, point: SitePoint) => void,
): SitePoint[] {
  const out: SitePoint[] = [];
  let a = points.at(-1);
  if (!a) return out;
  for (const b of points) {
    const floor = a[axis] - bound,
      ceil = b[axis] - bound;
    if (floor * ceil < 0) {
      const t = floor / (floor - ceil);
      const point: SitePoint = [
        a[0] + (b[0] - a[0]) * t,
        a[1] + (b[1] - a[1]) * t,
        a[2] + (b[2] - a[2]) * t,
      ];
      interpolate?.(a, b, t, point);
      out.push(point);
    }
    if (positive ? ceil >= 0 : ceil <= 0) out.push(b);
    a = b;
  }
  return out;
}
