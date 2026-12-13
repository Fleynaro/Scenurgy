import type { Vec3 } from "@scenurgy/contracts";
import {
  type Metal,
  mul,
  up,
  front,
  across,
  type Piece,
  type Put as PutPiece,
} from "../../shared/sheet-metal";
import type { Finish, Role } from "./identity";
import type { AcclamatorControls as P } from "./parameters";

/** Plan axes in reference metres: +Z bow, +Y up and +X starboard. */
export const sides = [-1, 1] as const;
export const stern = -214,
  bow = 376;
export type Stock = Metal<P, Finish>;
export type Owner = Piece<P, Role, Finish>;
export type Put = PutPiece<P, Role, Finish>;
/** @param p - Scale assignment. @returns Drawing-to-metre conversion;
 * non-uniform beam goes through the shared inverse transpose for normals. */
export function dimensions(p: P) {
  const k = p.length / 752,
    x = (k * p.beam) / 460;
  return { k, x, metric: ([u, v, w]: Vec3): Vec3 => [u * x, v * k, w * k] };
}
/** @param a - Initial scalar. @param b - Final scalar. @param t - Fraction. @returns Linear interpolation. */
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** @param p - Full design. @returns The same broken leading edge in
 * every panel, trench, cold collision sample and LOD. There are only two
 * exact planes per half-wing: use the same shoulder break for every chart. */
export function wingFrame(p: P) {
  const shoulder = (230 * p.shoulderSpan) / 100,
    rim = p.beltHeight / 2;
  const half = (z: number) =>
    z <= p.shoulder
      ? mix(230, shoulder, (z - stern) / (p.shoulder - stern))
      : mix(shoulder, p.bow, (z - p.shoulder) / (bow - p.shoulder));
  // The cap adds 3 m to the belt. The bottom wing is flatter than the
  // crown because the separate keel provides the deep centreline wedge.
  const skin = (x: number, z: number, face: number) =>
    face * (rim + 3 + (half(z) - Math.abs(x)) * (face > 0 ? (0.104 * p.camber) / 100 : 0.062));
  return { half, skin, rim };
}
export type Frame = ReturnType<typeof wingFrame>;

/** A symmetric bevelled section: z station, lower half-width, roof half-width,
 * lower and upper Y. Both cap widths remain strictly positive at every tip. */
export type Station = readonly [z: number, base: number, cap: number, floor: number, roof: number];
/** @param s - Current stock. @param lines - Aft-to-forward section list.
 * Closes all six directions; the common writer corrects winding for the
 * reflected side. Used for the tapering stern, island, neck and keel. */
export function loft(s: Stock, lines: readonly Station[]) {
  let last: Station | undefined;
  for (const row of lines) {
    const [z, x, w, b, t] = row;
    if (!last || row === lines.at(-1))
      s.sheet(mul(front, last ? 1 : -1), [-x, b, z], [x, b, z], [w, t, z], [-w, t, z]);
    if (last) {
      const [q, a, c, d, h] = last;
      s.sheet(up, [-c, h, q], [c, h, q], [w, t, z], [-w, t, z]);
      s.sheet(mul(up, -1), [-a, d, q], [a, d, q], [x, b, z], [-x, b, z]);
      for (const sign of sides)
        s.sheet(
          mul(across, sign),
          [a * sign, d, q],
          [c * sign, h, q],
          [w * sign, t, z],
          [x * sign, b, z],
        );
    }
    last = row;
  }
}
/** A plane chart in drawing coordinates. @param u - First coordinate.
 * @param v - Second coordinate. @param h - Offset normal to the nominal sheet
 * (can be oblique on sloped decks). @returns Mapped point. */
export type Chart = (u: number, v: number, h: number) => Vec3;
/** @param s - Pickable stock. @param at - Slope-aware chart. @param out - Outward vector.
 * @param u - First interval. @param v - Second interval. @param h - Upper skin offset.
 * @param bottom - Optional start of returns. Missing for paint with no physical thickness.
 * No bottom on a fitted plate; its parent already closes that side. */
export function tile(
  s: Stock,
  at: Chart,
  out: Vec3,
  u: readonly [number, number],
  v: readonly [number, number],
  h: number,
  bottom?: number,
) {
  const [a, b] = u,
    [c, d] = v,
    A = at(a, c, h),
    B = at(b, c, h),
    C = at(b, d, h),
    D = at(a, d, h);
  s.sheet(out, A, B, C, D);
  if (bottom === undefined) return;
  const footA = at(a, c, bottom),
    footB = at(b, c, bottom),
    footC = at(b, d, bottom),
    footD = at(a, d, bottom);
  // Adjacent edge midpoints give an outward hint even for sheared charts.
  const diff = (x: Vec3, y: Vec3): Vec3 => [x[0] - y[0], x[1] - y[1], x[2] - y[2]];
  s.sheet(diff(A, D), A, B, footB, footA);
  s.sheet(diff(B, A), B, C, footC, footB);
  s.sheet(diff(C, B), C, D, footD, footC);
  s.sheet(diff(D, C), D, A, footA, footD);
}
/** @param seed - Artist repair seed. @param i - Stable panel site.
 * @returns Fraction in [0,1), independent of detail or iteration order. */
export function grain(seed: number, i: number) {
  let x = Math.imul(i + 1, 0x9e3779b1) ^ seed;
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
  return ((x ^ (x >>> 16)) >>> 0) / 0x100000000;
}
