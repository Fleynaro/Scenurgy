import { linkAssetProvider } from "@scenurgy/asset-sdk";
import type { InstalledProvider } from "@scenurgy/asset-sdk";
import type { PackPin } from "@scenurgy/contracts";
import { ArclightBuilder, decodeArclightRecipe } from "./cruiser/builder";
import { arclightDesign, starKey } from "./cruiser/identity";
import { provider, venator } from "./worker-assets";
import { decodeArclightParameters } from "./cruiser/parameters";
import { VenatorBuilder, decodeVenatorRecipe } from "./venator/builder";
import { decodeVenatorParameters, venatorDesign } from "./venator/parameters";
export { starWarsSetting, starWarsManifest, starWarsManifest1_0 } from "./worker-assets";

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

export { ArclightBuilder, arclightDesign, decodeArclightParameters, decodeArclightRecipe, starKey };
export type { ArclightRecipe } from "./cruiser/builder";
export type { ArclightParameters } from "./cruiser/parameters";
export { VenatorBuilder, venatorDesign, decodeVenatorParameters, decodeVenatorRecipe };
export { defaults as venatorDefaults } from "./venator/parameters";
export type { VenatorRecipe } from "./venator/builder";
export type { VenatorParameters } from "./venator/parameters";
