import { canonicalHash, parseDurableId } from "@scenurgy/contracts";
import { urbanThroughCatalog } from "../../site/urban-overpass.edition";
import { measureNativeThroughLink } from "../native-ground-link-geometry";
import { makeNativeRoutePublisher, type NativeRouteEdition } from "../native-route-publisher";
import { occupiedArm, urbanRoutePrefix } from "../urban-overpass";
import {
  readThroughDemand,
  readThroughReceipt,
  routeThrough,
  urbanThroughDraft,
  type UrbanThroughDemand,
} from "./contract";

/** Old and new roads cannot authenticate one another. Verify both the
 * public arm to its inhabited district and the two-ended through passage
 * at this same admitted source. No ramp, portal or foreign owner can be
 * ignored merely because the unchanged lower road would fit in isolation. */
export const measureUrbanThrough: NativeRouteEdition<UrbanThroughDemand>["measure"] = async (
  source,
  terrain,
  owner,
  demand,
  signal,
) => {
  signal.throwIfAborted();
  const arm = await occupiedArm(source, urbanThroughCatalog, demand, signal);
  if (!arm) return;
  const route = await measureNativeThroughLink(source, terrain, owner, demand, signal);
  if (!route) return;
  return {
    ...route,
    fingerprint: await canonicalHash({
      policy: "urban-through/v1",
      arm,
      route: route.fingerprint,
      source: terrain.recipe.digest,
    }),
  };
};

// Use the normal revision-bound review, proposal, independent F11
// verification and cold reconstruction. This is NOT a parallel writer.
const issued = makeNativeRoutePublisher<UrbanThroughDemand>({
  catalog: urbanThroughCatalog,
  deployment: "reviewed-urban-through-deployment",
  symbols: routeThrough,
  draft: urbanThroughDraft,
  read: readThroughDemand,
  restore: readThroughReceipt,
  onlyReviewed: true,
  districtPrefix: urbanRoutePrefix,
  measure: measureUrbanThrough,
});

export const urbanThroughSite = issued.siteReader;
export const urbanThroughGeneration = issued.generation;
export const reviewUrbanThrough = issued.review;
export const restoreUrbanThrough = issued.restore;

/** @param fingerprint - Admitted canonical intent.
 * @returns The sole appended owner for the deck, two feet and both grades. */
export const urbanThroughOwner = (fingerprint: string) =>
  parseDurableId(routeThrough.namespace + ":" + fingerprint, "");
