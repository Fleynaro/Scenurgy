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
import type { YWingControls } from "./parameters";
export type Piece = Plate<YWingControls, Role, Finish>;
export type Put = PutPlate<YWingControls, Role, Finish>;
export type Metal = Writer<YWingControls, Finish>;
export const sides = [-1, 1] as const;
/** A single drawing frame keeps equipment, colliders and mating faces in
 * lockstep. Nose is +Z, right is +X, floor is Y=0. Nose tips and outer ring
 * end at ±8. The deck origin stays useful in a parked or flying pose.
 * @param p - Admitted controls. @returns Unscaled sketch and final scale. */
export function frame(p: YWingControls) {
  const k = p.length / 16,
    h = p.stance,
    beam = p.crossWidth / 2;
  const at = (x: number, y: number, z: number): Vec3 => [x, h + y, z];
  const lip = at(0, 0.645, 1.89),
    floor = astromechAnchor(lip, 1);
  const seat = at(0, -0.003, 3.87 + p.slide),
    eye = at(0, 0.737, 3.84 + p.slide);
  // A rear hinge transforms the entire greenhouse, including the upper
  // instruments and their contact volumes. Negative pitch carries +Z to +Y.
  const hinge = at(0, 0.46, 3.07),
    pitch = -radians(p.canopy),
    c = Math.cos(pitch),
    s = Math.sin(pitch);
  const move = (v: Vec3): Vec3 => {
    const [x, y, z] = sub(v, hinge);
    return add(hinge, [x, c * y - s * z, s * y + c * z]);
  };
  const feet = [
    { id: "fore", top: at(0, -0.42, 4.83) },
    ...sides.map((side) => ({
      id: side < 0 ? "port" : "starboard",
      top: at((side * p.span) / 2, -p.radius * 0.87, -1.23),
    })),
  ];
  return { h, k, at, beam, lip, floor, seat, eye, pitch, move, hinge, feet };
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
 * @param size - Full XYZ extent. @param through - Coarsest level. @param pitch - Rotation in radians. */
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
) {
  put(
    id,
    role,
    parent,
    centre,
    coat,
    (m) => {
      m.box(centre, size, pitch);
    },
    through,
  );
}
/** @param a - First point. @param b - Second point. @param t - Fraction along the line. */
export const mix = (a: Vec3, b: Vec3, t: number) => add(a, mul(sub(b, a), t));
