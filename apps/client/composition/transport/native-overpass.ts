import { parseDurableId } from "@scenurgy/contracts";
import { nativeOverpassCatalog } from "../site/native-overpass.edition";
import {
  nativeOverpassDraft,
  readOverpassDemand,
  readOverpassReceipt,
  routeOverpass,
  type NativeOverpassDemand,
} from "./native-overpass-contract";
import { measureNativeOverpass } from "./native-overpass-geometry";
import { makeNativeRoutePublisher } from "./native-route-publisher";

const v1 = makeNativeRoutePublisher<NativeOverpassDemand>({
  catalog: nativeOverpassCatalog,
  deployment: "reviewed-routeoverpass-deployment",
  symbols: routeOverpass,
  draft: nativeOverpassDraft,
  read: readOverpassDemand,
  restore: readOverpassReceipt,
  measure: measureNativeOverpass,
  onlyReviewed: true,
});

export const nativeOverpassSite = v1.siteReader;
export const nativeOverpassGeneration = v1.generation;
export const reviewNativeOverpass = v1.review;
export const restoreNativeOverpass = v1.restore;
export const nativeOverpassOwner = (fingerprint: string) =>
  parseDurableId(routeOverpass.namespace + ":" + fingerprint, "");
