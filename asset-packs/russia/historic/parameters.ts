import { interiorControl, occupiedRecipe } from "../interiors/controls";
import { checkedGalleryValues, type GalleryField } from "@scenurgy/asset-sdk";
import { ContractFault } from "@scenurgy/contracts";
import { colour, count, m, choice, range, windowUse } from "../fields";

// Street and yard share the grid; the side walls have their own divisions.
const mass = {
  interior: interiorControl,
  westBays: count("West wing bays · 0 off", 0, 0, 6),
  eastBays: count("East wing bays · 0 off", 0, 0, 6),
  wingDepth: count("Wing depth in end bays", 3, 1, 7),
  wingSetback: range("Wing position · yard to street", 0.76),
  wingFloors: count("Wing storeys", 2, 1, 5),
  bays: count("Street openings", 9, 3, 17),
  endBays: count("Side openings", 4, 1, 7),
  bayWidth: m("Street bay span", 3.2, 2.5, 5, 0.05),
  depth: m("Footprint depth", 13, 7, 30, 0.1),
  floors: count("Storeys", 2, 1, 6),
  groundHeight: m("Ground storey", 4.1, 3.2, 6, 0.05),
  storeyHeight: m("Upper storey", 4.7, 3.1, 6, 0.05),
  entranceOffset: count("Entrance offset from central bay", 0, -8, 8),
  entrancePeriod: count("Repeat entrance every N bays · 0 once", 0, 0, 10),
  returnOrder: count("Extra decorated sides", 1, 0, 3),
  upperFloors: count("Accent colour at top", 0, 0, 4),
  projection: m("Entrance pavilion relief", 0.26, 0, 1),
  plinth: m("Plinth rise", 0.62, 0.14, 1.25),
};
const masonry = {
  finish: choice("Upper facing", "plaster", "brick", "stone"),
  baseFinish: choice("Lower facing", "plaster", "stone", "brick"),
  baseFloors: count("Lower colour storeys", 1, 0, 6),
  rusticated: count("Storeys with ashlar joints", 1, 0, 6),
  courses: count("Courses per rusticated storey", 9, 4, 13),
  joint: m("Rustication groove", 0.024, 0, 0.045, 0.001),
  crossJoints: range("Vertical staggered joints", 0.64),
  belt: m("String course at base transition", 0.25, 0, 0.5),
  relief: m("Pilaster projection", 0.19, 0.06, 0.32),
  capital: range("Capital spread", 0.74),
  flutes: count("Fillets per shaft", 2, 0, 5),
  orderSpacing: count("Pilaster interval · 0 off", 2, 0, 6),
  orderStart: count("First ordered storey", 2, 1, 6),
  paired: range("Separate paired shafts", 0.9),
  herms: range("Carved pair below balcony", 0.84),
  pierHerms: range("Sculpted brackets below pilasters", 0),
  pilaster: m("Pilaster width", 0.49, 0.18, 0.75),
  medallion: range("Cast rosette size", 0.85),
};
const openings = {
  streetUse: windowUse("Ground floor window use", "residential"),
  upperUse: windowUse("Upper floor window use", "residential"),
  sill: m("Window sill height", 0.79, 0.56, 1.13),
  reveal: m("Glass recess", 0.16, 0.08, 0.24),
  frame: m("Joinery width", 0.074, 0.04, 0.11, 0.001),
  replacement: range("Replaced sash proportion", 0.7),
  doorWidth: m("Double leaf clear width", 1.69, 1.22, 2.2),
  doorHeight: m("Entry leaf height", 2.37, 2.08, 2.85),
  arch: m("Portal fanlight rise", 0.83, 0, 1.22),
  jamb: m("Portal jamb width", 0.24, 0.12, 0.36),
  landing: m("Stoop run", 1.31, 1.18, 2),
  step: m("Maximum stair rise", 0.16, 0.12, 0.2),
  tread: m("Stair run", 0.33, 0.26, 0.45),
  openingWidth: m("Clear window span", 1.47, 0.84, 3.1),
  openingHeight: m("Light height incl. head", 2.8, 1.5, 4),
  groundWidth: range("Ground width / bay", 0.44, 0.3, 0.82),
  displayWidth: m("Street display opening · 0 original sash", 0, 0, 3.4, 0.05),
  groundRise: range("Ground fanlight rise / radius", 0.2),
  upperRise: range("Upper fanlight rise / radius", 0.32),
  axisRise: range("Pavilion fanlight rise / radius", 1),
  axisWidth: range("Pavilion opening / bay", 0.62, 0.34, 0.84),
  lights: count("Sash divisions", 2, 1, 5),
  fanRays: count("Fanlight spokes", 3, 0, 9),
  transom: range("Transom from sill", 0.7, 0.3, 0.93),
  surround: m("Opening moulding width", 0.13, 0, 0.25),
  hoodRise: m("Window pediment rise", 0.31, 0, 0.6),
  hoodRound: range("Raked to segmental window hood", 0.74),
  hoodPeriod: count("Hood interval · 0 off", 1, 0, 6),
};
const balconies = {
  cantilever: m("Slab projection", 0.94, 0.48, 1.55),
  railHeight: m("Rail height", 0.98, 0.82, 1.21),
  spindles: count("Spindles across front", 11, 6, 18),
  brackets: m("Supporting console drop", 0.41, 0, 0.63),
  stoneRails: range("Balustrade vs iron", 0.28),
  balconyFloor: count("Main balcony storey · 0 off", 2, 0, 6),
  balconyRepeat: count("Repeat decks every N levels · 0 once", 0, 0, 4),
  balconyWidth: range("Main balcony span in bays", 1.14, 0.7, 3, 0.01),
  extraStack: count("Extra balcony interval · 0 off", 0, 0, 8),
  portico: count("Portico columns", 0, 0, 4),
  columnRadius: m("Portico shaft radius", 0.2, 0.11, 0.4),
};
const crown = {
  pitch: range("Pitch", 12, 6, 27, 1, "°"),
  chimneys: count("Stacks per roof", 3, 0, 9),
  chimneyRise: m("Stack rise above roof", 0.91, 0.58, 1.9),
  roof: choice("Slope layout", "hip", "flat", "gable"),
  cornice: m("Cornice projection", 0.47, 0.17, 0.85),
  dentilPitch: m("Dentil spacing · 0 off", 0.26, 0, 0.8),
  attic: m("Parapet height", 0.26, 0.13, 0.9),
  balustrade: m("Roof balustrade", 0.44, 0, 1.1),
  pedimentRise: m("Pavilion pediment rise", 1.46, 0, 3.5),
  pedimentSpan: range("Pavilion pediment span in bays", 2.12, 0.84, 3.6, 0.01),
  pedimentRound: range("Triangle to segmental attic", 0.96),
};
const tower = {
  cupolas: count("Corner domes", 0, 0, 4),
  oriel: range("Front corner oriel projection", 0),
  orielStart: count("First projecting floor", 2, 1, 6),
  drum: m("Cupola drum height", 0.93, 0.4, 5),
  radius: m("Drum radius", 1.86, 0.78, 3.5),
  dome: m("Cupola rise", 1.92, 0.45, 5),
  bulge: range("Bell to rounded cap", 0.83),
  lantern: m("Lantern height", 0.55, 0, 1.8),
  spire: m("Finial rise", 1.34, 0, 5.4),
  ribs: count("Standing seams on cap", 12, 0, 28),
};
const condition = {
  abandonment: range("Neglect and exposure", 0.12),
  cracks: range("Cracked plaster incidence", 0.06),
  fissure: m("Crack mouth", 0.018, 0.006, 0.06, 0.001),
  shattered: range("Breakage of remaining panes", 0),
  missing: range("Lost glazing fraction", 0),
  boards: range("Boarding of damaged openings", 0),
  scars: range("Damp and spall marks", 0.12),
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
  ...tower,
  ...paints,
};
/** A fully resolved housing recipe. No example identifier reaches the survey. */
type HistoricPins = { readonly [K in keyof typeof schema]: (typeof schema)[K]["initial"] };
export type Historic = Omit<HistoricPins, "displayWidth" | "interior"> & { readonly interior?:boolean } &
  Readonly<{ /** Optional requested clear street glazing span, in metres. */ displayWidth?: number }>;
/** One source of truth for discrete fabrication options, ranges, units and seed defaults. */
export const fields: readonly GalleryField[] = Object.entries({
  "Footprint and storeys": mass,
  "Masonry and orders": masonry,
  "Windows and portals": openings,
  "Balconies and porticoes": balconies,
  "Crown and roof": crown,
  "Tower and cupolas": tower,
  "Wear and repairs": condition,
  Palette: paints,
}).flatMap(([group, pins]) =>
  Object.entries<(typeof schema)[keyof Historic]>(pins).map(([key, { initial, ...field }]) => ({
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
export function decodeHistoric(source: unknown): Historic {
  if (!source || typeof source !== "object" || Array.isArray(source))
    throw new ContractFault("InvalidAsset", "/historic", "Expected a building");
  try {
    const { displayWidth, ...pins } = checkedGalleryValues({ fields }, { ...defaults, ...source }) as HistoricPins;
    // Zero means the original sash, so old serialized recipes retain the same
    // keys and order as before the optional display width was introduced.
    return occupiedRecipe(displayWidth === 0 ? pins : { ...pins, displayWidth });
  } catch (error) {
    throw new ContractFault(
      "InvalidAsset",
      "/historic",
      error instanceof Error ? error.message : "Invalid setting",
    );
  }
}
