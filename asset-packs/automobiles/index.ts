import { linkAssetProvider } from "@scenurgy/asset-sdk";
import type { InstalledProvider } from "@scenurgy/asset-sdk";
import type { PackPin } from "@scenurgy/contracts";
import { AutomobileBuilder, decodeAutomobileRecipe } from "./builder";
import { operation, parameters } from "./parameters";

export { automobilesManifest } from "./worker-assets";
export { AutomobileBuilder, decodeAutomobileRecipe };
export type { AutomobileRecipe } from "./builder";
export { defaults, design, fields, key, operation, parameters } from "./parameters";
export type { CarParameters } from "./parameters";

/** @param pin - Exact catalog edition verified by the host.
 * @returns A stateless worker-local provider with separate codecs for sparse
 * requests and complete durable records. The builder receives no World state. */
export function linkAutomobile(pin: PackPin): InstalledProvider {
  return linkAssetProvider({
    pin,
    id: operation,
    params: parameters,
    prepared: decodeAutomobileRecipe,
    create: () => new AutomobileBuilder(pin.digest),
  });
}
