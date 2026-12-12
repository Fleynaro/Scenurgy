import type { Aircraft } from "../mesh";
import { engine } from "./engine";
import { engines, pods } from "./layout";
import { helicopter, lift } from "./rotor";
export { types } from "./controls";

/** @param a - Aircraft plan with the carrier already defined.
 * Add powered lift independently of forward thrust, so a compound
 * helicopter can carry a pusher and a glider can carry no power at all. */
export function assemble(a: Aircraft): void {
  for (const station of engines(a.p, a.d.cy)) engine(a, station);
  if (a.p.family === "rotorcraft") helicopter(a);
  for (const pod of pods(a.p, a.d.cy)) lift(a, pod);
}
