import { checkedGalleryValues, type GalleryField } from "@scenurgy/asset-sdk";
import { ContractFault } from "@scenurgy/contracts";
import { range, m, count, colour, choice } from "../fields";

const frame = {
  height: m("Height to top plate", 134, 36, 360, 1),
  base: m("Leg pitch circle radius", 16, 4, 32, 0.1),
  head: range("Top / base radius", 0.13, 0.07, 0.6),
  knee: range("Lower shoulder height fraction", 0.3, 0.1, 0.8),
  flare: range("Added taper below shoulder", 0.33),
  curve: range("Curvature of upper legs", 0.38),
  sides: count("Legs or paired nodes", 4, 3, 16),
  twist: count("Counter-wound leg shift · nodes", 0, 0, 4),
  clock: range("Ring advance · node pitches", 0, -0.45, 0.45, 0.01),
  stages: count("Structural bays", 16, 6, 24),
  rise: range("Bays shorter at top", 0.51),
  heading: range("Plan rotation", 45, 0, 360, 1, "°"),
  foot: m("Raised concrete plinth", 0.85, 0.4, 2.5, 0.05),
  pad: m("Plinth width", 2, 1, 4, 0.05),
  leg: m("Foot chord width", 0.52, 0.21, 0.96),
  section: choice("Steel chord section · High geometry and up", "tube", "square"),
  thinning: range("Leg gauge reduction at head", 0.62, 0, 0.78),
  concrete: range("Fraction with cast legs", 0),
  core: range("Solid pier / clear inner radius", 0),
};
const ties = {
  brace: choice("Web connections", "cross", "diamond", "zigzag", "chevron"),
  web: range("Diagonal / leg gauge", 0.46, 0.18, 1),
  belt: range("Tie / leg gauge", 0.58, 0.25, 1),
  intermediate: count("Additional belts per bay", 1, 0, 2),
  gusset: range("Joint collars", 0.66),
  feeders: count("Vertical cable bundles", 2, 0, 4),
  ladder: m("Ladder width · 0 off", 0.56, 0, 0.85),
  rung: m("Climbing step pitch", 0.32, 0.25, 0.45),
};
const decks = {
  decks: count("Intermediate service platforms", 2, 0, 4),
  low: range("First platform height fraction", 0.32, 0.14, 0.62),
  high: range("Last platform height fraction", 0.81, 0.65, 0.93),
  overhang: m("Deck projection beyond leg", 1.1, 0.45, 4, 0.05),
  slab: m("Deck depth", 0.32, 0.16, 0.72),
  rail: m("Guard rail height · 0 off", 1.08, 0, 1.5),
  posts: count("Guard stations", 16, 6, 32),
  crown: m("Extra top deck projection", 0.9, 0, 8, 0.1),
  pod: count("Enclosed lantern floors", 0, 0, 3),
  lantern: m("Lantern storey height", 3.4, 2.6, 5, 0.1),
  bays: count("Windows per storey", 18, 8, 36),
  glazing: range("Glazing fraction", 0.66, 0.25, 0.85),
  lip: m("Roof visor projection", 0.46, 0.12, 1.5),
  skirt: m("Flared skirt or equipment collar", 0, 0, 5, 0.1),
};
const equipment = {
  antenna: m("Antenna extension above roof", 29, 6, 95, 1),
  diameter: m("Antenna bottom diameter", 1.46, 0.38, 3.5),
  sections: count("Telescoping sections", 6, 2, 14),
  taper: range("Diameter reduction at tip", 0.8, 0.25, 0.92),
  panels: count("Panel antenna courses", 2, 0, 6),
  faces: count("Panel directions per course", 4, 3, 8),
  dishes: count("Microwave drums", 4, 0, 10),
  dish: m("Drum diameter", 1.65, 0.6, 4, 0.05),
  dishLevel: range("Relay centre · bay fraction", 0.65, 0.1, 0.9),
  dishSpread: range("Relay vertical spread · bay fraction", 0.48),
  dishStep: range("Azimuth step between drums", 137.5, 0, 180, 0.5, "°"),
  bearing: range("First drum azimuth", 12, 0, 360, 1, "°"),
  beacons: count("Rim warning lights per deck", 2, 0, 6),
  tipLight: count("Top warning light", 1, 0, 1),
  output: range("Rated lamp emission", 2.4, 0.1, 6, 0.1),
};
const paint = {
  stripes: count("Alternating paint bands · 0 unstriped", 9, 0, 18),
  phase: range("Stripe offset in cycles", 0),
  contrast: range("Paint on bracing", 0.76),
  paintColour: colour("Signal enamel", 0xb13e34),
  whiteColour: colour("Light enamel", 0xe3e5df),
  metalColour: colour("Galvanised stock", 0x90979b),
  coreColour: colour("Cast pier", 0xb2ada6),
  glassColour: colour("Lantern glazing", 0x485f6e),
  lampColour: colour("Warning lens", 0xff2713),
};
const exposure = {
  fading: range("Pigment fading", 0.15),
  rust: range("Steel oxidation", 0.18),
  grime: range("Surface contamination", 0.19),
  patch: range("Local repainted pieces", 0.09),
  aging: range("Concrete weathering", 0.2),
  neglect: range("Disuse · missing secondary equipment", 0),
};
const schema = { ...frame, ...ties, ...decks, ...equipment, ...paint, ...exposure };
/** Complete metre-based settings after validation. No presentation tiers in the survey. */
export type TvTower = { readonly [K in keyof typeof schema]: (typeof schema)[K]["initial"] };
/** The prompt, inspection UI and sparse SDK assignments use the very same domains. */
export const fields: readonly GalleryField[] = Object.entries({
  "Frame and foundations": frame,
  "Trusses and access": ties,
  "Platforms and lantern": decks,
  "Antenna and signals": equipment,
  "Age, exposure and repairs": exposure,
  Palette: paint,
}).flatMap(([group, pins]) =>
  Object.entries<(typeof schema)[keyof TvTower]>(pins).map(([key, { initial, ...field }]) => ({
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
export function decodeTvTower(source: unknown): TvTower {
  if (!source || typeof source !== "object" || Array.isArray(source))
    throw new ContractFault("InvalidAsset", "/russia/tv-tower", "Expected a settings record");
  try {
    return Object.freeze(checkedGalleryValues({ fields }, { ...defaults, ...source })) as TvTower;
  } catch (error) {
    throw new ContractFault(
      "InvalidAsset",
      "/russia/tv-tower",
      error instanceof Error ? error.message : "Invalid settings",
    );
  }
}
