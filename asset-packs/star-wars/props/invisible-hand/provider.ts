import type { InstalledProvider } from "@scenurgy/asset-sdk";
import type { PackPin } from "@scenurgy/contracts";
import { handKinds, handProvider, handType, type HandProp } from "./identity";
import { models } from "./models";
import { linkProp } from "../shared/provider";
/** Each operation retains its original catalog ID, settings and sealed recipe. */
export function linkHandProp(pin: PackPin, kind: HandProp): InstalledProvider {
  return linkProp(pin, models[kind], handProvider(kind), handType(kind), "hand");
}
/** @param pin - Installed pin for each distinct operation. */
export function linkHandProps(pin: PackPin): InstalledProvider[] {
  return handKinds.map((kind) => linkHandProp(pin, kind));
}
