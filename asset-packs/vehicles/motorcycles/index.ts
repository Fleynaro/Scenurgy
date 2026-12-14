import { linkAssetProvider } from "@scenurgy/asset-sdk";
import type { InstalledProvider } from "@scenurgy/asset-sdk";
import type { PackPin } from "@scenurgy/contracts";
import { MotorcycleBuilder, decodeMotorcycleRecipe } from "./builder";
import { operation, parameters } from "./parameters";

export { motorcyclesManifest } from "./catalog";
export { MotorcycleBuilder, decodeMotorcycleRecipe };
export type { MotorcycleRecipe } from "./builder";
export { defaults, design, fields, key, operation, parameters } from "./parameters";
export type { MotorcycleParameters } from "./parameters";

/** @param pin - Exact catalog edition verified by the host.
 * @returns A stateless worker-local provider with separate codecs for sparse
 * requests and complete durable records. The builder receives no World state. */
export function linkMotorcycle(pin: PackPin): InstalledProvider {
  return linkAssetProvider({
    pin,
    id: operation,
    params: parameters,
    prepared: decodeMotorcycleRecipe,
    create: () => new MotorcycleBuilder(pin.digest),
  });
}
