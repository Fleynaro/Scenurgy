import { checkedGalleryValues, type GalleryField } from "@scenurgy/asset-sdk";
import { ContractFault } from "@scenurgy/contracts";
import { colour, count, m, range } from "../fields";
import { interiorControl, occupiedRecipe } from "../interiors/controls";
import { decodeChurch } from "../church/parameters";

// Relative dimensions belong to this particular ground plan. They are not
// an architectural style switch; every preset is made from these same pins.
const plan = {
  interior: interiorControl,
  spacing: m("Principal chapel axis", 15, 14, 19, 0.25),
  diagonal: range("Diagonal radius / axis", 0.94, 0.84, 1.09),
  breadth: range("Chapel wall breadth", 1, 0.82, 1.12),
  mainRise: m("Large church spring above platform", 19.5, 16, 23, 0.25),
  minorRise: m("Small church spring above platform", 10.5, 8, 14, 0.25),
  westRise: m("West drum height offset", 0.5, -2, 2, 0.25),
  eastRise: m("East drum height offset", -0.5, -2, 2, 0.25),
  central: m("Central octagon to tent", 23, 20, 29, 0.25),
  tent: m("Central tent rise", 12.5, 10, 26, 0.25),
  bell: m("Belfry rise to tent", 21, 15, 25, 0.25),
  bellRoof: m("Belfry roof rise", 13, 8, 19, 0.25),
  bellGap: m("Bell stand-off", 2.5, 1, 7, 0.25),
  belfry: count("Install detached bell tower", 1, 0, 1),
  chapel: count("Install lower St Basil chapel", 1, 0, 1),
};
const entry = {
  plinth: m("Upper gallery threshold", 4.2, 3.2, 4.8, 0.1),
  arcade: m("Height above threshold", 5.5, 4.8, 6.8, 0.1),
  bays: count("Arcade bays per side", 11, 9, 15),
  stairs: m("Maximum riser", 0.18, 0.14, 0.21),
  porch: m("Porch tent rise", 6.8, 4, 9, 0.1),
  portal: m("Paired entry width", 3.2, 2, 3.8, 0.1),
  arch: range("Arch cusp", 0.23),
  bars: count("Window horizontal bars", 3, 0, 6),
  lights: range("Tower light width / bay", 0.27, 0.19, 0.39),
};
const heads = {
  capRadius: range("Onion breadth", 1.08, 0.84, 1.16),
  swelling: range("Onion shoulders", 0.85, 0.6, 1),
  capRise: range("Onion height / width", 1.12, 0.8, 1.42),
  twist: range("Sweep of helical seams", 1, 0.35, 1.35),
  lobes: count("Pairs of radial gores", 8, 5, 10),
  flute: range("Embossed flutes", 0.08, 0, 0.14),
  diamonds: count("Rows of lozenge scales", 8, 6, 12),
  ridges: range("Chevron amplitude", 0.43, 0.1, 0.63),
  cross: range("Cross and stem scale", 1, 0.65, 1.45),
  lines: range("White facade fillet scale", 1, 0.65, 1.45),
  arches: count("Central scalloped courses", 3, 2, 4),
  tiles: count("Tent enamel courses", 12, 6, 16),
};
const finishes = {
  red: colour("Red brick", 0xb6402b),
  lime: colour("Lime borders", 0xffeed1),
  stone: colour("Plinth ashlar", 0xd4b39e),
  green: colour("Malachite enamel", 0x137354),
  leaf: colour("Gold leaf", 0xffbc33),
  cobalt: colour("Cobalt enamel", 0x1261ab),
  scarlet: colour("Vermilion enamel", 0xde3429),
  white: colour("Ivory enamel", 0xfff5df),
  sky: colour("Turquoise tiles", 0x27858a),
  metal: range("Leaf metallic response", 0.8, 0.4, 1),
  age: range("Fading", 0.09),
  grime: range("Dust deposits", 0.08),
  wear: range("Flaked pigment", 0.07),
  rust: range("Metal corrosion", 0.04),
  broken: range("Broken window fraction", 0),
  haze: range("Glass haze", 0.11),
};
const all = { ...plan, ...entry, ...heads, ...finishes };
type Pins = { readonly [K in keyof typeof all]: (typeof all)[K]["initial"] };
export type SaintBasil = Omit<Pins, "interior"> & { readonly interior?: boolean };
const groups = {
  "Plan and towers": plan,
  "Porches and galleries": entry,
  "Spun and glazed stock": heads,
  "Material and condition": finishes,
};
export const fields: readonly GalleryField[] = Object.entries(groups).flatMap(([group, pins]) =>
  Object.entries<(typeof all)[keyof SaintBasil]>(pins).map(([key, { initial, ...f }]) => ({
    ...f,
    key,
    group,
    help:
      "Default: " +
      ("display" in f ? "#" + initial.toString(16).padStart(6, "0") : String(initial)),
  })),
);
const defaults = Object.fromEntries(Object.entries(all).map(([k, v]) => [k, v.initial]));
/** @param source - Sparse numeric assignment. @returns Frozen exact recipe. */
export function decodeSaintBasil(source: unknown): SaintBasil {
  if (!source || typeof source !== "object" || Array.isArray(source))
    throw new ContractFault("InvalidAsset", "/saint-basil", "Expected cathedral controls");
  try {
    return occupiedRecipe(checkedGalleryValues({ fields }, { ...defaults, ...source }) as Pins);
  } catch (e) {
    throw new ContractFault(
      "InvalidAsset",
      "/saint-basil",
      e instanceof Error ? e.message : "Invalid setting",
    );
  }
}

/** Adapt only the shared masonry, arch fabrication and finishes. No generic
 * church survey is embedded in this building or used to choose its plan. */
export function stonePins(p: SaintBasil) {
  return decodeChurch({
    interior: p.interior ?? false,
    finish: "brick",
    wallColour: p.red,
    stoneColour: p.lime,
    trimColour: p.lime,
    plinthColour: p.stone,
    frameColour: 0x42332e,
    roofColour: p.green,
    giltColour: p.leaf,
    muralColour: p.sky,
    crownColour: p.cobalt,
    sideColour: p.white,
    age: p.age,
    wear: p.wear,
    grime: p.grime,
    rust: p.rust,
    gilt: p.metal,
    glassHaze: p.haze,
    broken: p.broken,
    ogive: p.arch,
    grille: p.bars,
    doorWidth: p.portal,
    doorHeight: 2.75,
    step: p.stairs,
  });
}
