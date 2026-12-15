import { linkAssetProvider, type InstalledProvider } from "@scenurgy/asset-sdk";
import type { PackPin } from "@scenurgy/contracts";
import { IndustrialBuilder, industrialProvider, restore } from "./builder";
import { decodeIndustrial } from "./parameters";

export { IndustrialBuilder, decodeIndustrial };
export type { IndustrialRecipe } from "./builder";
export type { Industrial } from "./parameters";

/** @param pin - Edition admitted by the pack registry. @returns An isolated operation.
 * Industrial operations first appeared in 1.3. Earlier worlds must retain their original inventory. */
export function linkIndustrial(pin: PackPin): InstalledProvider {
  if (pin.namespace !== "buildings" || (pin.version !== "1.3.0" && pin.version !== "1.4.0"))
    throw new RangeError("Industrial operation missing from this edition");
  return linkAssetProvider({
    pin,
    id: industrialProvider,
    params: decodeIndustrial,
    prepared: (record) => restore(record, industrialProvider),
    create: () => new IndustrialBuilder(pin.digest),
  });
}
