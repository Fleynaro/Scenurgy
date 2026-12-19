import { checkedGalleryValues, type GalleryField } from "@scenurgy/asset-sdk";
import { ContractFault } from "@scenurgy/contracts";
import { interiorControl, occupiedRecipe } from "../interiors/controls";
import { colour, count, m, range, windowUse } from "../fields";

// Dimensions refer to finished massing, not to a particular tower name.
const plan = {
  interior: interiorControl,
  height: m("Height including podium and crown", 255, 45, 450, 1),
  floors: count("Tower floor bands", 54, 8, 105),
  width: m("Typical floor width", 47, 18, 90, 1),
  depth: m("Typical floor depth", 47, 18, 90, 1),
  towers: count("Shafts on one podium", 1, 1, 3),
  gap: m("Shaft clear spacing", 9, 0, 42, 1),
  stagger: m("Companion setback", 4, -36, 36, 1),
  secondary: range("Second shaft height fraction", 0.8, 0.3, 1, 0.001),
  tertiary: range("Third shaft height fraction", 0.55, 0.25, 1, 0.001),
  secondaryFloors: count("Second floor bands (0 auto)", 0, 0, 105),
  tertiaryFloors: count("Third floor bands (0 auto)", 0, 0, 105),
  companion: range("Companion plan scale", 0.85, 0.5, 1.15),
  mirror: count("Mirror alternating shafts", 0, 0, 1),
  podium: m("Podium height", 12, 4, 26, 0.5),
  projection: m("Plaza extension", 9, 2, 30, 0.5),
  lobby: count("Retail and lobby levels", 2, 1, 6),
  canopy: m("Entrance canopy projection", 4, 0.5, 8, 0.5),
};
const envelope = {
  roundness: range("Rounded corner / half span", 0.035, 0.01, 0.98, 0.005),
  pinch: range("Back narrowing", 0, 0, 0.65),
  twist: range("Continuous rotation", -153, -240, 240, 1, "°"),
  taper: range("Narrowing at the crown", 0.04, 0, 0.58),
  waist: range("Mid-height bulge", 0.02, -0.22, 0.23),
  tiers: count("Independent vertical blocks", 1, 1, 7),
  deckBias: range("Concentrate steps toward roof", 0, -0.7, 0.7),
  setback: range("Stepped contraction", 0, 0, 0.5),
  bias: range("Keep one edge aligned", 0, -1, 1),
  shift: range("Alternating lateral displacement", 0, 0, 0.22),
  rock: range("Alternating block angle", 0, 0, 18, 1, "°"),
};
const crown = {
  slope: range("Roof descent across span", 0.02, -0.28, 0.28),
  repeatSlope: range("Transfer roof fall to shoulders", 0),
  crown: m("Crown above roof", 8, 0, 28, 0.5),
  bow: range("Crown bow", 0.87),
  service: range("Roof plant footprint", 0.24, 0, 0.6),
  antenna: m("Antenna above plant", 0, 0, 30, 1),
  oval: range("Elliptic bay / front span", 0, 0, 0.95),
  ovalHeight: range("Bay / wall height", 0.87, 0.4, 0.98),
  ribs: count("Atrium cross ties", 3, 0, 9),
};
const facade = {
  bay: m("Nominal curtain module", 3.4, 1.5, 8, 0.1),
  spandrel: range("Insulated spandrel fraction", 0.2, 0.08, 0.55),
  seam: m("Mullion face", 0.1, 0.04, 0.36, 0.01),
  ribbon: range("Continuous corner ribbons", 0.045, 0, 0.23, 0.005),
  striped: range("Alternate face stripe width", 0.25, 0, 0.36),
  diagonal: m("Shoulder diagonal width", 0, 0, 3, 0.1),
  rake: range("Diagonal descent / block", 0.44, 0.1, 0.84),
  belt: count("Mechanical belt period", 0, 0, 30),
  beltHeight: range("Mechanical band / storey", 0.7, 0.2, 1),
  clearShare: range("Vision units / coated tower glass", 0),
  use: windowUse("Behind the glazing", "office"),
};
const finish = {
  glassColour: colour("Vision glass", 0x47849d),
  panelColour: colour("Spandrel enamel", 0x244361),
  alloy: colour("Mullion alloy", 0x90aab6),
  edging: colour("Edge paint", 0xe9e8e3),
  base: colour("Podium cladding", 0x717a82),
  glassHaze: range("Glazing haze", 0.04),
  variation: range("Glass lot variation", 0.21, 0, 0.55),
  gloss: range("Reflective coating", 0.75),
  grime: range("Surface wear", 0.06),
};

const schema = { ...plan, ...envelope, ...crown, ...facade, ...finish };
/** Complete survey dimensions and fabrication options. Only the Gallery knows preset names. */
type Pins = { readonly [K in keyof typeof schema]: (typeof schema)[K]["initial"] };
export type Skyscrapers = Omit<Pins, "interior"> & { readonly interior?: boolean };
/** Supply a single schema to the pack, Models, and the generated reference table. */
export const fields: readonly GalleryField[] = Object.entries({
  "Complex and podium": plan,
  "Floor plate": envelope,
  "Crown and atrium": crown,
  "Curtain wall": facade,
  "Material and weathering": finish,
}).flatMap(([group, pins]) =>
  Object.entries<(typeof schema)[keyof Skyscrapers]>(pins).map(([key, { initial, ...field }]) => ({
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
export function decodeSkyscrapers(source: unknown): Skyscrapers {
  if (!source || typeof source !== "object" || Array.isArray(source))
    throw new ContractFault("InvalidAsset", "/skyscrapers", "Expected skyscrapers controls");
  try {
    return occupiedRecipe(checkedGalleryValues({ fields }, { ...defaults, ...source }) as Pins);
  } catch (error) {
    throw new ContractFault(
      "InvalidAsset",
      "/skyscrapers",
      error instanceof Error ? error.message : "Invalid setting",
    );
  }
}
