import type { Vec3 } from "@scenurgy/contracts";
import {
  type Metal,
  type Piece,
  type Put as AddPiece,
  add,
  mul,
  up,
  sub,
  radians,
} from "../../shared/sheet-metal";
import type { LucrehulkControls as P } from "./parameters";
import type { Role, Finish } from "./identity";

export type Stock = Metal<P, Finish>;
export type Owner = Piece<P, Role, Finish>;
export type Put = AddPiece<P, Role, Finish>;
export const sides = [-1, 1] as const;
/** @param a - Azimuth in radians, clockwise from the bow (+Z) towards +X.
 * @returns Unit horizontal radius. The corresponding tangent is its derivative. */
export const radial = (a: number): Vec3 => [Math.sin(a), 0, Math.cos(a)];
export const tangent = (a: number): Vec3 => [Math.cos(a), 0, -Math.sin(a)];
/** @param a - Bearing. @param r - Radius. @param y - Deck height.
 * @param x - Local tangent offset. @returns Position in the carrier drawing. */
export function at(a: number, r: number, y: number, x = 0): Vec3 {
  const c = Math.cos(a),
    s = Math.sin(a);
  return [s * r + c * x, y, c * r - s * x];
}
/** @param from - First value. @param to - Last value. @param t - Normalized station. @returns Interpolated ordinate. */
export const mix = (from: number, to: number, t: number) => from + (to - from) * t;
/** @param a - Start vertex. @param b - End vertex. @param t - Chord fraction. @returns Position on the actual face, not a circumscribed arc. */
export const lerp = (a: Vec3, b: Vec3, t: number) => add(a, mul(sub(b, a), t));
/** @param seed - Plate arrangement. @param slot - Persistent site. @returns Reproducible
 * fraction independent of call order. Adjacent keys avalanche through two odd multipliers. */
export function grain(seed: number, slot: number) {
  let x = Math.imul(slot + 1, 0x9e3779b1) ^ seed;
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
  return ((x ^ (x >>> 16)) >>> 0) / 0x100000000;
}
/** @param s - Fabricator. @param c - Centre. @param size - Full tangent, vertical and radial spans.
 * @param a - Horizontal bearing. The sign of the visible side is not implied by
 * the vertex order: the common fabricator orients each of the six faces. */
export function block(s: Stock, c: Vec3, size: Vec3, a = 0) {
  const x = mul(tangent(a), size[0] / 2),
    y = mul(up, size[1] / 2),
    z = mul(radial(a), size[2] / 2);
  for (const [dir, u, v] of [
    [x, y, z],
    [y, z, x],
    [z, x, y],
  ] as const)
    for (const sign of sides) {
      const out = mul(dir, sign),
        p = add(c, out);
      s.sheet(out, sub(sub(p, u), v), add(sub(p, v), u), add(add(p, u), v), add(sub(p, u), v));
    }
}
/** @param p - Resolved design. @returns Coupled planes shared by hangars, anchors,
 * collision and the shell. Full diameter is 1000 drawing units. Both bays are
 * centred a little outboard of midspan; the spare stock to either side is
 * reserved for the posts and for closing the tapered faces of the horns. */
export function frame(p: P) {
  const a = radians(p.gap / 2),
    span = 500 - p.inner,
    h = p.height,
    middle = p.inner + span * 0.48,
    w = (span * p.bayWidth) / 200,
    y = p.bayHeight / 2;
  // Collapse the collar into the ring first. The descent corridor is a cylinder
  // wholly inside the annulus, never a sideways squeeze between the two claws.
  const release = p.ring ? p.release : 0;
  const drop = release <= 0.25 ? 0 : -420 * ((release - 0.25) / 0.75);
  // An oversized lip on the smallest sphere needs more standoff. Its
  // lower corners otherwise brush the two aft fairings at 12 stations and
  // 43 degrees of swing. The half-slope envelope lies outside both leaves
  // at the collar radius, while retaining the nominal 6% neck on fleet ships.
  const collarRadius = p.sockets * 0.235 + 3,
    neck = Math.max(p.radius * 1.06, p.radius * 0.95 + collarRadius * 0.5),
    arm = mix(neck, p.inner - 30, Math.min(1, release * 4));
  return { a, span, h, middle, w, y, drop, neck, arm, ang: p.depth / middle };
}
export type Frame = ReturnType<typeof frame>;

/** @param put - Part sink. @param owner - Parent to bolt to. @param id - Unique
 * receiver. @param c - Dish centre. @param a - Aim bearing. @param r - Radius.
 * The concave face is a shallow frustum with a separate feed pin and yoke.
 * At distance the small reflectors are sacrificed before major form. */
export function receiver(put: Put, owner: string, id: string, c: Vec3, a: number, r: number) {
  const n = add(mul(radial(a), 0.96), mul(up, 0.28));
  const axial = (d: number) => add(c, mul(n, r * d));
  put(
    id,
    "dish",
    owner,
    c,
    "plate",
    (s) => {
      s.tube(axial(-0.17), axial(0.06), r * 0.45, r, s.n(15, 9, 5), false);
      // A second surface points inward. The rear cap and scalloped rim would
      // otherwise show as a hole when viewed down the reflector axis.
      const axis = add(mul(up, 0.96), mul(radial(a), -0.28));
      const face = (u: number) =>
        add(axial(0.06), mul(add(mul(tangent(a), Math.cos(u)), mul(axis, Math.sin(u))), r));
      const count = s.n(15, 9, 5);
      for (let j = 0; j < count; j++)
        s.sheet(
          n,
          axial(-0.14),
          face((j * Math.PI * 2) / count),
          face(((j + 1) * Math.PI * 2) / count),
        );
      s.ring(axial(-0.17), axis, tangent(a), r * 0.45, 0, count);
    },
    1,
  );
  put(
    id + ".feed",
    "aerial",
    id,
    c,
    "nickel",
    (s) => {
      s.tube(axial(-0.15), axial(0.58), r * 0.08, r * 0.045, 6);
    },
    0,
  );
  put(
    id + ".fork",
    "yoke",
    owner,
    c,
    "rim",
    (s) => {
      const heel = add(axial(-0.23), mul(up, -r * 1.55));
      block(s, heel, [r * 1.2, r * 0.45, r * 1.1], a);
      s.tube(heel, axial(-0.13), r * 0.2, r * 0.13, 6);
    },
    1,
  );
}
