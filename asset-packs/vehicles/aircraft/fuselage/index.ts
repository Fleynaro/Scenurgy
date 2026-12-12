import type { Aircraft } from "../mesh";
import { nose, tail } from "./ends";
import { barrel } from "./barrel";
import { interior, crew } from "./cabin";
import { fittings } from "./fittings";
export { types } from "./controls";

/** @param a - Worker-local fabrication plan. Declare the root before any
 * attachments. A group has no surrogate shell behind its visible children.
 * The belly proxy occupies only the keel to keep doorways unobstructed. */
export function assemble(a: Aircraft): void {
  const { p, d } = a;
  a.add("body", "Fuselage", [0, d.cy, 0], [], () => {}, -1);
  a.collider("body", [0, d.cy - d.h * 0.71, 0], [p.width * 0.52, d.h * 0.38, p.length * 0.62]);
  nose(a);
  barrel(a);
  tail(a);
  crew(a);
  for (let index = 0; index < p.decks; index++) interior(a, index);
  fittings(a);
}
