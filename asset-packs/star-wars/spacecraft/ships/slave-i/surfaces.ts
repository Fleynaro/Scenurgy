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
import type { FiresprayControls as Controls } from "./parameters";
import type { Role, Finish } from "./identity";
export type Metal = Sheet<Controls, Finish>;
export type Piece = Plate<Controls, Role, Finish>;
export const sides = [-1, 1] as const;
/** @param a - Start. @param b - Finish. @param t - Normalized station. @returns Linear blend. */
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** @param s - Signed side. @returns Stable instance prefix. */
export const hand = (s: number) => (s < 0 ? "port" : "starboard");
/** The apron is recessed into the red skirt, below the olive prow. z
 * increases towards the ramp. The flight transform sends that end DOWN. */
export const sill = 4.35,
  floor = 1.42,
  lintel = 4.02,
  deck = 4.16,
  well = -3.48,
  bore = 1.0;
/** @param p - Controls. @returns Rigid frame. No artist-maintained copy
 * of the ship in the other attitude, so glass and attachments cannot drift. */
export function frame(p: Controls) {
  const nose = sill + p.stem;
  const vector = ([x, y, z]: Vec3): Vec3 => (p.gear ? [x, y, z] : [x, -z, y]);
  const point = (v: Vec3): Vec3 => (p.gear ? v : add(vector(v), [0, nose, -4]));
  // An inclined deck terminating exactly at the sill: its upper edge, not its
  // centre, must be level with the finished floor and touch the landing pad.
  const angle = Math.atan2(floor, p.run),
    length = Math.hypot(floor, p.run);
  const ramp = (x: number, t: number, lift = 0): Vec3 => [
    x,
    floor * (1 - t) + lift * Math.cos(angle),
    sill + t * p.run + lift * Math.sin(angle),
  ];
  // In landing configuration the shell lies on its exhausts, but the chair,
  // console, pilot eye and their collision solids retain their world attitude.
  const offset: Vec3 = [0, 5.25, -1.29];
  const cabin = ([x, y, z]: Vec3): Vec3 => add(offset, p.gear ? [x, y, z] : [x, z, -y]);
  const swivel = p.gear ? 0 : -Math.PI / 2;
  const seat = cabin([0, 0.1, p.seatSlide]),
    eye = add(seat, sub(cabin([0, 0.92, 0.025]), offset));
  return { nose, vector, point, angle, length, ramp, cabin, swivel, seat, eye };
}
export type Frame = ReturnType<typeof frame>;
/** Definition-only contact box; offsets are resolved against actual semantic
 * owners when sealing the construction. A rotated surface never uses its AABB. */
export interface Contact {
  readonly part: string;
  readonly centre: Vec3;
  readonly size: Vec3;
  readonly pitch: number;
  readonly name: string;
}
/** Single source of truth for the occurrence tree, lazy fabrication and
 * contact proxies. Nothing in here retains a Scene or a renderer object. */
export class Drawing {
  readonly pieces: Piece[] = [];
  readonly contacts: Contact[] = [];
  readonly f: Frame;
  /** @param p - Admitted controls. */
  constructor(readonly p: Controls) {
    this.f = frame(p);
  }
  /** @param name - Stable instance. @param role - Classification. @param parent - Attachment owner.
   * @param centre - Parked-frame pivot. @param coat - Appearance. @param draw - Deferred facets.
   * @param through - Last visible level. */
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
  /** @param part - Owner. @param centre - Parked origin. @param size - Full edges, m.
   * @param pitch - Rotation around X. @param name - Stable local shape label. */
  solid(part: string, centre: Vec3, size: Vec3, pitch = 0, name = "solid") {
    this.contacts.push({ part, centre, size, pitch, name });
  }
  /** @param id - Stable name. @param role - Classification. @param parent - Owner.
   * @param c - Centre. @param size - Full extents. @param paint - Finish.
   * @param through - Last appearance. @param pitch - Radians about X.
   * @param contact - Install the matching collision box, including at lower LOD. */
  box(
    id: string,
    role: Role,
    parent: string,
    c: Vec3,
    size: Vec3,
    paint: Finish,
    through: Detail = 2,
    pitch = 0,
    contact = false,
  ) {
    this.put(
      id,
      role,
      parent,
      c,
      paint,
      (s) => {
        s.box(c, size, pitch);
      },
      through,
    );
    if (contact) this.solid(id, c, size, pitch);
  }
  /** @param id - Stable name. @param role - Classification. @param parent - Owner.
   * @param a - First endpoint. @param b - Last endpoint. @param radius - Base radius.
   * @param paint - Finish. @param through - Last appearance. @param end - Other radius. */
  rod(
    id: string,
    role: Role,
    parent: string,
    a: Vec3,
    b: Vec3,
    radius: number,
    paint: Finish,
    through: Detail = 1,
    end = radius,
  ) {
    this.put(
      id,
      role,
      parent,
      mid(a, b),
      paint,
      (s) => {
        s.tube(a, b, radius, end, s.n(12, 8, 6));
      },
      through,
    );
  }
}
/** @param p - Pose settings. @param level - Requested representation.
 * @param drawing - Shared construction graph. @param signal - Worker cancellation.
 * @returns Batches transformed once after both writer passes. The exact
 * quarter-turn is a proper rotation, requiring no rewinding or renormalization. */
export function fabricate(p: Controls, level: number, drawing: Drawing, signal?: AbortSignal) {
  const batches = new Sheet<Controls, Finish>("body", p, level, 1).build((s) => {
    for (const piece of drawing.pieces) {
      signal?.throwIfAborted();
      s.emit(piece);
    }
  });
  if (!p.gear)
    for (const { positions, normals } of batches)
      for (let i = 0; i < positions.length; i += 3) {
        const y = positions[i + 1] ?? NaN,
          ny = normals[i + 1] ?? NaN;
        positions[i + 1] = drawing.f.nose - (positions[i + 2] ?? NaN);
        positions[i + 2] = y - 4;
        normals[i + 1] = -(normals[i + 2] ?? NaN);
        normals[i + 2] = ny;
      }
  return batches;
}
/** @param s - Current finish. @param centre - Annular opening centre. @param radius - Inner radius.
 * @param half - Rectangular frame half span. @param thickness - Deck plate thickness.
 * Close a real through-opening without placing a solid plate across the walkable route.
 * Rays meet the square at distance half/max(|cos|,|sin|); multiples of eight
 * hit all four corners, avoiding little diagonal leaks at coarse detail. */
export function opening(s: Metal, centre: Vec3, radius: number, half: number, thickness: number) {
  const n = s.n(40, 24, 16);
  const at = (i: number, outer: boolean, h: number) => {
    const a = (i * Math.PI * 2) / n,
      c = Math.cos(a),
      v = Math.sin(a),
      r = outer ? half / Math.max(Math.abs(c), Math.abs(v)) : radius;
    return add(centre, [r * c, h, r * v]);
  };
  for (let i = 0; i < n; i++) {
    for (const side of sides) {
      const h = (side * thickness) / 2;
      s.sheet(
        mul(up, side),
        at(i, false, h),
        at(i, true, h),
        at(i + 1, true, h),
        at(i + 1, false, h),
      );
    }
    s.sheet(
      sub(centre, at(i, false, 0)),
      at(i, false, thickness / 2),
      at(i + 1, false, thickness / 2),
      at(i + 1, false, -thickness / 2),
      at(i, false, -thickness / 2),
    );
  }
}
export { mid, add, sub, mul, across, up, front };

/** @param list - Immutable station table. @param index - Zero-based station.
 * @returns Checked tuple. A failed station is a defect in the drawing, not
 * permission to silently substitute the first row of a different loft. */
export function station<T>(list: readonly T[], index: number): T {
  const sample = list[index];
  if (sample === undefined) throw RangeError("Missing airframe station " + String(index));
  return sample;
}
