import type { Vec3 } from "@scenurgy/contracts";
import {
  add,
  mid,
  mul,
  radians,
  sub,
  type Metal as Writer,
  type Piece as Plate,
  type Put as PutPlate,
  type Detail,
} from "../../shared/sheet-metal";
import { astromechAnchor } from "../../shared/astromech-well";
import type { Role, Finish } from "./identity";
import type { Delta7Controls } from "./parameters";
export type Piece = Plate<Delta7Controls, Role, Finish>;
export type Put = PutPlate<Delta7Controls, Role, Finish>;
export type Metal = Writer<Delta7Controls, Finish>;
export const sides = [-1, 1] as const;
/** A single drawing frame keeps equipment, colliders and mating faces in
 * lockstep. +Z is forward, -X is port. The side deck starts 610 mm from
 * the centreline so the narrow wing can take a complete separately serviced
 * robot without clipping the cockpit. All offsets below are drawing metres.
 * @param p - Checked controls. @returns Static drawing and articulation frames. */
export function frame(p: Delta7Controls) {
  const k = p.length / 8,
    h = p.stance,
    beam = p.span / 2;
  const at = (x: number, y: number, z: number): Vec3 => [x, h + y, z];
  // The axial refit sits higher on the spine and 33 cm forward; the
  // reference red/ivory machine instead uses the low -X wing skin.
  const lip = p.central ? at(0, 0.278, p.socketZ + 0.33) : at(-1.105, -0.064, p.socketZ);
  const floor = astromechAnchor(lip, 1);
  const seat = at(0, 0.01, -2.625 + p.slide),
    eye = at(0, 0.712, -2.65 + p.slide);
  // Clockwise about the starboard sill (+Z axis). A conventional rear
  // hinge would drive the bubble through the fixed triangular tail.
  const hinge = at(0.47, 0.402, -2.27),
    roll = -radians(p.canopy),
    c = Math.cos(roll),
    s = Math.sin(roll);
  const rotate = ([x, y, z]: Vec3): Vec3 => [c * x - s * y, s * x + c * y, z];
  const move = (v: Vec3) => add(hinge, rotate(sub(v, hinge)));
  const feet = [
    { id: "fore", top: at(0, -0.17, 1.26), base: [0, 0.05, 1.92] as Vec3 },
    ...sides.map((side) => ({
      id: side < 0 ? "port" : "starboard",
      top: at(side * 1.47, -0.14, -2.136),
      base: [side * 1.62, 0.05, -2.76] as Vec3,
    })),
  ];
  return { k, h, at, beam, lip, floor, seat, eye, hinge, roll, rotate, move, feet };
}
export type Frame = ReturnType<typeof frame>;
/** @param put - Delayed cut list. @param id - Stable part. @param role - Semantic class.
 * @param parent - Actual owner. @param coat - Intrinsic finish. @param a - First endpoint.
 * @param b - Last endpoint. @param r - Radius. @param through - Coarsest representation.
 * @param q - Optional end radius. The same insertion supplies geometry and part origin. */
export function pipe(
  put: Put,
  id: string,
  role: Role,
  parent: string,
  coat: Finish,
  a: Vec3,
  b: Vec3,
  r: number,
  through: Detail = 2,
  q = r,
) {
  put(
    id,
    role,
    parent,
    mid(a, b),
    coat,
    (m) => {
      m.tube(a, b, r, q, m.n(10, 7, 5));
    },
    through,
  );
}
/** @param put - Cut list. @param id - Part key. @param role - Semantic class.
 * @param parent - Owner. @param coat - Stock. @param centre - Drawing origin.
 * @param size - Full XYZ extent. @param through - Coarsest level. @param pitch - Rotation in radians.
 * @param finish - Additional presswork belonging to this same picked part and material. */
export function block(
  put: Put,
  id: string,
  role: Role,
  parent: string,
  coat: Finish,
  centre: Vec3,
  size: Vec3,
  through: Detail = 2,
  pitch = 0,
  finish?: (m: Metal) => void,
) {
  put(
    id,
    role,
    parent,
    centre,
    coat,
    (m) => {
      m.box(centre, size, pitch);
      finish?.(m);
    },
    through,
  );
}
/** @param a - First point. @param b - Second point. @param t - Fraction along the line. */
export const mix = (a: Vec3, b: Vec3, t: number) => add(a, mul(sub(b, a), t));
