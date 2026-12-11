import { linkAssetProvider } from "@scenurgy/asset-sdk";
import type { InstalledProvider } from "@scenurgy/asset-sdk";
import type { PackPin } from "@scenurgy/contracts";
import { ArclightBuilder, decodeArclightRecipe } from "./cruiser/builder";
import { arclightDesign, starKey } from "./cruiser/identity";
import { falcon, provider, providence, venator } from "./worker-assets";
import { decodeArclightParameters } from "./cruiser/parameters";
import { HandBuilder, decodeHandRecipe } from "./invisible-hand/builder";
import { decodeHandParameters, providenceDesign } from "./invisible-hand/parameters";
import { FalconBuilder, decodeFalconRecipe } from "./millennium-falcon/builder";
import { decodeFalconParameters, falconDesign } from "./millennium-falcon/parameters";
import { VenatorBuilder, decodeVenatorRecipe } from "./venator/builder";
import { decodeVenatorParameters, venatorDesign } from "./venator/parameters";
export {
  invisibleHand,
  millenniumFalcon,
  starWarsSetting,
  starWarsManifest,
  starWarsManifest1_0,
  starWarsManifest1_1,
  starWarsManifest1_2,
} from "./worker-assets";

/** @param pin - Host-verified edition of this pack. @returns Its worker-local, codec-checked cruiser operation. */
export function linkArclight(pin: PackPin): InstalledProvider {
  return linkAssetProvider({
    pin,
    id: provider,
    params: decodeArclightParameters,
    prepared: decodeArclightRecipe,
    create: () => new ArclightBuilder(pin.digest),
  });
}

/** @param pin - Host-verified catalog pin. @returns The worker-local Venator operation and its codecs. */
export function linkVenator(pin: PackPin): InstalledProvider {
  return linkAssetProvider({
    pin,
    id: venator,
    params: decodeVenatorParameters,
    prepared: decodeVenatorRecipe,
    create: () => new VenatorBuilder(pin.digest),
  });
}

/** @param pin - Host-verified catalog pin. @returns The worker's Providence-class operation and recipe codecs. */
export function linkProvidence(pin: PackPin): InstalledProvider {
  return linkAssetProvider({
    pin,
    id: providence,
    params: decodeHandParameters,
    prepared: decodeHandRecipe,
    create: () => new HandBuilder(pin.digest),
  });
}

/** @param pin - Host-verified catalog pin. @returns The worker-local YT-1300 operation and recipe codecs. */
export function linkFalcon(pin: PackPin): InstalledProvider {
  return linkAssetProvider({
    pin,
    id: falcon,
    params: decodeFalconParameters,
    prepared: decodeFalconRecipe,
    create: () => new FalconBuilder(pin.digest),
  });
}

export { ArclightBuilder, arclightDesign, decodeArclightParameters, decodeArclightRecipe, starKey };
export type { ArclightRecipe } from "./cruiser/builder";
export type { ArclightParameters } from "./cruiser/parameters";
export { VenatorBuilder, venatorDesign, decodeVenatorParameters, decodeVenatorRecipe };
export { defaults as venatorDefaults } from "./venator/parameters";
export type { VenatorRecipe } from "./venator/builder";
export type { VenatorParameters } from "./venator/parameters";
export { HandBuilder, providenceDesign, decodeHandParameters, decodeHandRecipe };
export { defaults as handDefaults } from "./invisible-hand/parameters";
export type { HandRecipe } from "./invisible-hand/builder";
export type { HandParameters } from "./invisible-hand/parameters";
export { FalconBuilder, falconDesign, decodeFalconParameters, decodeFalconRecipe };
export { defaults as falconDefaults } from "./millennium-falcon/parameters";
export type { FalconRecipe } from "./millennium-falcon/builder";
export type { FalconParameters } from "./millennium-falcon/parameters";
