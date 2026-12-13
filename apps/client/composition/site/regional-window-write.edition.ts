import type { SiteEditionLink } from "./editions";
import { nativeStandardPins } from "./native-connect.edition";
import {
  scopedWindowWriteCatalog,
  scopedWindowWriteSitePack,
} from "./regional-window-write-contract";

/** The retained signed v2 policy plus the ordinary verified dry pair writer.
 * Nothing in Standard or v2 read-only recipients points at this edition. */
export async function loadScopedWindowWriteSite() {
  const { installPinnedSiteProviders } = await import("../site-installation");
  const { scopedRegionalContinuationSitePack } = await import(
    "@scenurgy/settlement-pack/specialists"
  );
  const { nativeConnectSitePack } = await import("../transport/native-connect-contract");
  const { settlementHoldSitePack, measuredChoiceHoldSitePack } = await import("../settlement-hold");
  const { regionalFrontageSitePack } = await import("./regional-frontage");
  const { regionalLotSitePack } = await import("./regional-lot");
  const { regionalEmbeddedBearingSitePack } = await import("./regional-grade");
  return installPinnedSiteProviders(
    nativeStandardPins.filter(
      ([name]) => !["civic-fixtures", "station-fixtures", "rural-fittings"].includes(name),
    ),
    [
      scopedRegionalContinuationSitePack,
      nativeConnectSitePack,
      settlementHoldSitePack,
      measuredChoiceHoldSitePack,
      regionalFrontageSitePack,
      regionalLotSitePack,
      regionalEmbeddedBearingSitePack,
      scopedWindowWriteSitePack,
    ],
  );
}

export default [
  {
    catalog: scopedWindowWriteCatalog,
    load: loadScopedWindowWriteSite,
    companions: () =>
      import("./regional-raised-companion").then((m) => m.readRegionalRaisedCompanions),
  },
] satisfies readonly SiteEditionLink[];
