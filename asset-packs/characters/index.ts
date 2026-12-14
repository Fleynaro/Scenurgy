import { linkAssetProvider, type InstalledProvider } from "@scenurgy/asset-sdk";
import type { PackPin } from "@scenurgy/contracts";
import { HumanBuilder, decodeHuman } from "./human/builder";
import { operation, parameters } from "./human/parameters";

export { SpeciesBuilder, linkSpecies, decodeSpecies, type SpeciesRecipe } from "./species/builder";
export { speciesPalette } from "./species/materials";
export * from "./species";
export {
  charactersManifest,
  charactersManifest1_3,
  charactersManifest1_1,
  charactersManifest1_2Motion,
  charactersManifest1_2Species,
} from "./worker-assets";
export { charactersManifest as charactersManifest1_0 } from "./retained/worker-assets";
export { HumanBuilder, decodeHuman };
export type { HumanRecipe } from "./human/builder";
export {
  defaults,
  fields,
  parameters,
  operation,
  outputType,
  type Human,
} from "./human/parameters";
export { characterEyes } from "./human/head/apertures";
export { faceChannels } from "./human/motion";
export { palette } from "./human/materials";

/** @param pin - Verified worker edition. @returns A stateless provider with
 * separate decoders for sparse requests and fully specified replay inputs.
 * @param legacyRig - Restore the exact pre-motion layout for a retained pin.
 * @param studio - Installed anatomical edition; independent of joint palette. */
export function linkHuman(pin: PackPin, legacyRig = false, studio = !legacyRig): InstalledProvider {
  return linkAssetProvider({
    pin,
    id: operation,
    params: parameters,
    prepared: decodeHuman,
    create: () => new HumanBuilder(pin.digest, legacyRig, studio),
  });
}
