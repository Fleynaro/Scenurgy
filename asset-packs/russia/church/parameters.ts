import {interiorControl,occupiedRecipe} from "../interiors/controls";
import { checkedGalleryValues, type GalleryField } from "@scenurgy/asset-sdk";
import { ContractFault } from "@scenurgy/contracts";
import { colour, count, m, choice, range } from "../fields";

// The datum is grade. Footprints do not include shoulders, eaves or steps.
const plan = {
  interior:interiorControl,
  width: m("Nave width", 31, 6, 50, 0.25),
  depth: m("Nave length", 29, 6, 54, 0.25),
  height: m("Wall height above threshold", 19, 5, 38, 0.25),
  plinth: m("Threshold above grade", 1.2, 0.2, 4.8, 0.1),
  bays: count("Bays on either side of portal", 2, 0, 4),
  sideBays: count("Bays along nave", 5, 1, 9),
  apsePairs: count("Flanking pairs of apses", 1, 0, 2),
  apseSpan: range("East apses / nave width", 0.69),
  apseHeight: range("Apses / wall height", 0.57, 0.36, 0.86),
  apseRun: range("Projection / apse radius", 0.96, 0.45, 1.45),
  wingSide: choice("Side of daughter church", "left", "right"),
  wingScale: range("Daughter church / nave · zero off", 0, 0, 0.9),
  linkLength: m("Length of low connecting wing", 14, 5, 36, 0.5),
  linkWidth: m("Width of low connecting wing", 6, 3, 11, 0.25),
  wingShift: range("Offset of connecting axis", 0, -1, 1),
  linkRise: range("Connecting wing / wall height", 0.44, 0.25, 0.7),
};
const frontage = {
  bayRise: range("Curved gables / bay width", 0.43, 0, 0.65),
  ogive: range("Point on arches", 0.12),
  pediment: range("Triangular pediment rise / width", 0, 0, 0.34),
  portico: m("Portico depth · zero off", 0, 0, 4, 0.1),
  terrace: m("Arcade terrace depth · zero off", 0, 0, 6, 0.1),
  arcadeBays: count("Vaults across terrace", 7, 3, 11),
  lateralStairs: count("Run steps along facade", 0, 0, 1),
  step: m("Maximum riser", 0.16, 0.12, 0.22),
  eaves: m("Roof overhang", 0.35, 0.1, 0.7),
  hipRise: range("Roof rise / narrow side", 0.045, 0.01, 0.25, 0.005),
  pilaster: range("Pier width / bay", 0.14, 0.05, 0.24, 0.001),
  relief: m("Engaged pier projection", 0.26, 0.08, 0.52),
  arcature: count("Blind arches over clear bays", 3, 0, 8),
  dentils: count("Dentils between piers", 6, 0, 12),
  courses: count("Raised mouldings per portal", 3, 1, 5),
  windows: range("Arched light / bay width", 0.31, 0.16, 0.63),
  windowRise: range("Glazed height / wall", 0.37, 0.24, 0.58),
  lights: count("Lights per nave bay", 2, 1, 3),
  mullions: count("Vertical bars per light", 1, 0, 4),
  grille: count("Horizontal glazing bars", 4, 0, 8),
  oculus: range("Upper oculus / bay width", 0.31, 0, 0.62),
  roundels: count("Oculus above every bay", 0, 0, 1),
  mural: range("Painted lunette coverage", 0),
  doorWidth: m("Requested double leaf width", 3.6, 1.1, 5, 0.01),
  doorHeight: m("Door rise to spring", 4, 2, 6, 0.01),
};
const crowns = {
  radius: range("Central drum radius / short side", 0.198, 0.1, 0.38, 0.001),
  drum: range("Drum height in radii", 1.18, 0.45, 3.2),
  faces: count("Drum facets", 16, 8, 24),
  drumLights: range("Drum light / facet width", 0.49, 0.15, 0.72),
  tiers: count("Receding octagons under drum", 0, 0, 3),
  tierHeight: range("Octagon height / central radius", 1.14, 0.55, 2.15),
  crownHeight: range("Cap height in radii", 1.43, 0.78, 2.3),
  bulge: range("Onion swelling", 0.31),
  point: range("Helm to ogee cap", 0.75),
  ribs: count("Raised standing ribs · zero smooth", 24, 0, 32),
  lantern: range("Upper lantern and finial onion", 0),
  cross: range("Cross height / radius", 0.73, 0.25, 1.55),
  bars: count("Transverse bars on cross", 3, 1, 3),
  corners: count("Corner cupolas", 4, 0, 4),
  inset: range("Corner set-in / short side", 0.17, 0.12, 0.32, 0.001),
  cornerRadius: range("Companion drum / central drum", 0.34, 0.24, 1.15),
  cornerHeight: range("Corner drum height in radii", 2.15, 0.75, 4),
  cornerBells: count("Open bell stages on corners", 1, 0, 1),
  stars: count("Gilt stars per course", 0, 0, 18),
};
const tower = {
  towerWidth: m("West bell tower width · zero off", 0, 0, 13, 0.25),
  towerRise: m("West tower to belfry", 21, 6, 48, 0.25),
  towerGap: m("Tower to nave", 0, 0, 23, 0.25),
  gallery: count("Join offset belfry with hall", 1, 0, 1),
  bellHeight: range("Belfry rise / base width", 0.68, 0.45, 1.14),
  towerTaper: range("Crown shaft / base", 0.73, 0.55, 0.89),
  towerStages: count("Shaft stages", 2, 1, 3),
  bellScale: range("Bell / opening", 0.76, 0.48, 0.87),
};
const finish = {
  finish: choice("Wall stock", "stone", "plaster", "brick"),
  age: range("Pigment fading", 0.09),
  grime: range("Pollution deposits", 0.11),
  wear: range("Local finish erosion", 0.12),
  rust: range("Metal oxidation", 0.08),
  cracks: range("Cracked wall fraction", 0),
  glassHaze: range("Glass haze", 0.1),
  broken: range("Missing glazing fraction", 0),
  gilt: range("Leaf metallic response", 0.9),
  roughness: range("Wall roughness", 0.75, 0.4, 1),
  wallColour: colour("Wall field", 0xe4dfd1),
  trimColour: colour("Mouldings", 0xf6f1de),
  plinthColour: colour("Foundation and stair", 0x928579),
  stoneColour: colour("Door surround", 0xe6ddc5),
  glassColour: colour("Window glass", 0x415363),
  frameColour: colour("Window iron", 0x504941),
  roofColour: colour("Roof sheet", 0x625452),
  doorColour: colour("Oak doors", 0x623523),
  giltColour: colour("Gilding", 0xffbe3c),
  crownColour: colour("Main cap", 0xffbc33),
  sideColour: colour("Satellite caps", 0xf7b83a),
  muralColour: colour("Lunette ground", 0x587588),
};
const schema = { ...plan, ...frontage, ...crowns, ...tower, ...finish };
/** Complete survey dimensions and fabrication options. Only the Gallery knows preset names. */
type Pins = { readonly [K in keyof typeof schema]: (typeof schema)[K]["initial"] };
export type Church=Omit<Pins,"interior"> & {readonly interior?:boolean};
/** Supply a single schema to the pack, Models, and the generated reference table. */
export const fields: readonly GalleryField[] = Object.entries({
  "Plan and annexes": plan,
  "Bays and approaches": frontage,
  "Drums and cupolas": crowns,
  "West belfry": tower,
  "Material and weathering": finish,
}).flatMap(([group, pins]) =>
  Object.entries<(typeof schema)[keyof Church]>(pins).map(([key, { initial, ...field }]) => ({
    ...field,
    key,
    group,
    help:
      "Default: " +
      ("display" in field ? "#" + Number(initial).toString(16).padStart(6, "0") : String(initial)),
  })),
);
const defaults = Object.fromEntries(Object.entries(schema).map(([key, f]) => [key, f.initial]));
/** @param source - Sparse editable controls. @returns Validated immutable admission or InvalidAsset. */
export function decodeChurch(source: unknown): Church {
  if (!source || typeof source !== "object" || Array.isArray(source))
    throw new ContractFault("InvalidAsset", "/church", "Expected church controls");
  try {
    return occupiedRecipe(checkedGalleryValues({ fields }, { ...defaults, ...source }) as Pins);
  } catch (error) {
    throw new ContractFault(
      "InvalidAsset",
      "/church",
      error instanceof Error ? error.message : "Invalid setting",
    );
  }
}
