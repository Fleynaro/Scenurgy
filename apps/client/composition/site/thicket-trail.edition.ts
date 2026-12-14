import type { SiteEditionLink } from "./editions";

/** Portable landscape surveys. The district vocabulary admits a path as
 * map constraints; the independent habitat supplies surveyed terrain and
 * its residents. This adds no road assets, companions or regional writer. */
export const thicketTrailCatalog =
  "8ebd15c4b433e55b14057fec9e2cebd28bad3a5ee09be5a886809fd1cb89519d";

export default [
  {
    catalog: thicketTrailCatalog,
    async load() {
      const { districtSitePack, installSiteProviders, thicketSitePack } = await import(
        "@scenurgy/settlement-pack/specialists/input"
      );
      return installSiteProviders([districtSitePack, thicketSitePack]);
    },
  },
] satisfies readonly SiteEditionLink[];
