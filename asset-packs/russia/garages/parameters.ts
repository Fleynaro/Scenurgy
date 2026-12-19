import { interiorControl, occupiedRecipe } from "../interiors/controls";
import { checkedGalleryValues, type GalleryField } from "@scenurgy/asset-sdk";
import { ContractFault } from "@scenurgy/contracts";
import { choice, colour, count, m, range } from "../fields";

// The planner reads scalar controls without importing a builder, renderer,
// vehicle asset, or even Draft. A one-bay example uses the same coordinates.
const structure = {
  interior: interiorControl,
  bays: count("Independent bays", 5, 1, 12),
  width: m("Module pitch", 3.4, 2.9, 5.2),
  depth: m("Body depth", 6, 4.4, 9),
  height: m("Wall to eaves", 2.42, 2.15, 3.6),
  slab: m("Foundation above grade", 0.07, 0.04, 0.18),
  shell: choice("Wall stock", "steel", "brick", "concrete", "plaster"),
  seam: m("Air gap · 0 shares walls", 0.1, 0, 0.45),
  gauge: m("Wall thickness", 0.06, 0.04, 0.25),
  sidePitch: m("Vertical rib pitch", 0.24, 0.12, 0.6),
};
const canopy = {
  roof: choice("Roof section", "gable", "shed", "flat"),
  rise: m("Rise above eaves", 0.5, 0.12, 0.94),
  drift: range("Variation in roof rise", 0.41),
  verge: m("Front and rear overhang", 0.17, 0.04, 0.35),
  flues: range("Flue frequency", 0.21),
  vents: range("Vent frequency", 0.55),
};
const frontage = {
  clearWidth: m("Preferred clear entry", 2.96, 2.1, 4.4),
  clearHeight: m("Preferred gate height", 2.21, 1.9, 3.1),
  gate: choice("Gate relief", "pressed", "plate", "corrugated"),
  ribPitch: m("Gate rib pitch", 0.18, 0.11, 0.47),
  wickets: range("Inset pedestrian panel frequency", 0.35),
  number: count("First bay number · 0 disables", 13, 0, 988),
  pull: range("Gate travel", 0.98, 0.55, 1),
};
const condition = {
  rust: range("Oxidised steel", 0.46),
  grime: range("Surface dirt", 0.31),
  scatter: range("Replacement paint frequency", 0.67),
  repairs: range("Welded patches", 0.24),
  fading: range("Sun-bleached pigment", 0.24),
};
const palette = {
  wallColour: colour("Enclosure", 0x76655f),
  roofColour: colour("Roof sheets", 0x554d47),
  gateColour: colour("Gate enamel", 0x813a30),
  repairColour: colour("Repainted bay", 0x89969b),
  accentColour: colour("Alternate enamel", 0x523732),
  trimColour: colour("Steel angles", 0x403a36),
};
const groups = {
  "Building system": structure,
  "Roof and ventilation": canopy,
  "Doors and hardware": frontage,
  Condition: condition,
  Pigments: palette,
};
const schema = { ...structure, ...canopy, ...frontage, ...condition, ...palette };
/** A validated, complete architectural description, independent of seed and LOD. */
type Pins = { readonly [K in keyof typeof schema]: (typeof schema)[K]["initial"] };
export type Garage = Omit<Pins, "interior"> & { readonly interior?: boolean };
export const fields: readonly GalleryField[] = Object.entries(groups).flatMap(([group, pins]) =>
  Object.entries<(typeof schema)[keyof Garage]>(pins).map(([key, { initial, ...field }]) => ({
    ...field,
    key,
    group,
    help:
      "Default: " +
      ("display" in field ? "#" + Number(initial).toString(16).padStart(6, "0") : String(initial)),
  })),
);
const defaults = Object.fromEntries(Object.entries(schema).map(([k, v]) => [k, v.initial]));
/** @param input - Complete or sparse architectural pins, not viewer controls.
 * @returns A frozen recipe on the declared grid. Extra fields are rejected. */
export function decodeGarage(input: unknown): Garage {
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw new ContractFault("InvalidAsset", "/russia/garages", "Expected garage controls");
  try {
    return occupiedRecipe(checkedGalleryValues({ fields }, { ...defaults, ...input }) as Pins);
  } catch (error) {
    throw new ContractFault(
      "InvalidAsset",
      "/russia/garages",
      error instanceof Error ? error.message : "Invalid garage controls",
    );
  }
}

/** @param p - Decoded dimensions, in metres. @returns A conservative closed envelope
 * centred in plan, foundation on y=0, with approaches toward +Z. A zero seam uses
 * one structural wall at each shared boundary. Preserve enough pier at either
 * end to carry the hinges, even when the authored opening exceeds its bay. */
export function garagePlan(p: Garage) {
  const pitch = p.width,
    bay = pitch - p.seam,
    span = p.bays * pitch - p.seam;
  const clear = Math.min(p.clearWidth, bay - 2 * p.gauge - 0.16);
  const gateHeight = Math.min(p.clearHeight, p.height - p.slab - (p.interior ? 0.07 : 0.12));
  const width = span + 0.1,
    depth = p.depth + 2 * Math.max(0.23, p.verge + 0.075);
  // An open leaf can extend nearly half the clear width past the
  // lintel. Enclose its swing on the positive side in the centred bound.
  const swept = p.interior ? Math.max(depth, p.depth + clear + 0.32) : depth;
  const rise = p.roof === "flat" ? 0 : p.rise;
  const height = p.height + rise * (1 + p.verge / p.depth) + 0.14 + (p.flues > 0 ? 0.61 : 0);
  return {
    width,
    depth: swept,
    height,
    bay,
    span,
    clear,
    gateHeight,
    bounds: { min: [-width / 2, 0, -swept / 2], max: [width / 2, height, swept / 2] } as const,
    entries: Array.from({ length: p.bays }, (_, i) => ({
      x: (i - (p.bays - 1) / 2) * pitch,
      z: p.depth / 2,
      width: clear,
      pullout: 5.5,
    })),
  };
}

/** @param seed - Stable unsigned parcel key. @param salt - Independent channel.
 * @returns Fraction in [0,1); changing gate colour must not redraw the district. */
function roll(seed: number, salt: number) {
  let h = (seed ^ salt) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** @param context - Valid site key, prosperity (0…1), optional whole row count.
 * @returns Native, fully editable pins. Cost biases the amount of upkeep and
 * the chance of a masonry block, never forces a condition or chooses a site. */
export function garagePins(context: { seed: number; cost: number; bays?: number }): Garage {
  const { seed, cost, bays = 1 } = context;
  if (
    !Number.isInteger(seed) ||
    seed < 0 ||
    seed > 0xffffffff ||
    !Number.isFinite(cost) ||
    cost < 0 ||
    cost > 1
  )
    throw RangeError("Expected uint32 garage seed and unit cost");
  const r = (salt: number) => roll(seed, salt);
  const steel = r(4) < 0.79 - 0.55 * cost,
    blue = r(7) < 0.39;
  const exposure = Math.round((0.17 + 0.45 * (1 - cost) + 0.35 * r(5)) * 100) / 100;
  return decodeGarage({
    bays,
    width: 3.2 + Math.round(40 * r(3)) / 100,
    depth: 5.65 + Math.round(90 * r(1)) / 100,
    shell: steel ? "steel" : r(6) < 0.58 ? "brick" : r(2) < 0.45 ? "concrete" : "plaster",
    gauge: steel ? 0.06 : 0.2,
    seam: steel ? 0.09 : 0,
    roof: steel && r(8) < 0.81 ? "gable" : r(17) < 0.75 ? "shed" : "flat",
    rise: steel ? 0.31 + Math.round(r(10) * 36) / 100 : 0.21,
    gate: r(24) < 0.51 ? "plate" : r(12) < 0.63 ? "pressed" : "corrugated",
    wallColour: steel ? (blue ? 0x717f8a : 0x734137) : r(9) < 0.68 ? 0xc4b9a1 : 0x976f52,
    gateColour: blue ? 0x596f7c : 0x733d35,
    repairColour: r(19) < 0.5 ? 0xa8ada8 : 0x857342,
    accentColour: r(27) < 0.5 ? 0x454f4c : 0x572f29,
    scatter: blue ? 0.16 : 0.63,
    number: bays > 1 ? 1 + Math.floor(88 * r(21)) : 0,
    rust: exposure,
    grime: Math.round(93 * exposure) / 100,
    repairs: Math.round(57 * exposure) / 100,
    flues: steel ? 0.17 : 0.34,
  });
}
