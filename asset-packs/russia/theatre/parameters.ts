import { interiorControl, occupiedRecipe } from "../interiors/controls";
import { checkedGalleryValues, type GalleryField } from "@scenurgy/asset-sdk";
import { ContractFault } from "@scenurgy/contracts";
import { colour, count, m, choice, range } from "../fields";

// Volumes meet at the centre block's party walls. Dimensions refer to stock,
// not the enclosing camera box. Linear factors use their named parent span.
const house = {
  interior: interiorControl,
  width: m("Auditorium width", 40, 23, 72, 0.5),
  depth: m("Body depth", 32, 15, 65, 0.5),
  height: m("Height above landing", 17, 10, 29, 0.25),
  plinth: m("Landing elevation", 1.2, 0.2, 3, 0.1),
  wing: m("Each wing width", 8, 0, 26, 0.25),
  setback: m("Wing setback", 0.5, 0, 9, 0.25),
  flank: range("Wing height / hall", 0.94, 0.52, 1),
  flyRise: m("Fly tower rise", 5, 0, 15, 0.25),
  flyWidth: range("Fly tower width / hall", 0.65, 0.25, 0.95),
  flyDepth: range("Fly tower length / hall", 0.38, 0.15, 0.5),
  vents: count("Stage louvres", 6, 0, 14),
  penthouse: m("Front attic height", 6.25, 0, 10, 0.25),
  upperWidth: range("Attic width / hall", 0.93, 0.35, 1),
  upperRise: m("Upper pediment rise", 4.75, 0, 9, 0.25),
  dormers: count("Attic lights", 12, 0, 18),
  eave: m("Eaves projection", 0.34, 0.06, 1),
  parapet: m("Roof parapet height", 0.52, 0.12, 1.8),
};
const portico = {
  axes: count("Column axes", 8, 3, 12),
  span: range("Portico width / hall", 0.96, 0.42, 1),
  porch: m("Portico projection", 6, 2, 10, 0.1),
  bow: m("Extra bow at centre", 0, 0, 4, 0.1),
  spring: range("Base height / hall", 0, 0, 0.38),
  rise: range("Top of order / hall", 0.84, 0.55, 1),
  fascia: m("Entablature depth", 1.2, 0.35, 4.5, 0.05),
  pediment: m("Portico gable rise", 3.75, 0, 8, 0.25),
  fan: range("Fanlight fill", 0),
  barrel: m("Arcade camber", 0, 0, 1.2),
  shape: choice("Column section", "round", "square"),
  pair: count("Shafts at each axis", 1, 1, 2),
  shaft: m("Shaft diameter", 1.25, 0.3, 2.3, 0.05),
  taper: range("Shaft diminution", 0.1, 0, 0.26),
  flutes: count("Flutes per shaft", 12, 0, 24),
  capital: range("Capital projection", 0.72),
  volutes: range("Capital relief", 0.67),
  dentils: m("Dentil pitch (zero omits)", 0.49, 0, 1.4),
  crest: range("Pediment relief", 0.9),
  crowns: range("Pier crown relief", 0),
  loggia: range("Side loggia projection", 0),
  step: m("Stair riser target", 0.16, 0.12, 0.22),
  tread: m("Stair going", 0.37, 0.24, 0.6),
  stairSpan: range("Stair width / porch", 1, 0.35, 1),
};
const light = {
  baseHeight: m("Entrance storey", 4, 3.3, 6.3, 0.05),
  doors: count("Paired storm doors", 5, 1, 9),
  doorWidth: m("Pair width", 2.15, 1.4, 3.2, 0.05),
  doorHeight: m("Door height", 2.8, 2.2, 3.8, 0.05),
  panels: count("Panels per leaf", 3, 0, 5),
  posters: count("Playbills per wing", 1, 0, 4),
  lampPower: range("Sconce rating", 1.3, 0, 5, 0.05),
  lamps: count("Canopy lights per opening", 1, 0, 3),
  storeys: count("Secondary window rows", 2, 1, 4),
  stacks: count("Stacks per wing", 2, 1, 6),
  side: count("Stacks on each return", 6, 0, 11),
  rear: count("Service windows across rear", 7, 0, 14),
  foyerRows: count("Glazed foyer registers", 2, 1, 3),
  foyerWidth: range("Foyer pane / bay", 0.5, 0.26, 0.98),
  foyerHeight: range("Foyer pane / register", 0.76, 0.38, 0.99),
  sideGlass: range("Secondary pane / bay", 0.46, 0.22, 0.86),
  roundness: range("Window arch curvature", 0.78),
  jamb: m("Surround width", 0.14, 0.04, 0.38),
  bars: count("Mullions", 1, 0, 6),
  transoms: count("Transoms", 2, 0, 8),
  courses: count("Rustication courses", 9, 0, 22),
  ribs: range("Return pier projection", 0.18),
  pilasters: range("Facade pilaster projection", 0.2),
};
const condition = {
  age: range("Lime fade", 0.1),
  grime: range("Surface grime", 0.1),
  rust: range("Oxidation", 0.14),
  wear: range("Surface erosion", 0.12),
  cracks: range("Masonry fissures", 0.02),
  broken: range("Missing glazing", 0),
  abandonment: range("Shuttering and bill loss", 0),
  glassHaze: range("Glass contamination", 0.08),
  scatter: range("Stone lot variation", 0.12),
  roughness: range("Wall roughness", 0.8, 0.35, 1),
};
const palette = {
  finish: choice("Wall substrate", "plaster", "stone", "concrete", "brick"),
  face: colour("Wall colour", 0xe9c78c),
  podium: colour("Lower course colour", 0xc59564),
  stone: colour("Cut stone", 0xe9dbc2),
  trim: colour("Mouldings and capitals", 0xfff7dc),
  column: colour("Columns", 0xf8f0d7),
  base: colour("Plinth and treads", 0x716056),
  joinery: colour("Doors", 0x744025),
  frame: colour("Window sash", 0xe3decc),
  glazing: colour("Glass", 0x426075),
  rail: colour("Wrought metal", 0x483b32),
  gilding: colour("Crest metal", 0x9d7746),
  roof: colour("Roof metal", 0x5d6466),
  playbill: colour("Poster field", 0x8d2c27),
  glow: colour("Lamp diffuser", 0xffda96),
};
const schema = { ...house, ...portico, ...light, ...condition, ...palette };
/** All dimensions are metric. No preset name, quality or damage flag enters the signed recipe. */
export type Theatre = Omit<Pins, "interior"> & { readonly interior?: boolean };
type Pins = { readonly [K in keyof typeof schema]: (typeof schema)[K]["initial"] };
export const fields: readonly GalleryField[] = Object.entries({
  "Volumes and roof": house,
  "Order and stairs": portico,
  "Openings and lighting": light,
  Condition: condition,
  Finishes: palette,
}).flatMap(([group, pins]) =>
  Object.entries<(typeof schema)[keyof Theatre]>(pins).map(([key, { initial, ...field }]) => ({
    ...field,
    key,
    group,
    help:
      "Default: " +
      ("display" in field ? "#" + Number(initial).toString(16).padStart(6, "0") : String(initial)),
  })),
);
const defaults = Object.fromEntries(Object.entries(schema).map(([k, f]) => [k, f.initial]));
/** @param source - Sparse physical edits or a complete signed request.
 * @returns An immutable complete survey input, never a parameter bag with hidden style switches. */
export function decodeTheatre(source: unknown): Theatre {
  if (!source || typeof source !== "object" || Array.isArray(source))
    throw new ContractFault("InvalidAsset", "/theatre", "Expected a theatre");
  try {
    return occupiedRecipe(checkedGalleryValues({ fields }, { ...defaults, ...source }) as Pins);
  } catch (error) {
    throw new ContractFault(
      "InvalidAsset",
      "/theatre",
      error instanceof Error ? error.message : "Invalid setting",
    );
  }
}
