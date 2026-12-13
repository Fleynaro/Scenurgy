import { linkAssetProvider } from "@scenurgy/asset-sdk";
import type { InstalledProvider } from "@scenurgy/asset-sdk";
import type { PackPin } from "@scenurgy/contracts";
import { ArclightBuilder, decodeArclightRecipe } from "./spacecraft/ships/cruiser/builder";
import { arclightDesign, starKey } from "./spacecraft/ships/cruiser/identity";
import { deathStarStation, falcon, provider, providence, venator } from "./worker-assets";
import { decodeArclightParameters } from "./spacecraft/ships/cruiser/parameters";
import { DeathStarBuilder, decodeDeathStarRecipe } from "./spacecraft/stations/death-star/builder";
import {
  decodeDeathStarParameters,
  deathStarDesign,
} from "./spacecraft/stations/death-star/parameters";
import { HandBuilder, decodeHandRecipe } from "./spacecraft/ships/invisible-hand/builder";
import {
  decodeHandParameters,
  providenceDesign,
} from "./spacecraft/ships/invisible-hand/parameters";
import { LaatBuilder, decodeLaatRecipe } from "./spacecraft/ships/laat/builder";
import { decodeLaatParameters, laatDesign, laatProvider } from "./spacecraft/ships/laat/parameters";
import { FalconBuilder, decodeFalconRecipe } from "./spacecraft/ships/millennium-falcon/builder";
import {
  decodeFalconParameters,
  falconDesign,
} from "./spacecraft/ships/millennium-falcon/parameters";
import { MunificentBuilder, decodeMunificentRecipe } from "./spacecraft/ships/munificent/builder";
import {
  decodeMunificentParameters,
  munificentDesign,
  munificentProvider,
} from "./spacecraft/ships/munificent/parameters";
import { ImperialBuilder, decodeImperialRecipe } from "./spacecraft/ships/star-destroyer/builder";
import {
  decodeImperialParameters,
  imperialDesign,
  imperialProvider,
} from "./spacecraft/ships/star-destroyer/parameters";
import { VenatorBuilder, decodeVenatorRecipe } from "./spacecraft/ships/venator/builder";
import { decodeVenatorParameters, venatorDesign } from "./spacecraft/ships/venator/parameters";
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
  starWarsManifest1_7,
  starWarsManifest1_8,
  starWarsManifest1_9,
  starWarsManifest1_10,
  starWarsManifest1_11,
  starWarsManifest1_12,
  starWarsManifest1_13,
  starWarsManifest1_14,
  starWarsManifest1_15,
  starWarsManifest1_16,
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
export type { ArclightRecipe } from "./spacecraft/ships/cruiser/builder";
export type { ArclightParameters } from "./spacecraft/ships/cruiser/parameters";
export { VenatorBuilder, venatorDesign, decodeVenatorParameters, decodeVenatorRecipe };
export { defaults as venatorDefaults } from "./spacecraft/ships/venator/parameters";
export type { VenatorRecipe } from "./spacecraft/ships/venator/builder";
export type { VenatorParameters } from "./spacecraft/ships/venator/parameters";
export { HandBuilder, providenceDesign, decodeHandParameters, decodeHandRecipe };
export { defaults as handDefaults } from "./spacecraft/ships/invisible-hand/parameters";
export type { HandRecipe } from "./spacecraft/ships/invisible-hand/builder";
export type { HandParameters } from "./spacecraft/ships/invisible-hand/parameters";
export { FalconBuilder, falconDesign, decodeFalconParameters, decodeFalconRecipe };
export { defaults as falconDefaults } from "./spacecraft/ships/millennium-falcon/parameters";
export type { FalconRecipe } from "./spacecraft/ships/millennium-falcon/builder";
export type { FalconParameters } from "./spacecraft/ships/millennium-falcon/parameters";
export { DeathStarBuilder, deathStarDesign, decodeDeathStarParameters, decodeDeathStarRecipe };
export { defaults as deathStarDefaults } from "./spacecraft/stations/death-star/parameters";
export type { DeathStarRecipe } from "./spacecraft/stations/death-star/builder";
export type { DeathStarParameters } from "./spacecraft/stations/death-star/parameters";
export { LaatBuilder, laatDesign, laatProvider, decodeLaatParameters, decodeLaatRecipe };
export { defaults as laatDefaults } from "./spacecraft/ships/laat/parameters";
export type { LaatRecipe } from "./spacecraft/ships/laat/builder";
export type { LaatParameters } from "./spacecraft/ships/laat/parameters";
export {
  MunificentBuilder,
  munificentDesign,
  munificentProvider,
  decodeMunificentParameters,
  decodeMunificentRecipe,
};
export { defaults as munificentDefaults } from "./spacecraft/ships/munificent/parameters";
export type { MunificentRecipe } from "./spacecraft/ships/munificent/builder";
export type { MunificentParameters } from "./spacecraft/ships/munificent/parameters";
export {
  ImperialBuilder,
  imperialDesign,
  imperialProvider,
  decodeImperialParameters,
  decodeImperialRecipe,
};
export { defaults as imperialDefaults } from "./spacecraft/ships/star-destroyer/parameters";
export type { ImperialRecipe } from "./spacecraft/ships/star-destroyer/builder";
export type { ImperialParameters } from "./spacecraft/ships/star-destroyer/parameters";

export { linkWalkway } from "./levels/walkway";
export { linkConsole } from "./props/console";

export { linkNabooRoyalStarship } from "./spacecraft/ships/naboo-royal-starship";
export { linkNabooN1 } from "./spacecraft/ships/naboo-n1-starfighter";

export { linkPalaceProps } from "./props/theed-palace";

export { linkHandProps } from "./props/invisible-hand";

export { linkWalkInConsole } from "./props/invisible-hand/walk-in-console";

export { linkHangarEquipmentProviders } from "./props/invisible-hand/hangar-equipment";
export { linkDroids } from "./props/droids";
export { linkEta2 } from "./spacecraft/ships/eta-2-jedi-starfighter";

export { linkBridgeFittingProviders } from "./props/invisible-hand/command-bridge-fittings";

export { linkEscapePodProviders } from "./props/invisible-hand/escape-pod-hatch";

export { linkBroadsideProps } from "./props/invisible-hand/broadside-deck";
