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

/** An opt-in native preview reader. The base v2 lock remains source-only. */
export const scopedContinuationPreviewCatalog =
  "7495a6c9b34794f7db5c4bb10603461f145566acecc420fe51d59d1612adda86";

/** @returns Verified signed road and bearing readers; no regional hold,
 * lot publication or measured-choice writer is linked in this edition. */
export async function loadScopedContinuationPreviewSite() {
  const [
    { installPinnedSiteProviders },
    { scopedRegionalContinuationSitePack },
    { nativeConnectSitePack },
    { regionalEmbeddedBearingSitePack },
  ] = await Promise.all([
    import("../site-installation"),
    import("@scenurgy/settlement-pack/specialists"),
    import("../transport/native-connect-contract"),
    import("./regional-grade"),
  ]);
  return installPinnedSiteProviders(nativeStandardPins, [
    scopedRegionalContinuationSitePack,
    nativeConnectSitePack,
    regionalEmbeddedBearingSitePack,
  ]);
}

/** New exact typed release-budget reader. It deliberately excludes all
 * reservation/build packs; the compiled rule is evidence, not a writer. */
export const scopedContinuationBudgetCatalog =
  "1c92979eb0df50a03a8fb79694a7e07ddbce9a501cf36278b62be4099cd25446";

export async function loadScopedContinuationBudgetSite() {
  const { installPinnedSiteProviders } = await import("../site-installation");
  const { budgetedRegionalContinuationSitePack } = await import(
    "@scenurgy/settlement-pack/specialists"
  );
  return installPinnedSiteProviders(nativeStandardPins, [budgetedRegionalContinuationSitePack]);
}

export default [
  { catalog: scopedContinuationBudgetCatalog, load: loadScopedContinuationBudgetSite },
  { catalog: scopedContinuationCatalog, load: loadScopedContinuationSite },
  { catalog: scopedContinuationPreviewCatalog, load: loadScopedContinuationPreviewSite },
] satisfies readonly SiteEditionLink[];
