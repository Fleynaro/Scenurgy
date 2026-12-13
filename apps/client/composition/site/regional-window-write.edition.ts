import type { SiteEditionLink } from "./editions";
import { nativeStandardPins } from "./native-connect.edition";
import {
  scopedWindowWriteCatalog,
  scopedWindowWriteSitePack,
  scopedRepeatWriteCatalog,
  scopedRepeatWriteSitePack,
} from "./regional-window-write-contract";

/** The retained signed v2 policy plus the ordinary verified dry pair writer.
 * Nothing in Standard or v2 read-only recipients points at this edition. */
export const loadScopedWindowWriteSite = () => loadScopedReleaseWriter(false);

/** One repeated authoring recipe using the same physical receiver as the
 * historical one-shot. Do not parallelize imports across the cycle. */
export const loadScopedRepeatWriteSite = () => loadScopedReleaseWriter(true);

/** @param repeated - Compiled host selection, never a request dispatch route. */
async function loadScopedReleaseWriter(repeated: boolean) {
  const { installPinnedSiteProviders } = await import("../site-installation");
  const { scopedRegionalContinuationSitePack, budgetedRegionalContinuationSitePack } = await import(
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
      repeated ? budgetedRegionalContinuationSitePack : scopedRegionalContinuationSitePack,
      nativeConnectSitePack,
      settlementHoldSitePack,
      measuredChoiceHoldSitePack,
      regionalFrontageSitePack,
      regionalLotSitePack,
      regionalEmbeddedBearingSitePack,
      repeated ? scopedRepeatWriteSitePack : scopedWindowWriteSitePack,
    ],
  );
}

export default [
  {
    catalog: scopedRepeatWriteCatalog,
    load: loadScopedRepeatWriteSite,
    companions: () =>
      import("./regional-repeat-companion").then((m) => m.readRepeatedRegionCompanions),
  },
  {
    catalog: scopedWindowWriteCatalog,
    load: loadScopedWindowWriteSite,
    companions: () =>
      import("./regional-raised-companion").then((m) => m.readRegionalRaisedCompanions),
  },
] satisfies readonly SiteEditionLink[];
