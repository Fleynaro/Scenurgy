import {interiorControl,occupiedRecipe} from "../interiors/controls";
import { checkedGalleryValues, type GalleryField } from "@scenurgy/asset-sdk";
import { ContractFault } from "@scenurgy/contracts";
import { colour, count, m, choice, range } from "../fields";

// A section has a central axis and equal left/right flanks. A tower is an
// optional extra occupied volume, not an applied ornament on a blank return.
const mass = {
  interior:interiorControl,
  sections: count("Street entrance sections", 2, 1, 5),
  flankBays: count("Bays each side of entrance", 2, 1, 4),
  bayWidth: m("Bay rhythm", 3.65, 3, 4.8, 0.05),
  depth: m("Depth of street block", 12, 10, 17, 0.1),
  floors: count("Storeys including shops", 5, 2, 9),
  storeyHeight: m("Upper storey", 3.45, 3, 4.5, 0.05),
  groundHeight: m("Ground storey", 4.2, 3.3, 6, 0.05),
  plinth: m("Threshold above grade", 0.45, 0.15, 1.2, 0.05),
  endBays: count("Stacks on exposed ends", 3, 2, 4),
  corner: choice("Return at street end", "left", "right", "none"),
  pavilionBays: count("Corner width in bays", 3, 2, 5),
  extraFloors: count("Storeys above corner", 1, 0, 3),
  wingBays: count("Extra return length in bays", 5, 0, 12),
  projection: m("Entrance risalit depth", 0.27, 0, 0.78),
  bayStart: count("Projected window stack from storey", 3, 1, 10),
  bayProjection: m("Faceted bay depth", 0, 0, 0.87),
  baySpacing: count("Faceted stack spacing", 4, 2, 8),
};
const masonry = {
  finish: choice("Upper facing", "plaster", "brick", "stone"),
  baseFinish: choice("Lower facing", "plaster", "stone", "brick"),
  baseFloors: count("Lower colour storeys", 1, 0, 6),
  rusticated: count("Storeys with ashlar joints", 1, 0, 6),
  courses: count("Courses per rusticated storey", 9, 4, 13),
  joint: m("Rustication groove", 0.024, 0, 0.045, 0.001),
  crossJoints: range("Vertical staggered joints", 0.64),
  quoinWidth: m("Alternating corner blocks", 0.44, 0, 0.65),
  belt: m("String course at base transition", 0.25, 0, 0.5),
  upperBelt: m("Frieze below upper order", 0.12, 0, 0.3),
  upperFloors: count("Upper order storeys", 1, 0, 4),
  orderSpacing: count("Pilaster interval in bays · zero off", 0, 0, 6),
  orderHeight: count("Pilaster height in storeys", 3, 1, 9),
  orderInset: count("Plain storeys over pilaster", 1, 0, 3),
  pilaster: m("Pilaster width", 0.48, 0.2, 0.8),
  relief: m("Pilaster projection", 0.19, 0.06, 0.32),
  flutes: count("Fillets per shaft", 2, 0, 5),
  capital: range("Capital spread", 0.74),
  drainpipes: range("Street downpipes", 0.8),
};
const openings = {
  openingWidth: m("Upper opening width", 1.46, 0.96, 2.3),
  openingHeight: m("Upper opening height", 1.95, 1.4, 2.7),
  sill: m("Window sill height", 0.79, 0.56, 1.13),
  reveal: m("Glass recess", 0.16, 0.08, 0.24),
  frame: m("Joinery width", 0.074, 0.04, 0.11, 0.001),
  replacement: range("Replaced sash proportion", 0.7),
  triple: range("Three-light proportion", 0.18),
  fanlights: range("Transom proportion", 0.92),
  transom: range("Transom height fraction", 0.29, 0.15, 0.45),
  shopRate: range("Street display window fraction", 0.72),
  shopWidth: range("Display window / bay", 0.68, 0.46, 0.85),
  shopLights: count("Shop vertical lights", 3, 2, 5),
  surround: m("Window moulding", 0.085, 0, 0.19, 0.005),
  hoodSpacing: count("Pediment interval in bays · zero off", 2, 0, 8),
  hoodStart: count("Lowest pediment storey", 3, 1, 12),
  hoodEnd: count("Highest pediment storey", 5, 1, 12),
  hoodRise: m("Window pediment rise", 0.34, 0, 0.64),
  hoodRound: range("Raked to curved pediment", 0),
  keystone: range("Keystone depth", 0.31),
  doorWidth: m("Double leaf clear width", 1.69, 1.22, 2.2),
  doorHeight: m("Entry leaf height", 2.37, 2.08, 2.85),
  arch: m("Portal fanlight rise", 0.83, 0, 1.22),
  jamb: m("Portal jamb width", 0.24, 0.12, 0.36),
  landing: m("Stoop run", 1.31, 1.18, 2),
  tread: m("Stair run", 0.33, 0.26, 0.45),
  step: m("Maximum stair rise", 0.16, 0.12, 0.2),
};
const balconies = {
  stackSpacing: count("Spacing from centre · zero off", 2, 0, 6),
  stackOffset: count("First stack from axis", 1, 0, 4),
  startFloor: count("First balcony storey", 2, 2, 10),
  endFloor: count("Last balcony storey", 5, 2, 12),
  interval: count("Every Nth storey", 2, 1, 4),
  streetRate: range("Front stack density", 0.89),
  yardRate: range("Yard stack density", 0.25),
  balconyWidth: range("Slab / bay", 0.68, 0.52, 0.92),
  cantilever: m("Slab projection", 0.94, 0.48, 1.55),
  railHeight: m("Rail height", 0.98, 0.82, 1.21),
  stoneRails: range("Cast balustrade fraction", 0.36),
  spindles: count("Spindles across front", 11, 6, 18),
  brackets: m("Supporting console drop", 0.41, 0, 0.63),
  portico: range("Giant columns on accented stacks", 0.9),
  porticoSpan: count("Column height in floors", 2, 1, 4),
};
const crown = {
  cornice: m("Main cornice projection", 0.53, 0.16, 0.89),
  dentilPitch: m("Dentil spacing · zero off", 0.44, 0, 0.9),
  attic: m("Parapet upstand", 0.34, 0.12, 0.86),
  gableHeight: m("Attic pavilion height", 0, 0, 3.7),
  gableWidth: range("Attic pavilion span in bays", 2, 1, 2.8, 0.1),
  gableRound: range("Attic raked to segmental", 1),
  balustrade: m("Corner roof balustrade height", 0.71, 0, 1.1),
  roof: choice("Roof profile", "hip", "flat", "gable"),
  pitch: range("Pitch", 12, 6, 27, 1, "°"),
  chimneys: count("Stacks per roof", 3, 0, 9),
  chimneyRise: m("Stack rise above roof", 0.91, 0.58, 1.9),
};
const condition = {
  age: range("Pigment fading", 0.27),
  grime: range("Surface deposits", 0.19),
  wear: range("Finish erosion", 0.24),
  repairs: range("Plaster repairs", 0.11),
  scatter: range("Pigment variation", 0.19),
  rust: range("Metal oxidation", 0.23),
  glassHaze: range("Glass contamination", 0.14),
  roughness: range("Wall roughness", 0.82, 0.42, 1),
};
const paints = {
  wallColour: colour("Main wall", 0xf1ad48),
  baseColour: colour("Lower order", 0xeeb566),
  upperColour: colour("Upper order", 0xf1ad48),
  stoneColour: colour("Cut stone", 0xe8dbc4),
  trimColour: colour("Cornice and moulding", 0xffefcf),
  plinthColour: colour("Stone plinth", 0x6c5148),
  frameColour: colour("Repainted frames", 0xefe6d5),
  timberColour: colour("Original joinery", 0x795641),
  glassColour: colour("Glazing", 0x526773),
  railColour: colour("Ironwork", 0x423839),
  roofColour: colour("Roof sheet", 0x706e67),
  metalColour: colour("Downpipes and coping", 0x6e6054),
  doorColour: colour("Entry door", 0x624037),
};
const schema = {
  ...mass,
  ...masonry,
  ...openings,
  ...balconies,
  ...crown,
  ...condition,
  ...paints,
};
/** A fully resolved housing recipe. No example identifier reaches the survey. */
type Complete = { readonly [K in keyof typeof schema]: (typeof schema)[K]["initial"] };
/** A missing layout switch selects the original shell. */
export type Stalinka = Omit<Complete,"interior"> & {readonly interior?:boolean};
/** One source of truth for discrete fabrication options, ranges, units and seed defaults. */
export const fields: readonly GalleryField[] = Object.entries({
  "Footprint and storeys": mass,
  "Masonry and orders": masonry,
  "Windows and portals": openings,
  "Balconies and porticoes": balconies,
  "Crown and roof": crown,
  "Wear and repairs": condition,
  Palette: paints,
}).flatMap(([group, pins]) =>
  Object.entries<(typeof schema)[keyof Stalinka]>(pins).map(([key, { initial, ...field }]) => ({
    ...field,
    key,
    group,
    help:
      "Default: " +
      ("display" in field ? "#" + Number(initial).toString(16).padStart(6, "0") : String(initial)),
  })),
);
const defaults = Object.fromEntries(Object.entries(schema).map(([k, f]) => [k, f.initial]));
/** @param source - Sparse primitive values in catalogue units.
 * @returns Complete immutable inputs. Reject unknown, fractional-count or off-grid pins. */
export function decodeStalinka(source: unknown): Stalinka {
  if (!source || typeof source !== "object" || Array.isArray(source))
    throw new ContractFault("InvalidAsset", "/stalinka", "Expected a building");
  try {
    return occupiedRecipe(checkedGalleryValues({ fields }, { ...defaults, ...source }) as Complete);
  } catch (error) {
    throw new ContractFault(
      "InvalidAsset",
      "/stalinka",
      error instanceof Error ? error.message : "Invalid setting",
    );
  }
}
