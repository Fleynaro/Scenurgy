import { checkedGalleryValues, type GalleryField } from "@scenurgy/asset-sdk";
import { ContractFault } from "@scenurgy/contracts";

import { range, m, count, colour, choice } from "../fields";

const structure = {
  interior: {
    kind: "toggle",
    label: "Build walkable interiors",
    initial: false as boolean,
  } as const,
  sections: count("Entrance sections", 3, 1, 8),
  floors: count("Storeys", 5, 2, 6),
  bays: count("Apartment bays per side of stair", 2, 1, 4),
  bayWidth: m("Apartment module", 3.25, 2.8, 4.5, 0.05),
  coreWidth: m("Stairwell module", 2.8, 2.5, 3.8, 0.05),
  depth: m("Block depth", 11.4, 9, 15, 0.1),
  storeyHeight: m("Floor to floor", 2.8, 2.65, 3.3, 0.05),
  plinth: m("Raised ground floor", 0.82, 0.36, 1.4, 0.02),
  endWindows: count("Window stacks on each end", 1, 0, 3),
  endOffset: range("End stacks offset", 0.22, -1, 1),
  endWidth: m("End opening width", 1.23, 0.75, 1.95),
};
const facade = {
  finish: choice("Facing", "concrete", "brick", "plaster"),
  endFinish: choice("End facing", "concrete", "brick", "plaster"),
  seam: m("Panel joint width", 0.043, 0, 0.1, 0.001),
  endSeam: m("End joint width", 0.032, 0, 0.1, 0.001),
  courses: count("Panels per blind end", 4, 1, 6),
  seamDepth: m("Grout setback", 0.022, 0.005, 0.06, 0.001),
  stairBand: range("Stair strip contrast", 0.22),
  beltHeight: m("Horizontal trim", 0.035, 0, 0.22, 0.005),
  ventilation: range("Basement vent frequency", 0.68),
  gasPipe: range("Painted utility line", 0.55),
  pipes: count("Downpipes per section", 1, 0, 2),
};
const wear = {
  age: range("Age · fade and oxidation", 0.55),
  grime: range("Surface dirt", 0.68),
  wear: range("Worn finish", 0.52),
  repairs: range("Replacement panels", 0.1),
  mottling: range("Panel tone scatter", 0.55),
  rust: range("Corrosion on steel", 0.38),
  roughness: range("Wall roughness", 0.86, 0.45, 1),
};
const windowPins = {
  openingWidth: m("Window width", 1.58, 1.12, 2.1),
  openingHeight: m("Window height", 1.46, 1.15, 1.68),
  sillHeight: m("Sill above floor", 0.84, 0.68, 0.92),
  reveal: m("Window recess", 0.145, 0.06, 0.24, 0.005),
  frame: m("Frame section", 0.069, 0.038, 0.11, 0.001),
  replacement: range("PVC replacements", 0.57),
  transoms: range("Top vents", 0.54),
  triple: range("Three-light glazing", 0.43),
  paneRatio: range("Narrow sash fraction", 0.37, 0.28, 0.49),
  glassHaze: range("Clouding on glass", 0.16),
  stairWidth: m("Landing window width", 1.32, 0.84, 2.05),
  stairHeight: m("Landing window height", 1.65, 1.12, 2.1),
};
const balconies = {
  frontRate: range("Street-side stacks", 0.65),
  rearRate: range("Yard-side stacks", 0.93),
  interval: count("Stack spacing in bays", 2, 1, 4),
  offset: count("First balcony bay from stair", 1, 0, 3),
  startFloor: count("Lowest balcony floor", 2, 1, 7),
  balconyWidth: range("Balcony / bay width", 0.87, 0.62, 0.98),
  projection: m("Cantilever", 0.96, 0.7, 1.48),
  parapet: m("Guard height", 1, 0.86, 1.17),
  enclosure: range("Glazed retrofits", 0.52),
  solidGuard: range("Clad lower guards", 0.73),
  retrofit: range("Mismatched cladding", 0.67),
  railCount: count("Pickets per open guard", 11, 6, 17),
  lights: count("Enclosure panes", 4, 3, 6),
  hoods: range("Top balcony hoods", 0.72),
};
const roof = {
  roof: choice("Roof form", "flat", "gable"),
  roofAccess: choice("Flat roof stair access", "auto", "hatch", "headhouse", "none"),
  pitch: range("Pitch", 14, 7, 28, 1, "°"),
  overhang: m("Eave projection", 0.37, 0.15, 0.7),
  parapetHeight: m("Flat roof upstand", 0.28, 0.12, 0.65),
  roofing: choice("Covering", "membrane", "metal"),
  ribPitch: m("Standing seam spacing", 0.38, 0.15, 0.82),
  vents: count("Vent stacks per section", 2, 0, 4),
  ventRise: m("Stack height", 0.88, 0.54, 1.7),
  aerials: range("TV aerial frequency", 0.42),
  atticVents: count("Louvres per gable", 2, 0, 3),
  guardHeight: m("Roof safety rail", 0.42, 0, 0.85),
};
const entry = {
  entranceSide: choice("Residential entrances", "front", "rear"),
  doorWidth: m("Entry leaf width", 1.05, 0.83, 1.26),
  canopyWidth: m("Porch width", 2.31, 1.8, 2.46),
  canopyDepth: m("Porch depth", 1.52, 1.12, 2),
  canopySlope: range("Canopy slope", 3, 0, 9, 1, "°"),
  stairRise: m("Target step rise", 0.16, 0.12, 0.21),
};
const storefront = {
  groundShop: choice("Ground-floor grocery, street wing (needs 2+ bays)", "none", "left", "right"),
};
const paint = {
  wallColour: colour("Wall", 0xbfbdb2),
  endColour: colour("End wall", 0xaba89f),
  jointColour: colour("Panel sealant", 0x858177),
  plinthColour: colour("Foundation", 0x565650),
  frameColour: colour("Modern frames", 0xe2dfd2),
  timberColour: colour("Original timber", 0x9c724c),
  glassColour: colour("Glass", 0x647680),
  roofColour: colour("Roof", 0x515457),
  metalColour: colour("Galvanized steel", 0x939692),
  entryColour: colour("Entry", 0x354a42),
  balconyColour: colour("Balconies", 0x769587),
  alternateColour: colour("Replacement cladding", 0xb98463),
  bandColour: colour("Stair strip", 0xe4dec5),
};
const schema = {
  ...structure,
  ...facade,
  ...wear,
  ...windowPins,
  ...balconies,
  ...roof,
  ...entry,
  ...storefront,
  ...paint,
};
/** Parameter record after admission. Counts, swatches and intrinsic choices use the same wire values in both contexts. */
type BuildingFields = { readonly [K in keyof typeof schema]: (typeof schema)[K]["initial"] };
/** Disabled optional programmes are omitted to preserve ordinary packet and cache keys. */
export type Block = Omit<BuildingFields, "groundShop" | "entranceSide" | "interior"> & {
  /** Opt-in physical rooms replace the occupied core at all LODs. */ readonly interior?: boolean;
  readonly groundShop?: BuildingFields["groundShop"];
  readonly entranceSide?: BuildingFields["entranceSide"];
};
/** One set of field domains drives UI controls, model prompts and recipe validation. */
export const fields: readonly GalleryField[] = Object.entries({
  "Section plan": structure,
  "Wall construction": facade,
  "Age and repair": wear,
  Windows: windowPins,
  Balconies: balconies,
  "Roof and services": roof,
  Entrance: entry,
  "Ground-floor use": storefront,
  Palette: paint,
}).flatMap(([group, pins]) =>
  Object.entries<(typeof schema)[keyof BuildingFields]>(pins).map(
    ([key, { initial, ...field }]) => ({
      ...field,
      key,
      group,
      help:
        "Default: " +
        ("display" in field
          ? "#" + Number(initial).toString(16).padStart(6, "0")
          : String(initial)),
    }),
  ),
);
const base = Object.fromEntries(Object.entries(schema).map(([k, d]) => [k, d.initial]));
/** @param source - Sparse user request; reject misspellings, non-finite inputs and fractional counts.
 * @returns A fully resolved immutable recipe, independent of subsequent preset edits. */
export function decodeBlock(source: unknown): Block {
  if (!source || typeof source !== "object" || Array.isArray(source))
    throw new ContractFault("InvalidAsset", "/russia", "Expected building parameters");
  try {
    const decoded = checkedGalleryValues({ fields }, { ...base, ...source }) as BuildingFields;
    const { interior, ...exterior } = decoded;
    const complete = interior ? decoded : exterior;
    const { entranceSide, ...ordinary } = complete;
    const facing = entranceSide === "front" ? ordinary : complete;
    const { groundShop, ...domestic } = facing;
    // Disabled optional programmes leave native packets and cache keys
    // unchanged. Destructuring preserves all surviving field order.
    return Object.freeze(groundShop === "none" ? domestic : facing);
  } catch (e) {
    throw new ContractFault(
      "InvalidAsset",
      "/russia",
      e instanceof Error ? e.message : "Invalid parameters",
    );
  }
}
