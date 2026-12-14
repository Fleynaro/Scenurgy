import { linkAssetProvider } from "@scenurgy/asset-sdk";
import type { InstalledProvider } from "@scenurgy/asset-sdk";
import type { PackPin } from "@scenurgy/contracts";
import { HousesBuilder, restore } from "./builder";
import { decodeHouse } from "./parameters";
import { houseEdition } from "./symbols";

export { HousesBuilder, decodeHouse };
export type { HouseRecipe } from "./builder";
export type { House } from "./parameters";

/** @param pin - Verified installed edition. @returns A stateless worker-local operation with strict codecs. */
export function linkHouse(pin: PackPin): InstalledProvider {
  const { symbols, extended } = houseEdition(pin);
  return linkAssetProvider({
    pin,
    id: symbols.provider,
    params: decodeHouse,
    prepared: (record) => restore(record, symbols.provider),
    create: () => new HousesBuilder(pin.digest, extended, symbols),
  });
}
