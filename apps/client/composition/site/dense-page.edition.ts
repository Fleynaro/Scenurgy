import type { SiteEditionLink } from "./editions";

/** Exact optional regional reader. Neither the ordinary writer nor the
 * player menu links this edition until native custody can prove a full page. */
export const densePageCatalog = "9b9f24aaef6b08a64f5498767e645ed2cc93c67b6167f7ea2fdaefa8b610b3b1";

export default [
  {
    catalog: densePageCatalog,
    async load() {
      const [{ densePageSitePack, regionalSitePack, installSiteProviders }, { siteBuildings }] =
        await Promise.all([
          import("@scenurgy/settlement-pack/specialists/input"),
          import("@scenurgy/buildings-pack/site"),
        ]);
      return installSiteProviders([siteBuildings, regionalSitePack, densePageSitePack]);
    },
  },
] satisfies readonly SiteEditionLink[];
