import type { Vec3 } from "@scenurgy/contracts";
import { card, type Level } from "../../../shared/deck-vehicle/controls";
import { fabricate } from "../../../shared/deck-vehicle/fabricate";
import { droid } from "./identity";
import { droidControls, decodeVultureDroid, type VultureDroidControls } from "./parameters";
import { airfoil, head } from "./airfoil";
import { lobes } from "./lobes";

export { vultureDroidSymbols } from "./identity";
export { vultureDroidDefaults, decodeVultureDroid, type VultureDroidControls } from "./parameters";

/** A parked visual object, not a behavioural droid. Every child uses the
 * same local +Y up, +Z nose frame, then a single placement transform. */
export class VultureDroidBuilder {
  /** @param id - Stable occurrence prefix. @param at - Deck datum in metres.
   * @param yaw - +Y radians. @param lod - Requested geometry detail.
   * @param patch - Independent geometry and finish controls. */
  build(id: string, at: Vec3, yaw = 0, lod: Level = 0, patch: Partial<VultureDroidControls> = {}) {
    const p = decodeVultureDroid({ ...patch, lod });
    return fabricate(
      id,
      at,
      yaw,
      p,
      droid,
      { size: [p.span, p.height + p.standHeight, p.length], nominal: [5.75, 1.86, 6.96] },
      (m) => {
        lobes(m);
        airfoil(m);
        head(m);
      },
    );
  }
}
const vehicle = new VultureDroidBuilder();
export const placeVultureDroid = vehicle.build.bind(vehicle);
export const buildVultureDroid = (lod: Level = 0, overrides: Partial<VultureDroidControls> = {}) =>
  placeVultureDroid("vulture", [0, 0, 0], 0, lod, overrides);

export const vultureDroidGallery = card<VultureDroidControls>(
  {
    id: "vulture-droid",
    name: "Vulture Droid · Droid Starfighter",
    description:
      "A stationary bronze airframe with four independent split wing shells and a tapered, enamelled ovoid.",
    tags: [
      "Star Wars",
      "Vulture Droid",
      "Trade Federation",
      "Invisible Hand",
      "Separatist",
      "Spacecraft",
    ],
  },
  droidControls,
  [
    ["Invisible Hand", "Parked low on a bronze pair of split wings.", {}],
    [
      "Separatist blue",
      "Deep blue split shells with silver panel breaks, narrower gap.",
      {
        shellTint: 0x546e88,
        trimTint: 0x9baab0,
        jointTint: 0x283644,
        lightTint: 0xe25128,
        cleft: 0.2,
        lip: 0.17,
        wear: 0.22,
      },
    ],
    [
      "Pale ochre",
      "Cool nacre wing and wide chocolate midline on low supports.",
      {
        shellTint: 0xd4b66a,
        trimTint: 0x534439,
        bodyStripe: 0.43,
        span: 6.3,
        wear: 0.36,
        standHeight: 0.37,
      },
    ],
    [
      "Inspection cradle",
      "Open negative space between unusually wide lobes and tall plinths.",
      {
        lobeWidth: 1.09,
        cleft: 0.44,
        height: 2.28,
        standHeight: 1.22,
        headWidth: 1.1,
        crown: 0.61,
        variation: 0.73,
      },
    ],
  ],
  buildVultureDroid,
);
