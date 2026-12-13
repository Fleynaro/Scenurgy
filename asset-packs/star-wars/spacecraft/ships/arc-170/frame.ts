import type { Vec3 } from "@scenurgy/contracts";
import {
  add,
  mid,
  mul,
  radians,
  sub,
  type Piece as Plate,
  type Put as PutPlate,
  type Detail,
} from "../../shared/sheet-metal";
import { astromechAnchor } from "../../shared/astromech-well";
import type { Role, Finish } from "./identity";
import type { Arc170Controls } from "./parameters";
export type Piece = Plate<Arc170Controls, Role, Finish>;
export type Put = PutPlate<Arc170Controls, Role, Finish>;
export const sides = [-1, 1] as const;
/** One longitudinal roll hinge carries the glass, struts and physical cap.
 * Unlike a rear pivot this never sweeps into the next compartment or socket.
 * @param p - Admitted drawing units. @returns Shared frames, metres before final scaling. */
export function frame(p: Arc170Controls) {
  const k = p.length / 14.5,
    beam = p.beam,
    engine = p.spread / 2,
    tip = p.span / 2,
    root = engine + p.radius * 0.69,
    reach = ((tip - root) * p.foilLength) / 100,
    roll = radians(p.foilAngle),
    lift = 0.76 * p.radius + reach * Math.sin(roll),
    // Deck legs track downward deployment even on large, steeply folded edits.
    h = Math.max(p.stance, lift + 0.34);
  const at = (x: number, y: number, z: number): Vec3 => [x, h + y, z];
  const lip = at(0, 1.28, -2.63),
    floor = astromechAnchor(lip, 1);
  const station = (
    id: string,
    z: number,
    y: number,
    half: number,
    angle: number,
    slide: number,
  ) => {
    const pivot = at(-0.75, y, z),
      a = radians(angle),
      c = Math.cos(a),
      s = Math.sin(a);
    const turn = ([x, y, z]: Vec3): Vec3 => [x * c - y * s, x * s + y * c, z];
    const move = (v: Vec3) => add(pivot, turn(sub(v, pivot)));
    const seat = at(0, y - 0.36, z - 0.29 + slide),
      eye = add(seat, [0, 0.74, -0.032]);
    return { id, z, y, half, a, turn, move, pivot, seat, eye };
  };
  const stations = [
    station("pilot", 1.87, 0.46, 1.29, p.canopy, p.slide),
    station("navigator", -0.8, 0.84, 1.22, p.aftCanopy, p.aftSlide),
  ] as const;
  const feet = [
    { id: "fore", top: at(0, -0.49, 3.14) },
    ...sides.map((d) => ({ id: d < 0 ? "port" : "starboard", top: at(d * engine, -0.39, -2.8) })),
  ];
  return { h, k, at, beam, engine, tip, root, reach, roll, lift, lip, floor, stations, feet };
}
export type Station = ReturnType<typeof frame>["stations"][number];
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
