import { linkAssetProvider } from "@scenurgy/asset-sdk";
import type { InstalledProvider } from "@scenurgy/asset-sdk";
import type { PackPin } from "@scenurgy/contracts";
import { BusBuilder, decodeBusRecipe } from "./builder";
import { operation, parameters } from "./parameters";

export { busesManifest } from "./catalog";
export { BusBuilder, decodeBusRecipe };
export type { BusRecipe } from "./builder";
export { defaults, design, fields, key, operation, parameters } from "./parameters";
export type { BusParameters } from "./parameters";

/** @param pin - Exact catalog edition verified by the host.
 * @returns A stateless worker-local provider with separate codecs for sparse
 * requests and complete durable records. The builder receives no World state. */
export function linkBus(pin: PackPin): InstalledProvider {
  return linkAssetProvider({
    pin,
    id: operation,
    params: parameters,
    prepared: decodeBusRecipe,
    create: () => new BusBuilder(pin.digest),
  });
}
