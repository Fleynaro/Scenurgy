import { checkedGalleryValues, type GalleryField } from "@scenurgy/asset-sdk";
import { ContractFault } from "@scenurgy/contracts";
import { choice, colour, count, m, range } from "../fields";

// A wing is counted *away* from a stair core. Thus increasing the bay count
// extends the ends, rather than shuffling existing apartments to new IDs.
const plan = {
  interior: {kind:"toggle",label:"Build walkable interiors",initial:false as boolean} as const,
  sections: count("Entrance sections", 2, 1, 4),
  floors: count("Storeys", 9, 4, 16),
  bays: count("Bays per wing", 3, 1, 4),
  bayWidth: m("Apartment bay", 3.35, 2.9, 4.1, 0.05),
  coreWidth: m("Stair and lift bay", 3.2, 2.7, 4.4, 0.05),
  depth: m("Main slab depth", 12.6, 10, 17, 0.1),
  storeyHeight: m("Floor to floor", 2.82, 2.7, 3.2),
  plinth: m("Ground-floor datum", 0.76, 0.42, 1.32),
  stagger: m("Alternating section offset", 0.72, -3.5, 3.5, 0.02),
  coreStep: m("Stair projection (+) or recess (−)", -0.34, -1.2, 1.35),
  shoulder: m("Outside bay projection", 0.32, 0, 1.5),
  shoulderBays: count("Offset outer bays", 1, 0, 4),
  ribDepth: m("Loggia pier projection", 0.15, 0, 1.55),
  ribWidth: m("Loggia pier width", 0.21, 0.1, 0.39),
};
const facade = {
  finish: choice("Wall facing", "concrete", "ceramic", "brick", "plaster"),
  endFinish: choice("End facing", "brick", "concrete", "ceramic", "plaster"),
  jointWidth: m("Sealant width", 0.049, 0, 0.1, 0.001),
  jointRecess: m("Sealant recess", 0.021, 0.007, 0.04, 0.001),
  jointColumns: count("Panel columns across end", 4, 0, 7),
  endBelt: m("Corner pilaster width", 0.42, 0, 1.25),
  endLights: count("Stacks on blind end", 0, 0, 2),
  endShift: range("End stack bias", 0, -1, 1),
  coreStripe: m("Stairwell edge stripe", 0.22, 0, 0.35),
  colourBands: count("Spandrel stripe interval", 3, 0, 8),
  bandHeight: m("Spandrel stripe height", 0.21, 0.06, 0.46),
};
const windows = {
  opening: m("Apartment light width", 1.8, 1.18, 2.28),
  height: m("Apartment light height", 1.51, 1.12, 1.66),
  sill: m("Sill level", 0.84, 0.65, 0.92),
  reveal: m("Jamb depth", 0.145, 0.065, 0.225, 0.005),
  frame: m("Frame thickness", 0.061, 0.036, 0.095, 0.001),
  narrowLight: range("Side sash ratio", 0.36, 0.29, 0.48),
  triples: range("Three-light frequency", 0.53),
  transoms: range("Transom frequency", 0.63),
  replacement: range("Replacement frames", 0.64),
  stairWindowOrder: choice("Stair landing construction", "auto", "single", "split", "legacy"),
  stairLight: m("Stairwell opening span", 1.52, 0.91, 1.98),
  stairSill: m("Landing sill (+/− floor)", 0.28, -0.19, 0.64),
  stairHeight: m("Stairwell window height", 1.84, 1.31, 2.28),
};
const loggias = {
  frontRate: range("Entrance face stack density", 1),
  backRate: range("Courtyard stack density", 0.92),
  firstFloor: count("Lowest loggia floor", 2, 1, 17),
  stride: count("Repeat every N bays", 3, 1, 5),
  run: count("Adjacent bays per repeat", 1, 1, 4),
  phase: count("First repeat offset", 1, 0, 4),
  backShift: count("Opposite side offset", 1, 0, 4),
  balconyDepth: m("Slab depth", 1.47, 0.85, 2.1),
  inset: range("Depth inside wall line", 0.18),
  cheek: range("Solid side returns", 0.8),
  slab: m("Slab thickness", 0.15, 0.1, 0.24),
  guardHeight: m("Parapet", 1.02, 0.86, 1.17),
  grilleRate: range("Open metal guards", 0.21),
  infillRate: range("Replacement guard panels", 0.53),
  glazing: range("Tenant enclosures", 0.58),
  lights: count("Loggia lights", 5, 3, 7),
  ventilators: range("Enclosure top vents", 0.41),
  railCount: count("Vertical guard bars", 13, 7, 17),
};
const entry = {
  doorWidth: m("Entrance leaf", 1.06, 0.85, 1.25),
  porchDepth: m("Entry canopy depth", 1.52, 1.2, 2.12),
  steps: m("Step target rise", 0.16, 0.13, 0.2),
  annexDepth: m("Retail projection (0 off)", 0, 0, 5, 0.1),
  awning: m("Retail overhang", 0.45, 0.1, 1.35),
  shopLights: count("Shopfront lights", 3, 2, 5),
  basementVents: range("Basement grille frequency", 0.81),
  pipes: count("Risers per stairwell", 1, 0, 2),
  cooling: range("Retrofit condensers", 0.09),
};
const services = {
  roof: choice("Roof plane", "flat", "gable"),
  pitch: range("Gabled roof angle", 13, 5, 24, 1, "°"),
  eaves: m("Roof projection", 0.19, 0.08, 0.65),
  attic: m("Vented technical storey", 0.65, 0, 1.45),
  atticGrilles: count("Grilles along each elevation", 6, 0, 10),
  parapetHeight: m("Flat roof parapet height", 0.31, 0.12, 0.68),
  liftWidth: m("Machine room width", 4.2, 3, 5.5),
  liftDepth: m("Machine room depth", 3.3, 2.8, 4.5),
  liftRise: m("Machine room above roof", 2.3, 0, 3.5),
  ventilation: count("Vent stacks per wing", 2, 0, 3),
  ventRise: m("Vent stack height", 1.18, 0.56, 1.75),
  masts: range("Television aerial density", 0.67),
};
const condition = {
  age: range("Age • pigment fade", 0.51),
  wear: range("Finish loss", 0.34),
  grime: range("Runoff and dirt", 0.49),
  repairs: range("Patched bays", 0.14),
  scatter: range("Panel colour scatter", 0.33),
  oxidation: range("Sheet metal oxidation", 0.33),
  haze: range("Glass haze", 0.14),
  wallRoughness: range("Wall roughness", 0.82, 0.46, 0.95),
};
const pigments = {
  wallColour: colour("Wall", 0xd4cebd),
  endColour: colour("End walls", 0x8d4f48),
  coreColour: colour("Stair panels", 0xbaac98),
  accentColour: colour("Band", 0x7d99a5),
  plinthColour: colour("Plinth", 0x574f4c),
  roofColour: colour("Roof", 0x5c6060),
  jointColour: colour("Grout", 0x777166),
  glassColour: colour("Glazing", 0x4a6577),
  frameColour: colour("New frames", 0xf6f5ec),
  timberColour: colour("Original frames", 0x9a7255),
  railColour: colour("Railings", 0x474f51),
  entryColour: colour("Entrance", 0x4c6068),
  balconyColour: colour("Original guard", 0xdacbb0),
  infillColour: colour("Guard inserts", 0x8f6460),
};
const schema = {
  ...plan,
  ...facade,
  ...windows,
  ...loggias,
  ...entry,
  ...services,
  ...condition,
  ...pigments,
};
/** Fully admitted immutable controls. The literal option types travel intact to the survey. */
type Complete = { readonly [K in keyof typeof schema]: (typeof schema)[K]["initial"] };
/** A missing opt-in keeps historical recipes byte-stable. */
export type Brezhnevka = Omit<Complete,"interior"> & {readonly interior?:boolean};
/** Single inspector/worker domain. Help conveys the stored default, not a preset's current value. */
export const fields: readonly GalleryField[] = Object.entries({
  "Section and relief": plan,
  "Facing and joints": facade,
  "Apartment windows": windows,
  "Loggia stacks": loggias,
  "Entrance and shops": entry,
  "Roof and plant": services,
  "Age and maintenance": condition,
  Paint: pigments,
}).flatMap(([group, pins]) =>
  Object.entries<(typeof schema)[keyof Brezhnevka]>(pins).map(([key, { initial, ...field }]) => ({
    ...field,
    key,
    group,
    help:
      "Default: " +
      ("display" in field ? "#" + Number(initial).toString(16).padStart(6, "0") : String(initial)),
  })),
);
const base = Object.fromEntries(Object.entries(schema).map(([key, d]) => [key, d.initial]));
/** @param source - Sparse public assignment or full saved recipe, never a preset ID.
 * @returns An independent record. Reject wrong types, stale pins and fractional counts. */
export function decodeBrezhnevka(source: unknown): Brezhnevka {
  if (!source || typeof source !== "object" || Array.isArray(source))
    throw new ContractFault("InvalidAsset", "/brezhnevka", "Expected a building parameter record");
  try {
    const decoded = checkedGalleryValues({ fields }, { ...base, ...source }) as Complete;
    const {interior,...legacy}=decoded;
    return Object.freeze(interior ? decoded : legacy);
  } catch (error) {
    throw new ContractFault(
      "InvalidAsset",
      "/brezhnevka",
      error instanceof Error ? error.message : "Invalid parameters",
    );
  }
}
