import type { Car } from "../mesh";
import { machinery } from "./machinery";
import { steam } from "./steam";
import { tender } from "./tender";
export { roofEquipment } from "./roof";

/** @param t - Mutable, admitted powered unit or its tender.
 * Family selects the relevant mechanical construction. The requested
 * drawing level is deliberately unavailable until the parent mesh pass. */
export function locomotive(t: Car) {
  if (t.d.kind === "steam") steam(t);
  else if (t.d.kind === "tender") tender(t);
  else machinery(t);
}
