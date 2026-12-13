import { parseDurableId } from "@scenurgy/contracts";
import { nativeGroundLinkCatalog } from "../site/native-ground-link.edition";
import {
  nativeGroundLinkDraft,
  readGroundLinkDemand,
  readGroundLinkReceipt,
  routeGround,
  type NativeGroundLinkDemand,
} from "./native-ground-link-contract";
import { measureNativeGroundLink } from "./native-ground-link-geometry";
import { makeNativeRoutePublisher } from "./native-route-publisher";

const v1 = makeNativeRoutePublisher<NativeGroundLinkDemand>({
  catalog: nativeGroundLinkCatalog,
  deployment: "reviewed-routeground-deployment",
  symbols: routeGround,
  draft: nativeGroundLinkDraft,
  read: readGroundLinkDemand,
  restore: readGroundLinkReceipt,
  measure: measureNativeGroundLink,
  onlyReviewed: true,
});

export const nativeGroundLinkSite = v1.siteReader;
export const nativeGroundLinkGeneration = v1.generation;
export const reviewNativeGroundLink = v1.review;
export const restoreNativeGroundLink = v1.restore;

/** @param fingerprint - Approved intent hash. @returns Its only new World owner. */
export const nativeGroundLinkOwner = (fingerprint: string) =>
  parseDurableId(routeGround.namespace + ":" + fingerprint, "");
