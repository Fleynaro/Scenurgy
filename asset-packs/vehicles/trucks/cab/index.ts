import type { Truck } from "../mesh";
import { drawing } from "./profile";
import { shell } from "./shell";
import { nose, stock } from "./nose";
import { fascia } from "./fascia";
import { equipment } from "./equipment";
import { interior } from "./interior";

/** @param t - Admitted powered unit, owned by a single fabrication job.
 * @returns Nothing. Append cab declarations once, without executing any
 * drawing callbacks. Construction, buffer sizing and geometry consequently
 * share exactly the same part names, poses and selected equipment. */
export function cab(t: Truck): void {
  const a = drawing(t),
    b = stock(t, a);
  t.add("cab", "Cab", [0, a.base, -t.d.cabLength / 2], [], () => {}, -1);
  shell(t, a);
  nose(t, a, b);
  fascia(t, a, b);
  equipment(t, a);
  interior(t, a);
}
