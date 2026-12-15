import { linkAssetProvider, type InstalledProvider } from "@scenurgy/asset-sdk";
import type { PackPin } from "@scenurgy/contracts";
import { ApartmentsBuilder, apartmentProvider, restore } from "./builder";
import { decodeApartment } from "./parameters";

export { ApartmentsBuilder, decodeApartment };
export type { ApartmentRecipe } from "./builder";
export type { Apartment } from "./parameters";

/** @param pin - Edition admitted by the pack registry. @returns An isolated operation.
 * Editions from 1.1 include apartments. Earlier worlds must retain their original inventory. */
export function linkApartment(pin: PackPin): InstalledProvider {
  if (
    pin.namespace !== "buildings" ||
    (pin.version !== "1.1.0" &&
      pin.version !== "1.2.0" &&
      pin.version !== "1.3.0" &&
      pin.version !== "1.4.0")
  )
    throw new RangeError("Apartment operation missing from this edition");
  return linkAssetProvider({
    pin,
    id: apartmentProvider,
    params: decodeApartment,
    prepared: (record) => restore(record, apartmentProvider),
    create: () => new ApartmentsBuilder(pin.digest),
  });
}
