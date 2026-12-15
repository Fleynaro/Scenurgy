import { parseSymbol, type PackPin } from "@scenurgy/contracts";
import type { Finish } from "./draft";

/** @param namespace - Trusted catalog owner. @param operation - Provider name within that edition.
 * @returns A consistent vocabulary for the manifest, construction, and recipe codec. Keeping it
 * local to an edition also allows a worker to serve old and new worlds at the same time. */
function vocabulary(namespace: "buildings" | "houses", operation: string) {
  /** @param id - Local part type, contract or value. @returns Its fully qualified catalog address. */
  const key = (id: string) => parseSymbol(namespace + ":" + id, "/houses/symbol");
  /** @param role - Fabrication role. @returns An appearance key independent of substrate. */
  const paint = (role: Finish) => key("finish." + role);
  return { namespace, key, paint, provider: key(operation) } as const;
}

export const houses = vocabulary("buildings", "houses");
export const legacyHouses = vocabulary("houses", "residential");

/** @param pin - Catalog pin checked by the registry. @returns The exact supported construction
 * algorithm. Version 1.0 of the old pack predates frontage relief, unlike Buildings 1.0. */
export function houseEdition(pin: Pick<PackPin, "namespace" | "version">) {
  if (
    pin.namespace === houses.namespace &&
    (pin.version === "1.0.0" ||
      pin.version === "1.1.0" ||
      pin.version === "1.2.0" ||
      pin.version === "1.3.0" ||
      pin.version === "1.4.0")
  )
    return { symbols: houses, extended: true };
  if (
    pin.namespace === legacyHouses.namespace &&
    (pin.version === "1.0.0" || pin.version === "1.1.0")
  )
    return { symbols: legacyHouses, extended: pin.version === "1.1.0" };
  throw new RangeError("Unknown house catalog edition");
}
