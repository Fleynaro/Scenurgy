import type { Draft, V } from "../houses/draft";
import type { Block } from "./gym";

/** @param d - Native interior schedule, never part of a skyline page.
 * @param hall - Local double-height room. @param parent - Inspection owner.
 *
 * This is practice equipment, not a claim of a regulation-sized pitch on
 * a constrained plot. Run the two ends along the wide axis, behind the
 * entrance. Keep a perimeter lane free even on the shortest inspector size.
 */
export function court(d: Draft, hall: Block, parent: string) {
  const x = Math.min(13.6, hall.width / 2 - 1.55),
    z = Math.min(7.1, hall.depth / 2 - 1.25);
  const line = (a: V, b: V) => {
    d.beam(parent + ".paint", "CourtMarking", "trim", a, b, 0.006, 0.069, { parent });
  };
  const p = (u: number, v: number): V => [u, 0.009, v + hall.z];
  line(p(0, -z), p(0, z));
  // A level sightline must see a continuous arc, not a series of boxes
  // skewed in Z. Use the same centre station for the floor and both rings.
  for (let i = 0; i < 24; i++) {
    const circle = (j: number) =>
      p(1.57 * Math.cos((j * Math.PI) / 12), 1.57 * Math.sin((j * Math.PI) / 12));
    line(circle(i), circle(i + 1));
  }
  for (const side of [-1, 1]) {
    const end = x * side,
      key = (x - 4.35) * side;
    line(p(-x, side * z), p(x, side * z));
    line(p(end, -z), p(end, z));
    for (const lane of [-2.33, 2.33]) line(p(end, lane), p(key, lane));
    line(p(key, -2.33), p(key, 2.33));
    const id = parent + ".goal" + String(side),
      board = (x - 0.59) * side;
    d.box(
      id + ".mount",
      "CourtRib",
      "panel",
      [(board + (side * hall.width) / 2) / 2, 3.44, hall.z],
      [hall.width / 2 - Math.abs(board), 0.22, 0.23],
      { parent },
    );
    d.box(id + ".pad", "Backboard", "trim", [board, 3.48, hall.z], [0.081, 1.04, 1.78], { parent });
    const ring = (j: number): V => [
      board - side * (0.26 + 0.23 * Math.cos((j * Math.PI) / 6)),
      3.05,
      hall.z + 0.23 * Math.sin((j * Math.PI) / 6),
    ];
    for (let i = 0; i < 12; i++)
      d.beam(id + ".rim", "BasketballHoop", "accent", ring(i), ring(i + 1), 0.029, 0.029, {
        parent,
      });
  }
}
