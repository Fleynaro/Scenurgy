import { parseDurableId } from "@scenurgy/contracts";
import { nativeApproachCatalog } from "../site/native-approach.edition";
import {
  nativeApproachDraft,
  readApproachDemand,
  readApproachReceipt,
  routeApproach,
  type NativeApproachDemand,
} from "./native-approach-contract";
import { measureNativeApproach } from "./native-approach-geometry";
import { makeNativeRoutePublisher } from "./native-route-publisher";

const v1 = makeNativeRoutePublisher<NativeApproachDemand>({
  catalog: nativeApproachCatalog,
  deployment: "reviewed-routeapproach-deployment",
  symbols: routeApproach,
  draft: nativeApproachDraft,
  read: readApproachDemand,
  restore: readApproachReceipt,
  measure: measureNativeApproach,
  onlyReviewed: true,
});

export const nativeApproachSite = v1.siteReader;
export const nativeApproachGeneration = v1.generation;
export const reviewNativeApproach = v1.review;
export const restoreNativeApproach = v1.restore;

/** @param fingerprint - The approved intent hash. @returns The single Route owner. */
export const nativeApproachOwner = (fingerprint: string) =>
  parseDurableId(routeApproach.namespace + ":" + fingerprint, "");
