import { linkAssetProvider } from "@scenurgy/asset-sdk";
import type { InstalledProvider } from "@scenurgy/asset-sdk";
import type { PackPin } from "@scenurgy/contracts";
import { TruckBuilder, decodeTruckRecipe } from "./builder";
import { operation, parameters } from "./parameters";

export { trucksManifest } from "./catalog";
export { TruckBuilder, decodeTruckRecipe };
export type { TruckRecipe } from "./builder";
export { defaults, design, fields, key, operation, parameters } from "./parameters";
export type { TruckParameters } from "./parameters";

/** @param pin - Exact catalog edition verified by the host.
 * @returns A stateless worker-local provider with separate codecs for sparse
 * requests and complete durable records. The builder receives no World state. */
export function linkTruck(pin: PackPin): InstalledProvider {
  return linkAssetProvider({
    pin,
    id: operation,
    params: parameters,
    prepared: decodeTruckRecipe,
    create: () => new TruckBuilder(pin.digest),
  });
}
