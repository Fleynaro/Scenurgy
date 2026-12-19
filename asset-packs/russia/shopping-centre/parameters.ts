import { interiorControl, occupiedRecipe } from "../interiors/controls";
import { checkedGalleryValues, type GalleryField } from "@scenurgy/asset-sdk";
import { ContractFault } from "@scenurgy/contracts";
import { choice, colour, count, m, range } from "../fields";

// Quantise the three independent runs, not the whole frontage. A six-metre
// neighbourhood centre can grow wings without changing the addresses of the arcade.
const plan = {
  interior: interiorControl,
  leftBays: count("West wing bays", 3, 0, 12),
  rightBays: count("East wing bays", 3, 0, 12),
  bay: m("Structural bay", 6, 4, 10, 0.1),
  depth: m("Hall depth", 29, 10, 120, 0.5),
  levels: count("Main storeys", 3, 1, 7),
  leftStep: count("West storey offset", 0, -4, 4),
  rightStep: count("East storey offset", 0, -4, 4),
  westRecess: m("West setback", 0, 0, 12, 0.1),
  eastRecess: m("East setback", 0, 0, 12, 0.1),
  storey: m("Upper floor height", 4.4, 3.2, 6.4, 0.05),
  base: m("Ground floor height", 4.8, 3.8, 7.2, 0.05),
  plinth: m("Raised threshold", 0.16, 0.08, 0.6, 0.01),
  podium: m("Apron depth", 2.1, 0, 5, 0.1),
  cantilever: m("Project upper wings", 0.75, 0, 2.5, 0.05),
  towerRise: m("Directory tower extension", 0, 0, 15, 0.1),
  towerEnd: choice("End of sign tower", "east", "west"),
  spire: m("Tower lattice sign rise", 1.45, 0, 3, 0.05),
  towerDepth: m("Directory return", 5, 2, 12, 0.1),
};
const portal = {
  span: m("Atrium frontage", 19, 6, 72, 0.5),
  projection: m("Entrance projection", 1.2, 0, 5, 0.1),
  bow: m("Glazed cheek projection", 3, 0, 20, 0.1),
  neck: range("Flat centre fraction", 0.42, 0.1, 1),
  facets: count("Lites per cheek", 4, 1, 12),
  rounding: range("Cheek roundness", 0.82),
  entrances: count("Paired entry portals", 1, 1, 6),
  doorWidth: m("Clear pair width", 1.95, 1.4, 2.8, 0.05),
  doorHeight: m("Entry head", 2.55, 2.1, 3.1, 0.05),
  reveal: m("Portal recess", 0.51, 0.12, 1.3),
  canopy: m("Steel canopy depth", 1.9, 0, 5, 0.05),
  canopyFall: m("Canopy fascia height", 0.31, 0.14, 0.7),
  finPitch: m("Soffit blade pitch", 1.25, 0.55, 3.5, 0.05),
  drumGlass: range("Atrium glazing ratio", 0.94),
  drumRibs: m("Project atrium uprights", 0.12, 0.05, 0.62),
  drumCrown: m("Portal crown rise", 1.1, 0.35, 3, 0.05),
};
const facade = {
  facing: choice("Rainscreen substrate", "metal", "ceramic", "plaster", "concrete", "brick"),
  streetGlass: range("Shop glazing ratio", 0.84),
  wingGlass: range("Upper glazing ratio", 0.27),
  returnGlass: range("End glazing ratio", 0.51),
  blindFloors: count("Blind top storeys", 1, 0, 7),
  pier: m("Opaque pier", 0.55, 0.16, 2.1, 0.01),
  sash: m("Mullion face", 0.09, 0.04, 0.26),
  panePitch: m("Target glass width", 1.65, 0.65, 3, 0.05),
  transoms: count("Horizontal subdivisions", 2, 0, 5),
  sill: range("Sill to header share", 0.34),
  glassSet: m("Pane recess", 0.12, 0.05, 0.25),
  cassette: m("Cladding grid", 1.35, 0.6, 3.5, 0.05),
  ribbon: m("Belt depth vertically", 0.15, 0, 1.1, 0.05),
  bladeInterval: count("Accent rhythm in bays", 3, 0, 6),
  blade: m("Blade projection", 0.25, 0.05, 0.9, 0.05),
  parapet: m("Roof fascia", 0.62, 0.18, 2.4),
};
const services = {
  title: choice("Crown lettering", "МИР", "ЦЕНТР", "ПЛАНЕТА", "ТЦ", "МОЛЛ", "КОСМОС", "ПОРТ"),
  directory: count("Tenant signs per stack", 4, 0, 7),
  stacks: count("Directory stacks per wing", 2, 0, 4),
  shopSigns: range("Tenant sign occupancy", 0.87),
  fasciaHeight: m("Shop sign band", 0.82, 0.3, 1.2),
  billboard: range("Upper advertising area", 0),
  marquee: m("High sign panel height", 1.75, 0, 5, 0.05),
  signSpan: range("High sign span", 0.75, 0.3, 1),
  letterPower: range("Emitting letters", 0.48, 0, 2, 0.01),
  lights: range("Entry light output", 0.72, 0, 2, 0.01),
  gable: m("Central gable rise", 0, 0, 7, 0.1),
  skylight: count("Roof light strips", 2, 0, 9),
  plant: count("Plant packages per volume", 2, 0, 6),
  docks: count("Delivery bays", 2, 0, 6),
  dockDepth: m("Delivery platform depth", 1.6, 0.5, 4, 0.1),
};
const condition = {
  age: range("Pigment fade", 0.16),
  neglect: range("Abandonment and vacancy", 0.08),
  grime: range("Runoff and soiling", 0.13),
  oxide: range("Oxidation", 0.09),
  cracks: range("Wall fissure coverage", 0.03),
  breakage: range("Lost glazing", 0),
  boards: range("Board broken lites", 0.56),
  haze: range("Glazing haze", 0.13),
  patch: range("Mixed cladding lots", 0.18),
  roughness: range("Wall roughness", 0.49, 0.22, 0.91),
};
const pigments = {
  wallTint: colour("Cladding", 0xd3c4ac),
  pierTint: colour("Outer piers", 0xbda587),
  crownTint: colour("Parapets", 0xd9d3c3),
  stripeTint: colour("Ribbons", 0x935047),
  glassTint: colour("Shop glazing", 0x48849b),
  frameTint: colour("Mullions", 0x394651),
  plinthTint: colour("Thresholds", 0x706c68),
  roofTint: colour("Roof membrane", 0x999d9e),
  signTint: colour("Fascia A", 0xb73830),
  inkTint: colour("Fascia B", 0x214573),
  tileTint: colour("Fascia C", 0x178073),
  lettering: colour("Light box colour", 0xffefd1),
  titleTint: colour("High sign", 0x303846),
};
const schema = { ...plan, ...portal, ...facade, ...services, ...condition, ...pigments };
/** The six folders contribute only independent fabrication controls. */
export type ShoppingCentre = Omit<Pins, "interior"> & { readonly interior?: boolean };
type Pins = { readonly [K in keyof typeof schema]: (typeof schema)[K]["initial"] };
export const fields: readonly GalleryField[] = Object.entries({
  "Wings and masses": plan,
  "Entrance and curtain wall": portal,
  Envelope: facade,
  "Signs, roof and deliveries": services,
  Condition: condition,
  Pigments: pigments,
}).flatMap(([group, pins]) =>
  Object.entries<(typeof schema)[keyof ShoppingCentre]>(pins).map(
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
const defaults = Object.fromEntries(Object.entries(schema).map(([key, c]) => [key, c.initial]));
/** Admit a sparse public request through exactly the same grid as Models. */
export function decodeShoppingCentre(source: unknown): ShoppingCentre {
  if (!source || typeof source !== "object" || Array.isArray(source))
    throw new ContractFault(
      "InvalidAsset",
      "/shoppingCentre",
      "Expected a shopping centre assignment",
    );
  try {
    return occupiedRecipe(checkedGalleryValues({ fields }, { ...defaults, ...source }) as Pins);
  } catch (error) {
    throw new ContractFault(
      "InvalidAsset",
      "/shoppingCentre",
      error instanceof Error ? error.message : "Invalid parameters",
    );
  }
}
