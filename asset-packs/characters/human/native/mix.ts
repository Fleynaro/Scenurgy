import { ContractFault } from "@scenurgy/contracts";
import { mixDefaults, mixFields, speciesParameters } from "../../species/parameters";

// Only advertise complete profiles whose required features are registered to
// this cage. A reptilian muzzle or paired feline pads requires more than
// a new dye and should remain on the separate, fully featured Species card.
export const nativeParents = [
  "highElf",
  "ashElf",
  "woodElf",
  "orc",
  "grey",
  "stonekin",
  "tideborn",
  "suncrest",
  "nightborne",
  "orchid",
  "pearl",
  "ironCrown",
  "mossling",
  "emberkin",
  "reef",
  "abyssal",
  "mantid",
  "frostGiant",
  "boar",
  "cobalt",
  "nightwing",
  "kelp",
] as const;

const supported = new Set<string>([
  ...nativeParents,
  "tail",
  "tailFin",
  "dorsal",
  "claws",
  "fur",
  "scales",
  "barbels",
  "tendrils",
  "horns",
  "antennae",
  "crest",
  "spikes",
  "stripes",
  "finEars",
  "bodyBlend",
  "paletteBlend",
  "pointedEars",
  "muzzle",
  "brow",
  "largeEyes",
  "slit",
  "cranium",
  "spots",
  "tusks",
  "broadFrame",
  "longArms",
  "longNeck",
]);

/** Use the very same wire keys, neutral trims and inheritance semantics as Species. */
export const nativeFields = mixFields.filter((field) => supported.has(field.key));

/** @param input - Raw sliders, not a resolved head or a preset label.
 * @returns Strict Species recipe without unsupported latent instructions. */
export function nativeInput(input: unknown) {
  const raw = speciesParameters(input);
  for (const key of Object.keys(mixDefaults) as (keyof typeof mixDefaults)[]) {
    if (raw[key] !== mixDefaults[key] && !supported.has(key))
      throw new ContractFault(
        "InvalidAsset",
        "/characters/human-native/" + key,
        "Unsupported Studio specialization",
      );
  }
  return raw;
}
