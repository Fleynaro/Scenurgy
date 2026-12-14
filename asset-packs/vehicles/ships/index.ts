import { linkAssetProvider } from "@scenurgy/asset-sdk";
import type { InstalledProvider } from "@scenurgy/asset-sdk";
import type { PackPin } from "@scenurgy/contracts";
import { ShipBuilder, decodeShipRecipe } from "./builder";
import { operation, parameters } from "./parameters";

export { shipsManifest } from "./catalog";
export { ShipBuilder, decodeShipRecipe };
export type { ShipRecipe } from "./builder";
export { defaults, design, fields, key, operation, parameters } from "./parameters";
export type { ShipParameters } from "./parameters";

/** @param pin - Exact catalog edition verified by the host.
 * @returns A stateless worker-local provider with separate codecs for sparse
 * requests and complete durable records. The builder receives no World state. */
export function linkShip(pin: PackPin): InstalledProvider {
  return linkAssetProvider({
    pin,
    id: operation,
    params: parameters,
    prepared: decodeShipRecipe,
    create: () => new ShipBuilder(pin.digest),
  });
}
export { layout, type ShipLayout } from "./layout";
