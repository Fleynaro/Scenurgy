import { linkAssetProvider, type InstalledProvider } from "@scenurgy/asset-sdk";
import type { PackPin } from "@scenurgy/contracts";
import { CommercialBuilder, commercialProvider, restore } from "./builder";
import { decodeCommercial } from "./parameters";

export { CommercialBuilder, decodeCommercial };
export type { CommercialRecipe } from "./builder";
export type { Commercial } from "./parameters";

/** @param pin - Edition admitted by the pack registry. @returns An isolated operation.
 * Only editions providing this operation can link it. Never upgrade a historical catalog during replay. */
export function linkCommercial(pin: PackPin): InstalledProvider {
  if (pin.namespace !== "buildings" || (pin.version !== "1.2.0" && pin.version !== "1.3.0"))
    throw new RangeError("Commercial operation missing from this edition");
  return linkAssetProvider({
    pin,
    id: commercialProvider,
    params: decodeCommercial,
    prepared: (record) => restore(record, commercialProvider),
    create: () => new CommercialBuilder(pin.digest),
  });
}
