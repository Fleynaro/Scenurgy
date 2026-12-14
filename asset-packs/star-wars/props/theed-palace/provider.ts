import type { InstalledProvider } from "@scenurgy/asset-sdk";
import type { PackPin } from "@scenurgy/contracts";
import { palaceKinds, palaceProvider, palaceType, type PalaceProp } from "./identity";
import { models } from "./models";
import { linkProp } from "../shared/provider";
/** Each operation retains its original catalog ID, settings and sealed recipe. */
export function linkPalaceProp(pin: PackPin, kind: PalaceProp): InstalledProvider {
  return linkProp(pin, models[kind], palaceProvider(kind), palaceType(kind), "palace");
}
/** @param pin - Installed pin for each distinct operation. */
export function linkPalaceProps(pin: PackPin): InstalledProvider[] {
  return palaceKinds.map((kind) => linkPalaceProp(pin, kind));
}
