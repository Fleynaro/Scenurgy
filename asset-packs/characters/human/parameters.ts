import {
  speciesDefaults as base,
  neutralWardrobe,
  speciesPalette as pigments,
  speciesParameters as legacy,
  resolveSpecies as heritage,
  fields as bodyFields,
  mixFields,
  type Species as Channels,
} from "@scenurgy/characters-deprecated-pack/appearance";
import { ContractFault } from "@scenurgy/contracts";
import type { GalleryField } from "@scenurgy/asset-sdk";

export { headHeight, operation, outputType, key, speciesIds, profiles, speciesOperation, speciesOutput, mixDefaults, mixFields } from "@scenurgy/characters-deprecated-pack/appearance";

/** These are the names in the CC0 Ara blend lattice, *not* inferred
 * attributes. They affect the morph basis only. Human pigment, costume,
 * sex and fictional profile weights are completely independent. */
// 0.25 is exactly representable and a hundredth step. Each normalized
// contribution is exactly 1/3 in floating point (as in all-zero fallback).
const blend = { african: 0.25, asian: 0.25, caucasian: 0.25 };
/** @param input - The historical appearance schema includes fabricated
 * clothes. New body recipes do not. The only entry point for clothing is
 * an independent source-backed article with its own validated controls. */
function anatomyOnly(input:Channels) {
  return Object.fromEntries(Object.entries(input).filter(([key])=>!Object.hasOwn(neutralWardrobe,key))) as Omit<Channels,keyof typeof neutralWardrobe>;
}
export const defaults = { ...anatomyOnly(base), ...blend };
export type Human = Readonly<typeof defaults>;
export type Species = Human;
export const speciesDefaults = defaults;
export const fields: readonly GalleryField[] = [
  ...bodyFields.filter(field=>!Object.hasOwn(neutralWardrobe,field.key)),
  ...Object.keys(blend).map((key): GalleryField => ({
    key, label: key[0]?.toUpperCase() + key.slice(1),
    help: "Ara morph weight, normalized with the other two. All zero means an equal mix.",
    kind:"range", group: "Ara · head and frame", min: 0, max: 1, step: 0.01,
  })),
  ...mixFields,
];

/** @param input - Sparse settings or an entire stored, unscaled recipe.
 * @returns One strict set of controls accepted by all current entrances. */
export function parameters(input: unknown): Human {
  if (typeof input !== "object" || !input || Array.isArray(input))
    throw new ContractFault("InvalidAsset","/characters","Expected a parameter record");
  const weights = {...blend};
  const channels = Object.create(null) as Record<string, unknown>;
  for (const [key, value] of Object.entries(input)) {
    if(Object.hasOwn(neutralWardrobe,key))
      throw new ContractFault("InvalidAsset","/characters/"+key,"Select a source wardrobe provider, not a body costume");
    if (!Object.hasOwn(blend,key)) channels[key] = value;
    else {
      if (typeof value!=="number" || !Number.isFinite(value) || value<0 || value>1)
        throw new ContractFault("InvalidAsset","/characters/"+key,"Expected a unit morph weight");
      Reflect.set(weights,key,value);
    }
  }
  return { ...anatomyOnly(legacy(channels)), ...weights };
}

/** @param input - Validated raw pins. Resolve once, *before* anchors,
 * body rig or a wearable measures the actor, never after skinning. */
export function resolveSpecies(input: Human) {
  const {african, asian, caucasian, ...controls} = input;
  const checked: Channels = {...controls,...neutralWardrobe};
  return { ...heritage(checked), african, asian, caucasian };
}
export const speciesParameters = parameters;
export type Measurements = ReturnType<typeof resolveSpecies>;

/** @param input - Non-clothing controls. @param level - Body LOD.
 * Shared pigmentation logic consumes a neutral registration, never an
 * installed garment or saved wardrobe slot from a deprecated character. */
export function palette(input:Human,level=0){
 return pigments({...input,...neutralWardrobe},level);
}
export const speciesPalette=palette;
