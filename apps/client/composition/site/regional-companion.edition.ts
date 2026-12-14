import { nativeStandardPins } from "./native-connect.edition";
import type { SiteEditionLink } from "./editions";

/** Exact original held-road and dwelling reader. It is not a new active
 * catalog, fresh-author preset, or editable deployment. */
export const regionalCompanionCatalog =
  "d5cbb94c094aca4629b1325f528af387de676bd39187c95ba9b4f9c3bc6e075f";

/** The existing two-incident-grant exact catalog, never an active writer. */
export const regionalRoadCompanionCatalog =
  "4e72a9c80ba7951f7cf4e5b5c2dd4b95839a23c9c401a1e8fa8dfa1536f7adfa";

export async function loadRegionalCompanionSite() {
  const [
    { installPinnedSiteProviders },
    { settlementHoldSitePack },
    { nativeConnectSitePack },
    { regionalFrontageSitePack },
    { regionalLotSitePack },
  ] = await Promise.all([
    import("../site-installation"),
    import("../settlement-hold"),
    import("../transport/native-connect-contract"),
    import("./regional-frontage"),
    import("./regional-lot"),
  ]);
  return installPinnedSiteProviders(nativeStandardPins, [
    settlementHoldSitePack,
    nativeConnectSitePack,
    regionalFrontageSitePack,
    regionalLotSitePack,
  ]);
}

export async function loadRegionalRoadCompanionSite() {
  const [
    { installPinnedSiteProviders },
    { settlementHoldSitePack },
    { nativeConnectSitePack },
    { regionalFrontageSitePack },
    { regionalThroughSeamSitePack },
    { regionalNeighborGrantSitePack },
  ] = await Promise.all([
    import("../site-installation"),
    import("../settlement-hold"),
    import("../transport/native-connect-contract"),
    import("./regional-frontage"),
    import("./regional-seam"),
    import("./regional-neighbor-grants"),
  ]);
  return installPinnedSiteProviders(nativeStandardPins, [
    settlementHoldSitePack,
    nativeConnectSitePack,
    regionalFrontageSitePack,
    regionalThroughSeamSitePack,
    regionalNeighborGrantSitePack,
  ]);
}

export default [
  {
    catalog: regionalCompanionCatalog,
    load: loadRegionalCompanionSite,
    companions: () => import("./regional-companion").then((m) => m.readRegionalCompanions),
  },
  {
    catalog: regionalRoadCompanionCatalog,
    load: loadRegionalRoadCompanionSite,
    companions: () => import("./regional-road-companion").then((m) => m.readRegionalRoadCompanions),
  },
] satisfies readonly SiteEditionLink[];
