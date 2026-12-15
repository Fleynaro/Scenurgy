import type { GalleryField } from "@scenurgy/asset-sdk";
import { ContractFault } from "@scenurgy/contracts";

/** One bounded physical or artistic degree of freedom. The editor exposes a practical
 * snapping interval. Direct API users can still request exact continuous values.
 * @param label - Human-readable quantity.
 * @param initial - Omitted assignment resolved before sealing a recipe.
 * @param min - Inclusive lower limit.
 * @param max - Inclusive upper limit.
 * @param step - Inspector resolution. One denotes a discrete count or packed colour.
 * @param unit - Physical unit, omitted for dimensionless controls.
 * @returns A reusable slider declaration and its typed default.
 */
function range(label: string, initial: number, min = 0, max = 1, step = 0.01, unit = "") {
  return { kind: "range", label, initial, min, max, step, unit } as const;
}

/** @param label - Palette role. @param rgb - Opaque sRGB8.
 * @returns An editable swatch with integral channels, independent of the surface substance. */
function colour(label: string, rgb: number) {
  return { ...range(label, rgb, 0, 0xffffff, 1), display: "color" } as const;
}

/** @param label - Physical choice. @param values - Nonempty vocabulary, default first.
 * @returns A single source of truth for the wire union and the inspector's option labels. */
function choice<const T extends string>(label: string, ...values: [T, ...T[]]) {
  return {
    kind: "select",
    label,
    initial: values[0],
    options: values.map((value) => ({
      value,
      label: value.charAt(0).toUpperCase() + value.slice(1),
    })),
  } as const;
}

/** @param label - Property name. @param initial - Default state.
 * @returns A strictly boolean switch. String lookalikes are never admitted. */
function toggle(label: string, initial: boolean) {
  return { kind: "toggle", label, initial } as const;
}

// The 9 m minimum leaves a full-depth stair landing, two usable room banks
// and a circulation spine even for the tallest storey and widest partitions.
// The upper bounds keep the maximum number of repeated bays and flights finite.
const dimensions = {
  width: range("Frontage", 12, 9, 20, 0.1, "m"),
  depth: range("Depth", 10, 9, 18, 0.1, "m"),
  floors: range("Storeys", 2, 1, 8, 1),
  storeyHeight: range("Floor to floor", 3.2, 2.8, 4, 0.05, "m"),
  plinth: range("Foundation height", 0.36, 0, 0.72, 0.01, "m"),
  abandonment: range("Abandonment", 0),
  unfinished: range("Unfinished structure", 0),
};
// Intensities are independent. A historical construction can have modern
// glazing and a technical lighting circuit without losing all its joinery.
const styles = {
  modern: range("Modern", 0),
  scifi: range("Science fiction", 0),
  medieval: range("Medieval", 0),
  gothic: range("Gothic", 0),
  russian: range("Russian vernacular", 0),
  alpine: range("Alpine", 0),
  mediterranean: range("Mediterranean", 0),
  classical: range("Classical", 0),
  japanese: range("Japanese", 0),
  industrial: range("Industrial", 0),
};
const exterior = {
  cladding: choice("Wall cladding", "auto", "plaster", "wood", "brick", "stone", "metal"),
  glazing: range("Window size", 0.5),
  rhythm: range("Window density", 0.5),
  shutters: range("Shutters", 0),
  ornament: range("Ornament", 0.65),
  doorWidth: range("Entrance width", 1.2, 1, 1.6, 0.05, "m"),
};
const crown = {
  roof: choice("Roof form", "auto", "flat", "gable", "hip"),
  pitch: range("Steepness", 0.5),
  overhang: range("Eaves projection", 0.55, 0.2, 1.2, 0.05, "m"),
  chimney: range("Chimney", 0.65),
  dormer: range("Dormer", 0.65),
};
const additions = {
  annex: choice("Side wing", "none", "garage", "studio", "carport"),
  annexSide: choice("Wing position", "left", "right"),
  annexWidth: range("Wing width", 4.2, 3.2, 7, 0.1, "m"),
  annexDepth: range("Fraction of house depth", 0.65, 0.45, 1),
  annexPitch: range("Lean-to slope", 0.3),
  porch: range("Porch projection", 0.6),
  balcony: range("First balcony", 0.55),
  terraceWidth: range("Terrace span", 0.48),
  railDensity: range("Railing density", 0.5),
};
const layout = {
  interior: toggle("Build empty rooms (Near)", true),
  roomsPerFloor: range("Rooms per storey", 4, 1, 6, 1),
  hallWidth: range("Minimum hall width", 1.5, 1.2, 2, 0.05, "m"),
  partitionThickness: range("Partition thickness", 0.12, 0.09, 0.18, 0.01, "m"),
  openingWidth: range("Room doorway", 1, 0.85, 1.2, 0.05, "m"),
  roomBias: range("Room size bias", 0, -1, 1),
  stairSide: choice("Stair side", "right", "left"),
  stairFinish: choice("Stair finish", "wood", "stone", "tile"),
};
const palette = {
  customColours: toggle("Override style colours", false),
  wallColour: colour("Walls", 0xeadcc1),
  roofColour: colour("Roof", 0x65463a),
  trimColour: colour("Window trim", 0xf4edd9),
  beamColour: colour("Joinery", 0x583628),
  accentColour: colour("Accent", 0x2c6966),
};

/** Data-only schema. This pack owns the vocabulary, never the engine or the example names. */
const schema = {
  ...dimensions,
  ...styles,
  ...exterior,
  ...crown,
  ...additions,
  ...layout,
  ...palette,
};
/** Complete, immutable input to every stage. Units and inclusive domains live above. */
export type House = { readonly [K in keyof typeof schema]: (typeof schema)[K]["initial"] };

/** @param source - Sparse admitted assignments, or complete detached data on restore.
 * @returns Complete scalar assignments in a stable order. Reject extras before applying defaults
 * so misspelled pins and out-of-domain hard requests cannot silently disappear. */
export function decodeHouse(source: unknown): House {
  if (
    !source ||
    typeof source !== "object" ||
    Array.isArray(source) ||
    Object.keys(source).some((k) => !Object.hasOwn(schema, k))
  )
    throw new ContractFault(
      "InvalidAsset",
      "/house",
      "Expected a house parameter record with known keys",
    );
  const values: Record<string, number | string | boolean> = {};
  for (const [key, field] of Object.entries(schema)) {
    const v: unknown = Object.hasOwn(source, key) ? Reflect.get(source, key) : field.initial;
    if (
      field.kind === "range" &&
      typeof v === "number" &&
      Number.isFinite(v) &&
      v >= field.min &&
      v <= field.max &&
      (field.step !== 1 || Number.isSafeInteger(v))
    )
      values[key] = v;
    else if (field.kind === "toggle" && typeof v === "boolean") values[key] = v;
    else if (
      field.kind === "select" &&
      typeof v === "string" &&
      field.options.some((o) => o.value === v)
    )
      values[key] = v;
    else
      throw new ContractFault(
        "InvalidAsset",
        "/house/" + key,
        "Outside the residential construction domain",
      );
  }
  // Each key was checked against its own discriminated declaration in the loop.
  return Object.freeze(values) as House;
}
/** Neutral two-storey reference. Presets are separate, optional parameter assignments. */
export const defaults = decodeHouse({});
/** Inspector and prompt translator receive the same domains as the worker decoder. */
export const houseFields: readonly GalleryField[] = Object.entries({
  Building: dimensions,
  "Style mix": styles,
  Facade: exterior,
  Roof: crown,
  Extensions: additions,
  Interior: layout,
  Colours: palette,
}).flatMap(([group, controls]) =>
  Object.entries<(typeof schema)[keyof House]>(controls).map(([key, definition]) => {
    const { initial, ...field } = definition;
    return { ...field, key, group, help: "Default " + String(initial) };
  }),
);
