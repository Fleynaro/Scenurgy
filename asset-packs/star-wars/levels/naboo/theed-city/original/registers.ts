import { Jig, Mason, type Quad } from "../kit";
import type { Finish, Role } from "../identity";

/** A band is a ruled architectural span between two transverse surveys.
 * Both widths and both offsets are independently editable. u = along a
 * façade; v = across a pavement or up a wall. A span is not a triangle
 * list. Curved or stepped outlines are assembled out of shorter spans. */
export interface Span {
  readonly start: number;
  readonly stop: number;
  readonly leftStart: number;
  readonly rightStart: number;
  readonly leftEnd: number;
  readonly rightEnd: number;
}
export interface Course {
  readonly id: string;
  readonly stock: Finish;
  readonly purpose: Role;
  readonly thickness: number;
  readonly contact: boolean;
}
function check(b: Span, stock: Course) {
  if (
    !(
      b.stop > b.start &&
      b.rightStart > b.leftStart &&
      b.rightEnd > b.leftEnd &&
      stock.thickness > 0
    )
  )
    throw RangeError("Inverted architectural course: " + stock.id);
}
/** Build the dressed face in the XY plane. Positive Z is toward the
 * viewer; metric offsets are measured along the wall, never world X. */
export function facade(k: Mason, f: Jig, b: Span, s: Course) {
  check(b, s);
  const end = (z: number): Quad => [
    f.p(b.leftStart, b.start, z),
    f.p(b.rightStart, b.start, z),
    f.p(b.rightEnd, b.stop, z),
    f.p(b.leftEnd, b.stop, z),
  ];
  k.prism(s.id, s.purpose, s.stock, end(-s.thickness), end(0), s.contact);
}
/** A top, pitched or flat, on analytic gradients. The soffit follows
 * the same slope as the tread so that inclined decks have exact
 * vertical depth. Reverse the cap direction on an interior ceiling. */
export function platform(
  k: Mason,
  f: Jig,
  b: Span,
  s: Course,
  slopeX = 0,
  slopeZ = 0,
  ceiling = false,
) {
  check(b, s);
  const v = (x: number, z: number, y: number) => f.p(x, y + x * slopeX + z * slopeZ, z);
  const end = (y: number): Quad => [
    v(b.leftStart, b.start, y),
    v(b.leftEnd, b.stop, y),
    v(b.rightEnd, b.stop, y),
    v(b.rightStart, b.start, y),
  ];
  const y = ceiling ? s.thickness : 0;
  k.prism(s.id, s.purpose, s.stock, end(y - s.thickness), end(y), s.contact);
}
