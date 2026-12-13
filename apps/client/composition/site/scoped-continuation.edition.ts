import type { SiteEditionLink } from "./editions";
import { nativeStandardPins } from "./native-connect.edition";

/** Exact opt-in typed policy reader, not a default, a renderer or a writer entitlement. */
export const scopedContinuationCatalog =
  "08b1c122fd4ee63d93db443e39ae720dd88213a5506f99b692a265a0f144330f";

/** @returns The same signed terrain and native Buildings stock with the scoped reader. */
export async function loadScopedContinuationSite() {
  const [{ installPinnedSiteProviders }, { scopedRegionalContinuationSitePack }] =
    await Promise.all([
      import("../site-installation"),
      import("@scenurgy/settlement-pack/specialists"),
    ]);
  return installPinnedSiteProviders(nativeStandardPins, [scopedRegionalContinuationSitePack]);
}

export default [
  { catalog: scopedContinuationCatalog, load: loadScopedContinuationSite },
] satisfies readonly SiteEditionLink[];
