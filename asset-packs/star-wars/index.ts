import { linkAssetProvider } from "@scenurgy/asset-sdk";
import type { InstalledProvider } from "@scenurgy/asset-sdk";
import type { PackPin } from "@scenurgy/contracts";
import { ArclightBuilder, decodeArclightRecipe } from "./cruiser/builder";
import { arclightDesign, starKey } from "./cruiser/identity";
import { deathStarStation, falcon, provider, providence, venator } from "./worker-assets";
import { decodeArclightParameters } from "./cruiser/parameters";
import { DeathStarBuilder, decodeDeathStarRecipe } from "./death-star/builder";
import { decodeDeathStarParameters, deathStarDesign } from "./death-star/parameters";
import { HandBuilder, decodeHandRecipe } from "./invisible-hand/builder";
import { decodeHandParameters, providenceDesign } from "./invisible-hand/parameters";
import { LaatBuilder, decodeLaatRecipe } from "./laat/builder";
import { decodeLaatParameters, laatDesign, laatProvider } from "./laat/parameters";
import { FalconBuilder, decodeFalconRecipe } from "./millennium-falcon/builder";
import { decodeFalconParameters, falconDesign } from "./millennium-falcon/parameters";
import { MunificentBuilder, decodeMunificentRecipe } from "./munificent/builder";
import {
  decodeMunificentParameters,
  munificentDesign,
  munificentProvider,
} from "./munificent/parameters";
import { ImperialBuilder, decodeImperialRecipe } from "./star-destroyer/builder";
import {
  decodeImperialParameters,
  imperialDesign,
  imperialProvider,
} from "./star-destroyer/parameters";
import { VenatorBuilder, decodeVenatorRecipe } from "./venator/builder";
import { decodeVenatorParameters, venatorDesign } from "./venator/parameters";
export {
  deathStar,
  invisibleHand,
  millenniumFalcon,
  starWarsSetting,
  starWarsManifest,
  starWarsManifest1_0,
  starWarsManifest1_1,
  starWarsManifest1_2,
  starWarsManifest1_3,
  starWarsManifest1_4,
  starWarsManifest1_5,
  starWarsManifest1_6,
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

/** @param pin - Host-verified catalog pin. @returns The station operation and its versioned codecs. */
export function linkDeathStar(pin: PackPin): InstalledProvider {
  return linkAssetProvider({
    pin,
    id: deathStarStation,
    params: decodeDeathStarParameters,
    prepared: decodeDeathStarRecipe,
    create: () => new DeathStarBuilder(pin.digest),
  });
}

/** @param pin - Host-verified pack edition. @returns The worker's transport operation and recipe codecs. */
export function linkLaat(pin: PackPin): InstalledProvider {
  return linkAssetProvider({
    pin,
    id: laatProvider,
    params: decodeLaatParameters,
    prepared: decodeLaatRecipe,
    create: () => new LaatBuilder(pin.digest),
  });
}

/**
 * @param pin - Exact manifest verified by the worker or isolated gallery.
 * @returns The frigate operation with separate codecs for new requests and sealed recipes.
 * Opening the link creates a stateless provider local to the calling worker.
 */
export function linkMunificent(pin: PackPin): InstalledProvider {
  return linkAssetProvider({
    pin,
    id: munificentProvider,
    params: decodeMunificentParameters,
    prepared: decodeMunificentRecipe,
    create: () => new MunificentBuilder(pin.digest),
  });
}

/** @param pin - Verified pack edition containing the Imperial class.
 * @returns A worker-local cruiser operation with matching assignment and saved recipe codecs.
 */
export function linkImperial(pin: PackPin): InstalledProvider {
  return linkAssetProvider({
    pin,
    id: imperialProvider,
    params: decodeImperialParameters,
    prepared: decodeImperialRecipe,
    create: () => new ImperialBuilder(pin.digest),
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
export { DeathStarBuilder, deathStarDesign, decodeDeathStarParameters, decodeDeathStarRecipe };
export { defaults as deathStarDefaults } from "./death-star/parameters";
export type { DeathStarRecipe } from "./death-star/builder";
export type { DeathStarParameters } from "./death-star/parameters";
export { LaatBuilder, laatDesign, laatProvider, decodeLaatParameters, decodeLaatRecipe };
export { defaults as laatDefaults } from "./laat/parameters";
export type { LaatRecipe } from "./laat/builder";
export type { LaatParameters } from "./laat/parameters";
export {
  MunificentBuilder,
  munificentDesign,
  munificentProvider,
  decodeMunificentParameters,
  decodeMunificentRecipe,
};
export { defaults as munificentDefaults } from "./munificent/parameters";
export type { MunificentRecipe } from "./munificent/builder";
export type { MunificentParameters } from "./munificent/parameters";
export {
  ImperialBuilder,
  imperialDesign,
  imperialProvider,
  decodeImperialParameters,
  decodeImperialRecipe,
};
export { defaults as imperialDefaults } from "./star-destroyer/parameters";
export type { ImperialRecipe } from "./star-destroyer/builder";
export type { ImperialParameters } from "./star-destroyer/parameters";
