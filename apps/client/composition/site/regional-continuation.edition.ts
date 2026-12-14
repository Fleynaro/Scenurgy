import type { SiteProviderPack } from "@scenurgy/settlement-pack/specialists";
import type { SiteEditionLink } from "./editions";
import { nativeStandardPins } from "./native-connect.edition";

/** Explicitly linked authoring/reader edition. Never the default Standard lock. */
export const regionalContinuationCatalog =
  "778af3f9f6957b73bfa35c67f95aea8d3923b590d47b7fa4b07893f19cf10bb4";

/** @returns Exact pins for the author, worker and cold reader. The focused
 * continuation edition omits two unrelated fixture namespaces, rather than
 * raising the shared catalog pack cap or substituting them in old worlds. */
export const loadRegionalContinuationSite = () => installContinuationProfile();

export async function installContinuationProfile(
  additions: readonly SiteProviderPack[] = [],
  omitted: readonly string[] = [],
) {
  const [
    { installPinnedSiteProviders },
    { regionalContinuationSitePack },
    { nativeConnectSitePack },
    { measuredChoiceHoldSitePack, settlementHoldSitePack },
    { regionalFrontageSitePack },
    { regionalLotSitePack },
    { regionalEmbeddedBearingSitePack },
  ] = await Promise.all([
    import("../site-installation"),
    import("@scenurgy/settlement-pack/specialists"),
    import("../transport/native-connect-contract"),
    import("../settlement-hold"),
    import("./regional-frontage"),
    import("./regional-lot"),
    import("./regional-grade"),
  ]);
  return installPinnedSiteProviders(
    nativeStandardPins.filter(
      ([namespace]) => !["station-fixtures", "civic-fixtures", ...omitted].includes(namespace),
    ),
    [
      nativeConnectSitePack,
      settlementHoldSitePack,
      measuredChoiceHoldSitePack,
      regionalFrontageSitePack,
      regionalLotSitePack,
      regionalEmbeddedBearingSitePack,
      regionalContinuationSitePack,
      ...additions,
    ],
  );
}

export default [
  {
    catalog: regionalContinuationCatalog,
    load: loadRegionalContinuationSite,
    companions: () =>
      import("./regional-raised-companion").then((m) => m.readRegionalRaisedCompanions),
  },
] satisfies readonly SiteEditionLink[];
