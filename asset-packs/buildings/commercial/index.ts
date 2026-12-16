import { linkAssetProvider, type InstalledProvider } from "@scenurgy/asset-sdk";
import { ContractFault, type PackPin } from "@scenurgy/contracts";
import { CommercialBuilder, commercialProvider, restore } from "./builder";
import { decodeCommercial } from "./parameters";

export { CommercialBuilder, decodeCommercial };
export type { CommercialRecipe } from "./builder";
export type { Commercial } from "./parameters";

/** @param pin - Edition admitted by the pack registry. @returns An isolated operation.
 * Only editions providing this operation can link it. Never upgrade a historical catalog during replay. */
export function linkCommercial(pin: PackPin): InstalledProvider {
  if (
    pin.namespace !== "buildings" ||
    (pin.version !== "1.2.0" && pin.version !== "1.3.0" && pin.version !== "1.4.0")
  )
    throw new RangeError("Commercial operation missing from this edition");
  // Pin admission precedes geometry. Older kiosks and enclosed markets
  // remain legitimate; open trading halls and courts use 1.4 part types.
  const current = pin.version === "1.4.0";
  return linkAssetProvider({
    pin,
    id: commercialProvider,
    params: (source) => {
      const p = decodeCommercial(source);
      if (
        !current &&
        (p.signScript === "cyrillic" || p.purpose === "sports" ||
          (p.purpose === "market" && p.marketRoof !== "enclosed"))
      )
        throw new ContractFault(
          "InvalidAsset",
          "/commercial/purpose",
          p.signScript === "cyrillic" ? "Cyrillic storefronts require Buildings 1.4" :
            "This assembly requires Buildings 1.4",
        );
      return p;
    },
    prepared: (record) => restore(record, commercialProvider),
    create: () => new CommercialBuilder(pin.digest),
  });
}
