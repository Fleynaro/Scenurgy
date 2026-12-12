import type { Car } from "../mesh";
import { layout } from "./layout";
import { shell } from "./shell";
import { nose } from "./nose";
import { fittings } from "./driving";
import { interior } from "./interior";

/** @param t - A passenger occurrence, already oriented by the parent.
 * Append fabrication closures, hierarchy, entry and seat ports and broad
 * collision proxies in the same local axes. No geometry buffers are built
 * here. A cab is present only when assigned by the formation planner. */
export function passenger(t: Car) {
  const s = layout(t);
  shell(t, s);
  if (t.d.cab) {
    const { at, width } = nose(t, s);
    fittings(t, s, at, width);
  }
  interior(t, s);
}
