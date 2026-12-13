import type { Vec3 } from "@scenurgy/contracts";
import {
  Metal as Sheet,
  type Piece as Plate,
  type Detail,
  mid,
  add,
  sub,
  mul,
  across,
  up,
  front,
} from "../../shared/sheet-metal";
import type { LambdaControls as Controls } from "./parameters";
import type { Role, Finish } from "./identity";
export type Metal = Sheet<Controls, Finish>;
export type Piece = Plate<Controls, Role, Finish>;
export const sides = [-1, 1] as const;
/** @param a - First station. @param b - Last station. @param t - Fraction. @returns Signed station. */
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** @param s - Physical side. @returns Instance prefix. */
export const hand = (s: number) => (s < 0 ? "port" : "starboard");
export { mid, add, sub, mul, across, up, front };
/** Flight deck datum shared by forebody, passage and salon. +Z points
 * toward the prow. 4.65 m from the landing to the first overhead panel
 * leaves standing clearance beneath the underhung cockpit. */
export const floor = 2.6,
  sill = 0.25,
  throat = 4.9,
  ceiling = 5.1;
/** @param p - Admitted controls. @returns Kinematic frames in metres, never camera space. */
export function frame(p: Controls) {
  const t = p.ramp / 100;
  // Interpolate the telescopic toe rather than pushing a fixed-length
  // plank through the prow. The rear sill is invariant in every pose.
  const drop = floor * t,
    run = lerp(throat - sill, p.run, t),
    length = Math.hypot(run, drop),
    angle = Math.atan2(drop, run);
  const ramp = (x: number, i: number, lift = 0): Vec3 => [
    x,
    floor - drop * i + lift * Math.cos(angle),
    sill + run * i + lift * Math.sin(angle),
  ];
  const seat = (side: number): Vec3 => [side * 0.84, floor + 0.48, 8.14 + p.seatSlide];
  const pivot = (side: number): Vec3 => [side * 5.58, 3.68, -3.58];
  const eye = add(seat(-1), [0, 0.87, 0.04]);
  return { ramp, angle, run, length, drop, seat, pivot, eye };
}
interface Contact {
  part: string;
  name: string;
  centre: Vec3;
  size: Vec3;
  pitch: number;
  roll: number;
}
/** Keep one contact/geometry drawing. Facets are deferred until a single level is requested. */
export class Drawing {
  readonly pieces: Piece[] = [];
  readonly contacts: Contact[] = [];
  readonly f: ReturnType<typeof frame>;
  /** @param p - Fully resolved director recipe. */
  constructor(readonly p: Controls) {
    this.f = frame(p);
  }
  /** @param name - Stable ID. @param role - Optical class. @param parent - Semantic owner.
   * @param centre - Origin. @param coat - Paint stock. @param draw - Surface rule.
   * @param through - Last visible LOD. */
  put(
    name: string,
    role: Role,
    parent: string | undefined,
    centre: Vec3,
    coat: Finish,
    draw: Piece["draw"],
    through: Detail = 2,
  ) {
    this.pieces.push({ name, role, parent, centre, coat, draw, through });
  }
  /** @param part - Owner. @param centre - Contact centre. @param size - Full extent.
   * @param pitch - Stairs or visor. @param roll - Rotating foils. @param name - Independent slot. */
  solid(part: string, centre: Vec3, size: Vec3, pitch = 0, roll = 0, name = "solid") {
    this.contacts.push({ part, centre, size, pitch, roll, name });
  }
  /** @param name - Stable ID. @param role - Class. @param parent - Owner. @param centre - Origin.
   * @param size - Full extent. @param coat - Finish. @param through - Last level.
   * @param pitch - Recline. @param contact - Include shape for traversal. */
  box(
    name: string,
    role: Role,
    parent: string | undefined,
    centre: Vec3,
    size: Vec3,
    coat: Finish,
    through: Detail = 2,
    pitch = 0,
    contact = false,
  ) {
    this.put(
      name,
      role,
      parent,
      centre,
      coat,
      (s) => {
        s.box(centre, size, pitch);
      },
      through,
    );
    if (contact) this.solid(name, centre, size, pitch);
  }
  /** @param name - Stable ID. @param role - Class. @param parent - Owner. @param a - Root.
   * @param b - End. @param r - Root radius. @param coat - Finish. @param through - Last level.
   * @param tip - Free radius. Use fewer samples on thin items. */
  rod(
    name: string,
    role: Role,
    parent: string,
    a: Vec3,
    b: Vec3,
    r: number,
    coat: Finish,
    through: Detail = 2,
    tip = r,
  ) {
    this.put(
      name,
      role,
      parent,
      mid(a, b),
      coat,
      (s) => {
        s.tube(a, b, r, tip, r > 0.5 ? s.n(26, 14, 8) : s.n(10, 7, 5));
      },
      through,
    );
  }
}
/** @param p - Recipe. @param lod - Resolution. @param d - Drawing. @param signal - Job fence. @returns Material batches with semantic ranges. */
export function fabricate(p: Controls, lod: number, d: Drawing, signal: AbortSignal) {
  return new Sheet<Controls, Finish>("body", p, lod, 1).build((s) => {
    for (const piece of d.pieces) {
      signal.throwIfAborted();
      s.emit(piece);
    }
  });
}
