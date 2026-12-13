import { nativeStandardPins } from "./native-connect.edition";
import type { SiteEditionLink } from "./editions";

/** Exact original held-road and dwelling reader. It is not a new active
 * catalog, fresh-author preset, or editable deployment. */
export const regionalCompanionCatalog =
  "d5cbb94c094aca4629b1325f528af387de676bd39187c95ba9b4f9c3bc6e075f";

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

export default [
  {
    catalog: regionalCompanionCatalog,
    load: loadRegionalCompanionSite,
    companions: () => import("./regional-companion").then((m) => m.readRegionalCompanions),
  },
] satisfies readonly SiteEditionLink[];
