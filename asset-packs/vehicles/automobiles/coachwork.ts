import type { Car, V, Pen, Paint } from "./mesh";
import { mix, ease } from "./layout";

/** @param a - First station. @param b - Last station. @param n - Positive chord count.
 * @returns Ordered knots with exact end values, even if the spacing is irrational. */
export function run(a: number, b: number, n: number) {
  return Array.from({ length: n + 1 }, (_, i) => (i === n ? b : mix(a, b, i / n)));
}

/** @param car - Shared hard points. @param sign - Left −1, right +1.
 * @param z - Station on the unwrapped side. @param v - Sill to shoulder fraction.
 * @param dx - Local relief measured outwards in metres. @returns Moulded panel point.
 *
 * The last few centimetres of side sheet have to meet a curved end panel.
 * Spread the return over the available overhang *outside* the circular wheel
 * opening. Linear shrinkage stays monotone even for the shortest admissible
 * overhang. The upper corner may carry a windscreen very near that end, so
 * keep the shoulder still until we pass the glass foot as well.
 */
export function side({ d }: Car, sign: number, z: number, v: number, dx = 0): V {
  const end = z < 0 ? -1 : 1;
  const edge = Math.abs(end > 0 ? d.front : d.rear) + d.r + d.gap + 0.005;
  const glass = end > 0 ? d.frontBase : -d.rearBase;
  const start = mix(edge, Math.max(edge, glass), v ** 4);
  const turn = Math.max(0, (Math.abs(z) - start) / (d.nose - start));
  const corner = d.end(end, 1, v);
  // The raised boot pan starts at the back of the arch, not at the
  // bumper. Carry its lower pressing along the whole quarter. It fades
  // out below the arch crown, leaving the rocker ahead of the axle alone.
  // Only the chin still slopes up over its short approach to the bumper.
  const rise = (end < 0 ? d.survey?.rearPress : d.survey?.frontPress)
    ? corner[1] - mix(d.floor, d.shoulder(end * d.nose), v)
    : 0;
  return [
    sign * (d.flank(z, v) + dx),
    mix(d.floor, d.shoulder(z), v) + rise * (z < d.rear ? 1 : turn),
    z + turn * (corner[2] - end * d.nose),
  ];
}

/** @param car - Vehicle proportions. @param end - +1 bonnet, −1 boot.
 * @param u - Signed fraction across the lid. @param t - Screen base to bumper.
 * @param dy - Optional upward displacement in metres. @returns A point shared
 * by the lid, shoulder and bonnet accessories.
 *
 * The two boundary rows are prescribed by the cabin and the bumper. Blend
 * the shallow centre crown into a pair of pressed character lines between
 * them. The sin envelope extinguishes both ridges at the transverse joints.
 */
export function deck(car: Car, end: number, u: number, t: number, dy = 0): V {
  const { p, d } = car;
  const base = end > 0 ? d.frontBase : d.rearBase;
  const z = mix(base, end * d.nose, t);
  const half = d.flank(z, 1);
  const over = Math.max(
    0,
    (Math.abs(u) * d.flank(base, 1) - d.glassWidth) / (d.flank(base, 1) - d.glassWidth),
  );
  // The 32 mm roll outside the window joins the sill to the shoulder.
  const crown = mix(
    0.032 * (1 - over ** 2),
    (0.047 - 0.00021 * p.boxiness) * (1 - u ** 4),
    ease(t),
  );
  const line = 0.62 + 0.115 * t;
  const ridge =
    (0.009 + 0.00027 * p.aggression) *
    Math.exp(-(((Math.abs(u) - line) / 0.11) ** 2)) *
    Math.sin(Math.PI * t) *
    (1 - u ** 12);
  const turn = side(car, 1, z, 1)[2] - z;
  const fall = (d.end(end, u, 1)[2] - end * d.nose) / (d.end(end, 1, 1)[2] - end * d.nose);
  return [half * u, d.shoulder(z) + crown + ridge + dy, z + turn * fall];
}

/** @param car - Selected stripe design. @returns Positive half-width
 * intervals. Paired stripes are separated by a narrow strip of base paint.
 * These are partition boundaries in the original surface, so no competing
 * coplanar layers are introduced at a shallow viewing angle. */
export function stripe({ p }: Car): readonly number[] {
  const w = 0.07 + 0.0023 * p.stripeWidth;
  switch (p.livery) {
    case "track":
      return [0.06, w + 0.06];
    case "centre":
      return [0, w];
    case "stripes":
      return [0.026, w + 0.026];
    default:
      return [];
  }
}
/** @param car - Body styling. @param u - Signed transverse coordinate.
 * @returns True for the painted field, on either side of the centreline. */
export function painted(car: Car, u: number) {
  const [a, b] = stripe(car);
  return a !== undefined && b !== undefined && Math.abs(u) > a && Math.abs(u) < b;
}

/** A rectangular region of a continuous sheet. Cutouts are handled by the caller. */
type Patch = (u: number, v: number) => V;
/** @param m - Representation currently being emitted. @param paint - Coating.
 * @param n - Exterior hemisphere. @param at - Continuous map from drawing to metres.
 * @param u - Start column. @param r - End column. @param v - Start row.
 * @param t - End row. Render one smooth patch. A tiny forward step evaluates
 * each partial derivative at the true design surface. Unlike averaging the
 * faces of a tessellated arch, it gives the same highlight on a neighbouring
 * door or the other side of a colour boundary. Pen normalises at emission. */
export function patch(
  m: Pen,
  paint: Paint,
  n: V,
  at: Patch,
  u: number,
  r: number,
  v: number,
  t: number,
) {
  const a = at(u, v),
    b = at(r, v),
    c = at(r, t),
    d = at(u, t);
  m.face(paint, n, a, b, c, d, (p) => {
    const x = p === a || p === d ? u : r,
      y = p === a || p === b ? v : t;
    const s = at(x + 1e-5, y),
      w = at(x, y + 1e-5);
    const ax = s[0] - p[0],
      ay = s[1] - p[1],
      az = s[2] - p[2],
      bx = w[0] - p[0],
      by = w[1] - p[1],
      bz = w[2] - p[2];
    const i = ay * bz - az * by,
      j = az * bx - ax * bz,
      k = ax * by - ay * bx;
    const h = i * n[0] + j * n[1] + k * n[2] < 0 ? -1 : 1;
    return [h * i, h * j, h * k];
  });
}
