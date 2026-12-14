import { linkAssetProvider } from "@scenurgy/asset-sdk";
import type { InstalledProvider } from "@scenurgy/asset-sdk";
import type { PackPin } from "@scenurgy/contracts";
import { AircraftBuilder, decodeAircraftRecipe } from "./builder";
import { operation, parameters } from "./parameters";

export { aircraftManifest } from "./catalog";
export { AircraftBuilder, decodeAircraftRecipe };
export type { AircraftRecipe } from "./builder";
export { defaults, design, fields, key, operation, parameters } from "./parameters";
export type { AircraftParameters } from "./parameters";

/** @param pin - Exact catalog edition verified by the host.
 * @returns A stateless worker-local provider with separate codecs for sparse
 * requests and complete durable records. The builder receives no World state. */
export function linkAircraft(pin: PackPin): InstalledProvider {
  return linkAssetProvider({
    pin,
    id: operation,
    params: parameters,
    prepared: decodeAircraftRecipe,
    create: () => new AircraftBuilder(pin.digest),
  });
}
