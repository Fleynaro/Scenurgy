import type { Vec3 } from "@scenurgy/contracts";
import { monCalBay as libertyBay } from "../../ships/mon-cal/surface";
import { cruises as winged } from "../../ships/mon-cal/profiles";
import { monCalBay as profundityBay } from "../../ships/mc75/surface";
import { cruises as tower } from "../../ships/mc75/profiles";
import { cruiserDrives, flagshipDrives } from "../rebel-drives";
import type { Airframe } from "./stock";

/** Both Mon Cala drawings measure their bay in hundredths of hull length.
 * Exclude the empty deck from the section fill even with its film disabled.
 * @param points - Original chamber walls from this exact hull, not its field.
 * @returns A scale-aware clearance for the selected beam and length. */
function reserveBay(points: readonly Vec3[]): NonNullable<Airframe["clearances"]> {
  const limits = (axis: 0 | 1 | 2) => points.map((v) => v[axis]);
  const x = limits(0),
    y = limits(1),
    z = limits(2);
  return ({ length = 1200, breadth = 100 }) => {
    const scale = Number(length) / 100;
    const beam = (Number(breadth) * scale) / 100;
    return [
      {
        min: [Math.min(...x) * beam, Math.min(...y) * scale, Math.min(...z) * scale],
        max: [Math.max(...x) * beam, Math.max(...y) * scale, Math.max(...z) * scale],
      },
    ];
  };
}

/** Bind only structural courses. Decals, masts and drive windows must not
 * close the gaps under the wings, between the frigate's ends or at a bay. */
export const rebelFrames = {
  mc80: {
    roots: ["main"],
    solid: [
      "main",
      "port-wing",
      "starboard-wing",
      "upper-cowl",
      "lower-jaw",
      "crown-insert",
      "crown-mantle",
    ],
    members: ["bay", "bay-sill", "stern-gasket"],
    composite: true,
    clearances: reserveBay(libertyBay(winged["mc80-liberty"]).chamber.vertices),
    machinery: { kind: "bundles", pitch: 0.0038 },
    drives: cruiserDrives,
    inlays: cruiserDrives,
    optics: [
      "star-wars:mc80.engine",
      "star-wars:mc80.drive-rings",
      "star-wars:mc80.rim",
      "star-wars:mc80.pane",
    ],
    panels: ["star-wars:mc80.field"],
  },
  mc75: {
    roots: ["waist-cuirass"],
    solid: [
      "prow",
      "waist-cuirass",
      "stern",
      "forward-channel",
      "aft-channel",
      "dorsal-mast",
      "keel-saddle",
      "ventral-pylon",
      "keel-shoe",
    ],
    members: ["bay", "bay-lip"],
    composite: true,
    clearances: reserveBay(profundityBay(tower.mc75).chamber.vertices),
    machinery: { kind: "honeycomb", pitch: 0.0042 },
    drives: flagshipDrives,
    inlays: flagshipDrives,
    optics: ["star-wars:mc75.drive", "star-wars:mc75.port", "star-wars:mc75.rim"],
    panels: ["star-wars:mc75.hangar-field"],
  },
  ef76: {
    roots: ["spar"],
    solid: ["bow", "bow.dorsal", "keel", "spar", "stern", "stern.tower"],
    members: ["stern.backing", "bridge.crown.mount"],
    composite: true,
    machinery: { kind: "machinery", pitch: 0.005 },
    drives: ["engines", "engines.liner"],
    optics: ["ef76.engine", "ef76.illumination"],
    panels: ["ef76.membrane"],
  },
} satisfies Record<string, Airframe>;
