import { linkAssetProvider } from "@scenurgy/asset-sdk";
import type { InstalledProvider } from "@scenurgy/asset-sdk";
import type { PackPin } from "@scenurgy/contracts";
import { ResidentialHouseBuilder, residential, restore } from "./residential/builder";
import { decodeHouse } from "./residential/parameters";

export { housesManifest, housesManifest1_0 } from "./worker-assets";
export { ResidentialHouseBuilder, decodeHouse };
export type { HouseRecipe } from "./residential/builder";
export type { House } from "./residential/parameters";

/** @param pin - Verified installed edition. @returns A stateless worker-local operation with strict codecs. */
export function linkHouse(pin: PackPin): InstalledProvider {
  return linkAssetProvider({
    pin,
    id: residential,
    params: decodeHouse,
    prepared: restore,
    create: () => new ResidentialHouseBuilder(pin.digest, pin.version !== "1.0.0"),
  });
}
