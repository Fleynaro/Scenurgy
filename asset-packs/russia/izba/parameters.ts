import { checkedGalleryValues, type GalleryField } from "@scenurgy/asset-sdk";
import { ContractFault } from "@scenurgy/contracts";
import { range, m, count, colour, choice } from "../fields";

import {interiorControl,occupiedRecipe} from "../interiors/controls";

const plan = {
  interior:interiorControl,
  width: m("Street frontage", 7, 4.8, 15, 0.1),
  depth: m("Return depth", 9, 5, 17, 0.1),
  floors: count("Full storeys", 1, 1, 2),
  storeyHeight: m("Floor to plate", 2.85, 2.6, 3.8, 0.05),
  plinth: m("Raised floor", 0.52, 0.16, 1.26, 0.02),
  footing: choice("Plinth stock", "stone", "brick", "concrete"),
  lower: choice("Lower level on a two-storey house", "timber", "brick", "plaster"),
  arch: range("Masonry arch rise", 0.6),
  wing: m("West lean-to width · zero disables", 0, 0, 4, 0.1),
  wingLength: range("Lean-to / depth", 0.69, 0.4, 0.95),
  wingOffset: range("Lean-to location · yard to front", 0.48),
};
const walls = {
  cut: choice("Timber facing", "round", "hewn", "lap", "upright"),
  course: m("Nominal log height", 0.235, 0.15, 0.38, 0.005),
  projection: m("Corner tail projection", 0.23, 0, 0.44),
  endScatter: range("Uneven log ends", 0.25),
  roundness: range("Course relief", 0.84),
  plank: m("Siding board width", 0.16, 0.09, 0.36, 0.01),
  warp: range("Board irregularity", 0.32),
  band: m("Horizontal skirt", 0.15, 0.06, 0.28),
};
const openings = {
  front: count("Street bays", 3, 1, 7),
  returns: count("Side bays", 3, 1, 6),
  rear: count("Yard bays", 2, 0, 6),
  openingWidth: m("Nominal window width", 1.05, 0.64, 1.58),
  openingHeight: m("Nominal window height", 1.41, 0.86, 1.96),
  sill: m("Sill elevation", 0.72, 0.48, 1.04),
  frame: m("Sash section", 0.047, 0.028, 0.088, 0.001),
  lights: count("Lights across", 2, 1, 4),
  transoms: count("Horizontal glazing bars", 2, 0, 4),
  upperLight: range("Top light height fraction", 0.32, 0.18, 0.49),
  trim: m("Surround breadth", 0.14, 0.065, 0.22, 0.005),
  crest: range("Crown rise", 0.62),
  curve: range("Peak to elliptical crown", 0.74),
  lace: range("Pierced trim and pendant density", 0.78),
  shutters: range("Pairs of shutters", 0.16),
  shutterOpen: range("Initial shutter travel", 0.96),
};
const roof = {
  hip: range("Hip fraction · zero gives a gable", 0),
  pitch: range("Roof pitch", 35, 16, 50, 1, "°"),
  overhang: m("Eaves", 0.58, 0.28, 1, 0.02),
  verge: m("Gable overhang", 0.59, 0.2, 1, 0.01),
  roof: choice("Cover stock", "corrugated", "standing", "boards", "slate"),
  ribPitch: m("Sheet fold spacing", 0.14, 0.08, 0.55, 0.01),
  ribHeight: m("Fold relief", 0.021, 0.006, 0.048, 0.001),
  dormer: count("East dormer", 0, 0, 1),
  attic: count("Gable windows", 1, 0, 3),
  apron: m("Gable drip awning", 0.36, 0, 0.67),
  flues: count("Chimneys", 1, 0, 3),
  chimneyHeight: m("Stack rise", 1, 0.52, 2.4, 0.01),
  stackOffset: range("Flue offset from ridge", 0.24, 0.08, 0.6),
};
const porch = {
  entrance: choice("Entrance elevation", "east", "front", "yard"),
  doorPosition: range("Entrance bay · left to right", 0.54),
  doorWidth: m("Door leaf", 0.95, 0.76, 1.19),
  deck: m("Porch depth", 1.44, 1.24, 2.4, 0.02),
  canopy: m("Porch breadth", 2.05, 1.36, 3.4, 0.01),
  stairRise: m("Target stair rise", 0.17, 0.13, 0.2),
  railing: range("Side rail height", 0.82, 0, 1.12),
  balusters: count("Rail spindles / metre", 6, 2, 10),
  porchShelter: choice("Entrance side screening", "auto", "open", "left", "right", "both"),
  screenHeight: m("Boarded screen height above deck", 1.42, 1.12, 1.74, 0.02),
  balcony: range("Upper street balcony / width · zero disables", 0),
};
const condition = {
  age: range("Silvering of timber", 0.47),
  wear: range("Loss of paint", 0.27),
  abandonment: range("Disuse · clouding, boarded windows and roof loss", 0.08),
  grime: range("Dirt and staining", 0.3),
  weather: range("Patchy timber tones", 0.4),
  repairs: range("Renewed pieces", 0.09),
  boarding: range("Board closures", 0.01),
  damage: range("Lost covering and damaged ornament", 0.03),
  sag: range("Roof settlement", 0.08),
  rust: range("Steel corrosion", 0.36),
  haze: range("Glass contamination", 0.14),
};
const paint = {
  logColour: colour("Heartwood", 0x825437),
  endColour: colour("End grain", 0xc3935c),
  sidingColour: colour("Cladding", 0x9b7757),
  gableColour: colour("Gable", 0x91785e),
  baseColour: colour("Foundation", 0x847565),
  lowerColour: colour("Lower masonry", 0xe0ceae),
  surroundColour: colour("Carved surrounds", 0xe8e5d4),
  accentColour: colour("Applied motifs", 0x38729f),
  sashColour: colour("Sashes", 0xf0efe3),
  shutterColour: colour("Shutters", 0x517e99),
  glassColour: colour("Window glass", 0x526572),
  doorColour: colour("Door", 0x73523c),
  roofColour: colour("Roof covering", 0x838681),
  chimneyColour: colour("Chimney", 0x994f35),
};
const schema = { ...plan, ...walls, ...openings, ...roof, ...porch, ...condition, ...paint };
/** Complete metre-based settings after validation. No presentation tiers in the survey. */
type Pins = { readonly [K in keyof typeof schema]: (typeof schema)[K]["initial"] };
export type Izba = Omit<Pins,"interior"> & {readonly interior?:boolean};
/** The prompt, inspection UI and sparse SDK assignments use the very same domains. */
export const fields: readonly GalleryField[] = Object.entries({
  "House and extension": plan,
  "Timber assembly": walls,
  "Windows and carving": openings,
  "Roof and attic": roof,
  "Entrance and galleries": porch,
  "Age, exposure and repairs": condition,
  Palette: paint,
}).flatMap(([group, pins]) =>
  Object.entries<(typeof schema)[keyof Izba]>(pins).map(([key, { initial, ...field }]) => ({
    ...field,
    key,
    group,
    help:
      "Default: " +
      ("display" in field ? "#" + Number(initial).toString(16).padStart(6, "0") : String(initial)),
  })),
);
const defaults = Object.fromEntries(
  Object.entries(schema).map(([key, field]) => [key, field.initial]),
);
/** @param source - Sparse user settings. @returns Frozen construction inputs; invalid
 * names, colours, fractional counts or unsafe dimensional assignments fail at admission. */
export function decodeIzba(source: unknown): Izba {
  if (!source || typeof source !== "object" || Array.isArray(source))
    throw new ContractFault("InvalidAsset", "/russia/izba", "Expected a settings record");
  try {
    return occupiedRecipe(checkedGalleryValues({ fields }, { ...defaults, ...source }) as Pins);
  } catch (error) {
    throw new ContractFault(
      "InvalidAsset",
      "/russia/izba",
      error instanceof Error ? error.message : "Invalid settings",
    );
  }
}

/** @param p - Decoded wall and roof controls.
 * @param plate - Finished top of the wall, above the foundation datum.
 * @returns Native timber roof section. Local Z runs along the ridge. The
 * verge extends each gable, independently of the lateral eave overhang.
 * Settling changes the middle of the ridge but never its two endpoints.
 * Planning workers can ask for the outer profile without loading a draft. */
export function izbaRoofSection(p: Izba, plate = p.plinth + p.floors * p.storeyHeight) {
  const x = p.width / 2 + p.overhang,
    z = p.depth / 2 + p.verge;
  const hip = p.hip > 0,
    inset = hip ? Math.max(p.verge + 0.33, p.hip * z * 0.96) : 0;
  const ridge = z - inset,
    slope = Math.tan((p.pitch * Math.PI) / 180),
    rise = x * slope;
  const edge = plate + 0.05;
  return { x, z, hip, inset, ridge, slope, rise, edge, top: edge + rise, skin: 0.018 };
}
