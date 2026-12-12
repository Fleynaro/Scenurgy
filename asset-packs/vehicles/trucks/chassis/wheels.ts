import type { Axle } from "../layout";
import type { Truck } from "../mesh";
import { wheels as mount } from "../../fabrication/wheels";
/** @param truck - Owner of the wheel parts. @param axle - Centreline and lift.
 * @param parent - Axle path. @param side - Outboard X sign.
 * Preserve the v1 truck twin spacer of 20 mm and adjustable track inset. */
export function wheels(truck: Truck, axle: Axle, parent: string, side: number) {
  mount(truck, axle, parent, side, truck.p.trackInset / 1000, 0.02);
}
