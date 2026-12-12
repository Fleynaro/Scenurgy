import type { Bus } from "../mesh";
import { profile } from "./profile";
import { shell } from "./shell";
import { signs } from "./signs";
import { fascia } from "./fascia";
import { equipment } from "./equipment";

/** @param b - One rigid section in the joint chain.
 * @returns Nothing. Declare physical closures only at free ends. Interior
 * joint faces stay open and have no fictitious glass, bumper or collision
 * proxy. The same declarations drive preparation and all three levels. */
export function ends(b: Bus): void {
  for (const direction of [1, -1] as const) {
    if (direction === 1 ? b.d.index !== 0 : !b.d.last) continue;
    const a = profile(b, direction);
    shell(b, a);
    signs(b, a);
    fascia(b, a);
    if (a.front) equipment(b, a);
  }
}
