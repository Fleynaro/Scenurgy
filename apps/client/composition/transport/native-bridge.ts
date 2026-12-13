import { parseDurableId } from "@scenurgy/contracts";
import { nativeBridgeCatalog } from "../site/native-bridge.edition";
import {
  nativeBridgeDraft,
  readBridgeDemand,
  readBridgeReceipt,
  routeBridge,
  type NativeBridgeDemand,
} from "./native-bridge-contract";
import { measureNativeWetBridge } from "./native-bridge-geometry";
import { makeNativeRoutePublisher } from "./native-route-publisher";

const v1 = makeNativeRoutePublisher<NativeBridgeDemand>({
  catalog: nativeBridgeCatalog,
  deployment: "reviewed-routebridge-deployment",
  symbols: routeBridge,
  draft: nativeBridgeDraft,
  read: readBridgeDemand,
  restore: readBridgeReceipt,
  measure: measureNativeWetBridge,
  wet: true,
  onlyReviewed: true,
});

/** No ordinary/default activation: both new commits and cold replay are opt-in. */
export const nativeBridgeSite = v1.siteReader;
export const nativeBridgeGeneration = v1.generation;
export const nativeBridgeLayout = v1.layout;
export const reviewNativeBridge = v1.review;
export const restoreNativeBridge = v1.restore;
export const nativeBridgeOwner = (fingerprint: string) =>
  parseDurableId(routeBridge.namespace + ":" + fingerprint, "");
