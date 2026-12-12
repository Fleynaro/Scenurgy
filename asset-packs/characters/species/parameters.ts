import type { GalleryField } from "@scenurgy/asset-sdk";
import { ContractFault } from "@scenurgy/contracts";
import { defaults, key, parameters, type Human } from "../human/parameters";
import { anatomy, profiles, speciesIds, type Profile, type SpeciesId } from "./profiles";
import { morphology, traitLabels, type Traits } from "./traits";

export const speciesOperation = key("species");
export const speciesOutput = key("Humanoid");

const channels = Object.keys(traitLabels) as (keyof Traits)[];
/** @param keys - Closed, unique set of recipe fields.
 * @param value - Initial value shared by the entire group.
 * @returns A complete keyed vector. The assertion only recovers the key
 * union erased by fromEntries. No names come from an untrusted request. */
function vector<K extends string>(keys: readonly K[], value: number) {
  return Object.fromEntries(keys.map((k) => [k, value])) as Record<K, number>;
}

/** Weights are zero by default. A trim rests at 0.5 so both suppression
 * and addition are possible, including features absent from all parents. */
export const mixDefaults = {
  ...vector(speciesIds, 0),
  ...vector(channels, 0.5),
  bodyBlend: 1,
  paletteBlend: 1,
};
export const speciesDefaults = { ...defaults, ...mixDefaults };
/** Only raw controls enter the durable appearance. Discrete selections
 * (for example glove cut) are never interpolated or replaced by a profile. */
export type Species = Readonly<typeof speciesDefaults>;

/** @param group - Gallery section. @param name - Stable recipe field.
 * @param label - Display caption. @param help - Domain interpretation.
 * @returns A unit slider. Workers accept values between editor ticks. */
function slider(
  group: string,
  name: keyof typeof mixDefaults,
  label: string,
  help: string,
): GalleryField {
  return { key: name, label, help, group, kind: "range", min: 0, max: 1, step: 0.01 };
}

/** Shared UI metadata for the model inspector and prompt translator. */
export const mixFields: readonly GalleryField[] = [
  ...speciesIds.map((id) =>
    slider(
      "Species mix",
      id,
      profiles[id].label,
      profiles[id].description + " Unused weight stays human. Totals over one are normalized.",
    ),
  ),
  slider(
    "Inheritance",
    "bodyBlend",
    "Proportion influence",
    "Zero preserves manual stature and proportions. Appendages stay editable.",
  ),
  slider(
    "Inheritance",
    "paletteBlend",
    "Pigment influence",
    "Zero uses your manual skin, iris, lip and brow colours.",
  ),
  ...channels.map((id) =>
    slider(
      "Trait tuning",
      id,
      traitLabels[id],
      "0 removes, 0.5 inherits the mix, 1 grows the full feature.",
    ),
  ),
];

/** @param input - Sparse public request or a complete restored assignment.
 * @returns Fresh raw controls. Partition exactly once so misspellings,
 * forged prototype names and invalid wardrobe selections fail in the same
 * strict decoder used by the original provider. */
export function speciesParameters(input: unknown): Species {
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw new ContractFault("InvalidAsset", "/characters/species", "Expected a parameter record");
  const mix = { ...mixDefaults };
  const base: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
  for (const name of Object.keys(input)) {
    const value: unknown = Reflect.get(input, name);
    if (!Object.hasOwn(mix, name)) {
      base[name] = value;
      continue;
    }
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 1)
      throw new ContractFault(
        "InvalidAsset",
        "/characters/species/" + name,
        "Expected a finite weight from zero to one",
      );
    Reflect.set(mix, name, value);
  }
  return { ...parameters(base), ...mix };
}

/** @param x - Current normalized slider. @param delta - Signed fraction
 * of remaining travel. @returns A bounded slider with both endpoints still
 * accessible. Mixing opposite preferences cancels before this nonlinear step. */
function adjust(x: number, delta: number) {
  return delta >= 0 ? x + (1 - x) * Math.min(1, delta) : x * (1 + Math.max(-1, delta));
}

/** @param rgb - Original sRGB8 swatch. @param dyes - Weighted replacement
 * pigments, with total coverage at most one. @returns Channel-wise artist
 * palette blend rounded only once, independent of display illumination. */
export function dye(rgb: number, ...dyes: readonly (readonly [number, number])[]): number {
  let result = 0;
  for (const bit of [0, 8, 16]) {
    const base = (rgb >> bit) & 255;
    const value = dyes.reduce((v, [target, w]) => v + w * (((target >> bit) & 255) - base), base);
    result |= Math.round(value) << bit;
  }
  return result;
}

/** @param p - Complete validated parameters.
 * @returns One sculpt consumed by skin, clothing, joints, ports, attachments
 * and animation. Compute in catalog order, never JSON insertion order. A
 * single 0.2 means 80% human. Two 0.8s mean equal parents. Neither case
 * requires a discrete winner or creating multiple coincident body meshes. */
export function resolveSpecies(p: Species) {
  const total = speciesIds.reduce((sum, id) => sum + p[id], 0);
  const parents = speciesIds
    .filter((id) => p[id] > 0)
    .map((id: SpeciesId): [Profile, number] => [profiles[id], p[id] / Math.max(1, total)]);
  const traits = vector(channels, 0);
  for (const k of channels) {
    const inherited = parents.reduce((sum, [row, w]) => sum + w * (row.traits[k] ?? 0), 0);
    // Let an artist keep a precisely chosen human reach and shoulder fit
    // while retaining the creature's muzzle, ears and other appendages.
    const frame = k === "longArms" || k === "longNeck" || k === "broadFrame";
    traits[k] = adjust(Math.min(1, inherited) * (frame ? p.bodyBlend : 1), 2 * p[k] - 1);
  }
  // Copy just the base fields. In particular, "tail" on the raw input is
  // a trim, whereas the same key on the resolved vector is physical growth.
  const base = { ...defaults };
  for (const k of Object.keys(defaults) as (keyof Human)[]) Reflect.set(base, k, p[k]);
  for (const k of anatomy) {
    const delta = parents.reduce((sum, [row, w]) => sum + w * (row.shape[k] ?? 0), 0);
    base[k] = adjust(p[k], p.bodyBlend * delta);
  }
  // Scale the entire frame before sampling any landmark. Multiplying the
  // finished mesh would leave joint centres and contact ports behind.
  base.height =
    p.height * (1 + p.bodyBlend * parents.reduce((sum, [row, w]) => sum + w * (row.scale - 1), 0));
  const pigment = Math.min(1, total) * p.paletteBlend;
  base.skinColor = dye(
    p.skinColor,
    ...parents.map(([row, w]) => [row.colors[0], w * p.paletteBlend] as const),
  );
  base.eyeColor = dye(
    p.eyeColor,
    ...parents.map(([row, w]) => [row.colors[1], w * p.paletteBlend] as const),
  );
  // Carry local hue into the lips and brow roots to avoid a fixed red mouth
  // on a blue or green head. The user can always restore manual swatches.
  base.lipColor = dye(p.lipColor, [dye(base.skinColor, [0x46182a, 0.29]), 0.93 * pigment]);
  base.browColor = dye(p.browColor, [dye(base.skinColor, [0x171520, 0.64]), 0.72 * pigment]);
  return { ...base, [morphology]: traits };
}
