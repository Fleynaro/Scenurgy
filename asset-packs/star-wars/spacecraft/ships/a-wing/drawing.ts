import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import {
  add,
  mid,
  mul,
  radians,
  sub,
  type Metal,
  type Piece,
  type Put as Emit,
  type Detail,
} from "../../shared/sheet-metal";
import type { Finish, Role } from "./identity";
import type { ArrowControls as P } from "./parameters";
export type Cut = Piece<P, Role, Finish>;
export type Put = Emit<P, Role, Finish>;
export type Yard = Metal<P, Finish>;
export const sides = [-1, 1] as const;
export const name = (side: number) => (side < 0 ? "port" : "starboard");
/** Metres. +Z forward; the aft outlet and the tip span [-3.45, 3.45].
 * Scale all points, including each pivot, exactly once at publication. */
export const scale = (p: P) => p.length / 6.9;
/** Independent curve budget: observer quality must not author a different part tree. */
export const sample = (q?: GalleryGeometryQuality) =>
  q === "ultra" ? 32 : q === "high" ? 24 : q === "eco" ? 12 : 16;
/** @param a - Rotation in radians; +Y turns toward +Z. */
export const pitch = ([x, y, z]: Vec3, a: number): Vec3 => [
  x,
  y * Math.cos(a) - z * Math.sin(a),
  y * Math.sin(a) + z * Math.cos(a),
];
/** Gear retracts around a lateral pin then the keel settles. These
 * non-overlapping phases keep each rotating pad above the ground. */
export const deploy = [0, 0.74] as const,
  settle = [0.74, 1] as const;
const step = (u: number, [a, b]: readonly [number, number]) =>
  Math.max(0, Math.min(1, (u - a) / (b - a)));
/** @param p - Complete recipe. @returns Metre axes shared by the gallery,
 * the SDK, timed strokes and flight seat. The 1.92 m inspection height
 * clears all four fins and the swept radius of each folding leg. */
export function frame(p: P) {
  const t = p.park / 100,
    lift = 1.92 - p.stance,
    h = 1.92 - lift * step(t, settle);
  const at = (x: number, y: number, z: number): Vec3 => [x, h + y, z];
  // Three different hinge locations avoid the empty cabin. In flight
  // the pads lie forward of the pin, nested inside the thick chine.
  const leg = (d: number) => {
    const bow = d === 0,
      id = bow ? "fore" : name(d) + ".aft";
    const top = at(0.87 * d, bow ? -0.049 : -0.104, bow ? 0.99 : -1.74);
    const base: Vec3 = [top[0], h - p.stance + 0.045, top[2] + (bow ? 0.245 : -0.205)];
    const offset = sub(base, top);
    // The fully tucked vector points +Z. The sign of offset.z matters:
    // the rear leg reaches a little behind its pin on the deck.
    const travel = -Math.atan2(-offset[1], offset[2]);
    const a = travel * (1 - step(t, deploy));
    const toe = add(top, pitch(offset, a));
    return { id, top, toe, a, travel };
  };
  // Side hinge along +Z: the red dorsal fairing remains fixed when
  // boarding. Rotate shading normals, but never translate them.
  const hinge = at(0.48, 0.434, -0.51),
    angle = -radians(p.canopy);
  const roll = ([x, y, z]: Vec3): Vec3 => [
    x * Math.cos(angle) - y * Math.sin(angle),
    x * Math.sin(angle) + y * Math.cos(angle),
    z,
  ];
  const open = (point: Vec3) => add(hinge, roll(sub(point, hinge)));
  const seat = at(0, -0.037, -0.054 + p.slide / 1000),
    eye = add(seat, [0, 0.702, -0.025]);
  const pod = (d: number, z: number) => at((d * p.spacing) / 2, 0, z);
  // The port and starboard stabilizers lean very slightly inboard at
  // their crowns. Both lower fins follow the *same* line, not a V.
  const vane = (d: number, e: number) => {
    const id = name(d) + (e < 0 ? ".lower" : ".upper"),
      cant = radians(p.cant);
    const ht = e > 0 ? (1.334 * p.span) / 100 : (1.126 * p.skirt) / 100;
    const point = (y: number, z: number, x = 0) =>
      at(
        d * (p.spacing / 2 - e * y * Math.sin(cant) + x * Math.cos(cant)),
        e * y * Math.cos(cant) + x * Math.sin(cant),
        z,
      );
    return { id, ht, point, cant };
  };
  return {
    at,
    h,
    pod,
    vane,
    legs: [leg(0), leg(-1), leg(1)],
    lift,
    open,
    roll,
    hinge,
    angle,
    seat,
    eye,
  };
}

export type Frame = ReturnType<typeof frame>;
/** @param c - Box centre. @param size - Complete lengths. @param a - Pitch about +X.
 * Thin stampings retain separate identities even in one metal draw. */
export function box(
  put: Put,
  id: string,
  role: Role,
  parent: string,
  coat: Finish,
  c: Vec3,
  size: Vec3,
  through: Detail = 2,
  a = 0,
) {
  put(
    id,
    role,
    parent,
    c,
    coat,
    (m) => {
      m.box(c, size, a);
    },
    through,
  );
}
/** @param a - First centre. @param b - Last centre. @param r - Start radius.
 * @param end - Optional second radius for a tapered member. */
export function rod(
  put: Put,
  id: string,
  role: Role,
  parent: string,
  coat: Finish,
  a: Vec3,
  b: Vec3,
  r: number,
  through: Detail = 2,
  end = r,
) {
  put(
    id,
    role,
    parent,
    mid(a, b),
    coat,
    (m) => {
      m.tube(a, b, r, end, m.n(10, 7, 5));
    },
    through,
  );
}
/** Close two homologous, convex station loops. Their mean gives an interior
 * point for each cap fan and exterior hints for the belt. Both mirrored
 * halves use the same winding-independent writer. No zero-area return. */
export function loft(m: Yard, a: readonly Vec3[], b: readonly Vec3[]) {
  if (a.length < 3 || a.length !== b.length)
    throw RangeError("Arrow loft needs matching station loops");
  const centre = (ring: readonly Vec3[]) => mul(ring.reduce(add), 1 / ring.length);
  const u = centre(a),
    v = centre(b),
    inside = mid(u, v);
  for (let i = 0; i < a.length; i++) {
    const j = (i + 1) % a.length,
      x = a[i],
      y = a[j],
      q = b[i],
      r = b[j];
    if (!x || !y || !q || !r) throw RangeError("Missing Arrow loft station point");
    m.sheet(sub(u, v), u, x, y);
    m.sheet(sub(v, u), v, r, q);
    m.sheet(sub(mid(mid(x, y), mid(q, r)), inside), x, y, r, q);
  }
}
