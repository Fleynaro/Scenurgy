import type { Bounds, XZ } from "../contracts";
import { boundsOf, pointInPolygon, segmentDistance } from "../core";
import { expand, touches } from "../core/spatial";
import type { Sweep } from "./types";

/** Millimetres are a source convention, not a snapping rule for transforms. */
export const address = (...parts: (string | number)[]) => JSON.stringify(["streets", ...parts]);
export const distance = (a: XZ, b: XZ) => Math.hypot(a.x - b.x, a.z - b.z);
export const heading = (a: XZ, b: XZ) => Math.atan2(b.x - a.x, b.z - a.z);
export const interpolate = (a: XZ, b: XZ, t: number): XZ => ({
  x: a.x + (b.x - a.x) * t,
  z: a.z + (b.z - a.z) * t,
});

/** @param c - Absolute origin. @param yaw - Rotation from +Z to +X in radians.
 * @param x - Right displacement. @param z - Forward displacement.
 * @returns World metres, still double precision. */
export function offset(c: XZ, yaw: number, x: number, z: number): XZ {
  const a = Math.cos(yaw),
    b = Math.sin(yaw);
  return { x: c.x + a * x + b * z, z: c.z - b * x + a * z };
}

/** @param c - Origin. @param yaw - Frame orientation.
 * @param p - Absolute station. @returns Coordinates in the rotated frame. */
export function relative(c: XZ, yaw: number, p: XZ): XZ {
  return offset({ x: 0, z: 0 }, -yaw, p.x - c.x, p.z - c.z);
}

/** @param c - Centre of an oriented rectangle. @param yaw - Front normal.
 * @param width - Full frontage. @param depth - Full depth.
 * @returns Counterclockwise corners in XZ. */
export function corners(c: XZ, yaw: number, width: number, depth: number) {
  return [
    offset(c, yaw, -width / 2, -depth / 2),
    offset(c, yaw, width / 2, -depth / 2),
    offset(c, yaw, width / 2, depth / 2),
    offset(c, yaw, -width / 2, depth / 2),
  ];
}

/** @param a - First endpoint. @param b - Second endpoint.
 * @param radius - Full swept reservation is twice this width.
 * @returns Broad phase box plus its true centre-line reference. */
export function sweep(a: XZ, b: XZ, radius: number): Sweep {
  return { a, b, radius, bounds: expand(boundsOf([a, b]), radius) };
}

/** @param a - First line start. @param b - First line end.
 * @param c - Second line start. @param d - Second line end.
 * @returns Intersection fractions for two finite, non-parallel segments.
 * For a parallel segment the metric separation test below still checks the
 * overlap of the endpoints; touching parallel lines cannot invent a crossing. */
export function cut(a: XZ, b: XZ, c: XZ, d: XZ) {
  const x = b.x - a.x,
    z = b.z - a.z,
    m = d.x - c.x,
    n = d.z - c.z,
    det = x * n - z * m;
  if (Math.abs(det) < 1e-10) return;
  const t = ((c.x - a.x) * n - (c.z - a.z) * m) / det,
    u = ((c.x - a.x) * z - (c.z - a.z) * x) / det;
  if (t >= -1e-9 && t <= 1 + 1e-9 && u >= -1e-9 && u <= 1 + 1e-9) return { t, u };
  return undefined;
}

/** @param a - First segment. @param b - Second segment.
 * @returns True if the projected physical courses intersect. */
export function crosses(a: Sweep, b: Sweep) {
  if (!touches(a.bounds, b.bounds)) return false;
  if (cut(a.a, a.b, b.a, b.b)) return true;
  return (
    Math.min(
      segmentDistance(a.a, b.a, b.b),
      segmentDistance(a.b, b.a, b.b),
      segmentDistance(b.a, a.a, a.b),
      segmentDistance(b.b, a.a, a.b),
    ) <=
    a.radius + b.radius
  );
}

/** @param box - Axis-aligned reservation. @param road - Metric road strip.
 * @returns True for intersection with the actual sweep, rather than the full
 * diagonal's bounding square. Use a conservative cap around both ends. */
export function hits(box: Bounds, road: Sweep) {
  if (!touches(box, road.bounds)) return false;
  const { min, max } = expand(box, road.radius);
  let lo = 0,
    hi = 1;
  for (const axis of ["x", "z"] as const) {
    const start = road.a[axis],
      d = road.b[axis] - start;
    if (Math.abs(d) < 1e-12) {
      if (start < min[axis] || start > max[axis]) return false;
      continue;
    }
    const a = (min[axis] - start) / d,
      b = (max[axis] - start) / d;
    lo = Math.max(lo, Math.min(a, b));
    hi = Math.min(hi, Math.max(a, b));
  }
  return lo <= hi;
}

/** @param loop - Land-use boundary. @param a - Start. @param b - End.
 * @param clearance - Minimum margin inside the boundary in metres.
 * @returns Unlike endpoint-only tests, this rejects bridging a polygon notch. */
export function within(loop: readonly XZ[], a: XZ, b: XZ, clearance: number) {
  if (!pointInPolygon(a, loop) || !pointInPolygon(b, loop)) return false;
  const test = sweep(a, b, clearance);
  let prev = loop.at(-1);
  for (const p of loop) {
    if (prev && crosses(test, sweep(prev, p, 0))) return false;
    prev = p;
  }
  return true;
}

/** @param polygon - Convex parcel envelope. @param road - Centreline and half-width.
 * @returns Whether the actual oriented envelope consumes paved/support space. */
export function occupies(polygon: readonly XZ[], road: Sweep) {
  if (pointInPolygon(road.a, polygon)) return true;
  let prev = polygon.at(-1);
  for (const p of polygon) {
    if (prev && crosses(road, sweep(prev, p, 0))) return true;
    prev = p;
  }
  return false;
}
