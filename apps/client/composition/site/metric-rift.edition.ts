import type { SiteEditionLink } from "./editions";

/** Exact reader and draft authority for one dry shoulder profile. The
 * planner still selects an actual placement, bearing and side, unless
 * constrained by the director. This is not a mutable sink constructor. */
export const metricRiftCatalog = "5f746251b442c6ec4c620a2c068c50a2feaf39200748d775235ff2c3d7d71fba";

/** @returns One independently reconstructed installation per receiving
 * realm. Historical clefts and elevated annexes have other digests. */
export async function loadMetricRift() {
  const [
    {
      districtSitePack,
      bendSitePack,
      cavernSitePack,
      karstSitePack,
      descentSitePack,
      installSiteProviders,
    },
    { siteOrientationPack },
  ] = await Promise.all([
    import("@scenurgy/settlement-pack/specialists/input"),
    import("@scenurgy/settlement-pack/specialists/site/orientation"),
  ]);
  return installSiteProviders([
    districtSitePack,
    bendSitePack,
    siteOrientationPack,
    cavernSitePack,
    karstSitePack,
    descentSitePack({
      fallMm: 4500,
      gradePermille: 205,
      bank: "either",
      throatMm: 4850,
      talus: 38,
      throatFit: "metric/v1",
    }),
  ]);
}

export default [
  { catalog: metricRiftCatalog, load: loadMetricRift },
] satisfies readonly SiteEditionLink[];
