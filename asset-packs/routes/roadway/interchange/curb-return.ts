import { cross, scale, shift, sub, type Point } from "../../core/index";

/** Signed local X/Z sides of one measured footway at carriageway datum Y. */
export interface ReturnCut {
  readonly inner: Point;
  readonly outer: Point;
  readonly width: number;
}
/** One outward tangent, its bordering curb and the real motor allocation. */
export interface ReturnMouth {
  readonly cut: ReturnCut;
  readonly forward: Point;
  readonly lanes: number;
}

const deg = Math.PI / 180;
/** Physical lower limit for the curve's leftover inner walking strip (m). */
const rimMargin = 0.30;
/** Leave a short straight at both physical throats, including their curb ramps. */
const throatTail = 0.24;
/** Keep sharper historic/skew chamfers. A gap below 70° would send drivers
 * through a turn over 110°; retaining room for broader steering arcs is
 * more useful there than tightening an already constrained corner. */
const minimumAngle = 70 * deg, maximumAngle = 124 * deg;
/** Round smooth enough for close approach without a second collision topology. */
const stepAngle = 13 * deg;
const minFootway = 1.25;
const metricNoise = 1e-7;
const area = (a: Point, b: Point, c: Point) => cross(sub(b, a), sub(c, a))[1];
const determinant = (a: Point, b: Point) => a[0] * b[2] - a[2] * b[0];

/** @param v - Native forward, whose Y may contain an independent grade.
 * @returns Same tangent projected into the local X/Z plane. */
function direction(v: Point): Point {
  const h = Math.hypot(v[0], v[2]);
  return [v[0] / h, 0, v[2] / h];
}

/** @param q - Candidate sector sample. @param centre - Original fan root.
 * @param a - Old first mouth corner. @param b - Old second mouth corner.
 * @returns Whether the stock stays inside its former reserved triangular
 * footprint. The tolerance is area (m²), never room for a different parcel. */
function inside(q: Point, centre: Point, a: Point, b: Point) {
  return area(centre, a, q) >= -metricNoise &&
    area(a, b, q) >= -metricNoise && area(b, centre, q) >= -metricNoise;
}

/** @param centre - Current hub's local centre at road datum.
 * @param first - First bordering curb in native perimeter order.
 * @param next - Adjacent bordering curb in the same order.
 * @returns Internal cuts of a circular kerb and its concentric footway, or
 * no change to the legacy corner. The external walk + motor sockets are
 * never divided, shifted or repainted by the return.
 *
 * Intersect the two inward rays A − tₐ·Fa and B − tᵦ·Fb at Q. For the
 * angle α between outgoing tangents, a circle of radius r touches both
 * rays at r·cot(α/2) from Q; its centre lies on their bisector at
 * r·csc(α/2). On a 90° corner these distances are r and r·√2.
 * A right-angle avenue-to-local return is intentionally tighter than
 * two equally wide street approaches. It is bounded by measured room,
 * not a street name, an era-independent minimum or a preset seed.
 */
export function solveCurbReturn(centre: Point, first: ReturnMouth, next: ReturnMouth, radiusGoal?: number) {
  const a = first.cut, b = next.cut;
  if (a.width < minFootway || b.width < minFootway ||
      Math.abs(a.inner[1] - centre[1]) > metricNoise || Math.abs(b.inner[1] - centre[1]) > metricNoise)
    return;
  const u = direction(first.forward), v = direction(next.forward);
  const alpha = Math.acos(Math.max(-1, Math.min(1, u[0] * v[0] + u[2] * v[2])));
  if (!(alpha >= minimumAngle && alpha <= maximumAngle)) return;
  const slope = determinant(u, v);
  const separation = sub(a.inner, b.inner);
  const da = determinant(separation, v) / slope, db = determinant(separation, u) / slope;
  if (!(da > throatTail && db > throatTail)) return;
  const half = alpha / 2;
  // Design radii (metres), not a regulatory rule. An avenue-to-local T
  // should still feel different from a wide-large street encounter.
  const goal = radiusGoal ?? (Math.min(first.lanes, next.lanes) >= 3 ? 6.6 :
    Math.max(first.lanes, next.lanes) >= 3 ? 3.9 : 4.6);
  const radius = Math.min(goal, (Math.min(da, db) - throatTail) * Math.tan(half));
  if (!(radius >= Math.max(a.width, b.width) + rimMargin)) return;
  const miter = shift(a.inner, u, -da);
  const tangent = radius / Math.tan(half);
  const start = shift(miter, u, tangent), finish = shift(miter, v, tangent);
  const bisector = direction([u[0] + v[0], 0, u[2] + v[2]]);
  const circle = shift(miter, bisector, radius / Math.sin(half));
  const bearing = (p: Point) => Math.atan2(p[0] - circle[0], p[2] - circle[2]);
  const startAngle = bearing(start), stop = bearing(finish) - startAngle;
  const sweep = Math.atan2(Math.sin(stop), Math.cos(stop));
  const n = Math.ceil(Math.abs(sweep) / stepAngle);
  const cuts = Array.from({ length: n + 1 }, (_, j): ReturnCut => {
    const t = j / n, angle = startAngle + sweep * t;
    const radial: Point = [Math.sin(angle), 0, Math.cos(angle)];
    const width = a.width * (1 - t) + b.width * t;
    return { inner: shift(circle, radial, radius), outer: shift(circle, radial, radius - width), width };
  });
  // For a normal road polygon the footway is outside the asphalt, hence
  // toward the centre of this *inward* return. Confirm monotonically
  // ordered sectors and both raised walk triangles before touching a mesh.
  if (cuts.some(q => !inside(q.inner, centre, a.inner, b.inner) ||
      !inside(q.outer, centre, a.outer, b.outer))) return;
  let former = a;
  for (const q of [...cuts, b]) {
    if (area(centre, former.inner, q.inner) <= metricNoise ||
        area(centre, former.outer, q.outer) <= metricNoise ||
        area(former.inner, former.outer, q.outer) <= metricNoise ||
        area(former.inner, q.outer, q.inner) <= metricNoise)
      return;
    former = q;
  }
  return { cuts, miter, firstAxis: u, nextAxis: v, circle, radius };
}

/** The ordinary corner keeps exactly the first, unspecialised radius policy. */
export const curbReturn = (centre: Point, first: ReturnMouth, next: ReturnMouth) =>
  solveCurbReturn(centre, first, next)?.cuts;
