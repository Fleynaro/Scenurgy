import type { SiteEditionLink } from "./editions";

/** Imported terrain surveys only. District vocabulary describes the
 * director's patches; habitat owns both the relief and its residents.
 * No saved shape or species name can select a different implementation. */
export const rootedHabitatCatalog =
  "d2942a8314d1e3aa7d8880ce864fbd56d6afa206de34b555450b9c6890014e8e";

export default [
  {
    catalog: rootedHabitatCatalog,
    async load() {
      const { districtSitePack, installSiteProviders, rootedSitePack } = await import(
        "@scenurgy/settlement-pack/specialists/input"
      );
      return installSiteProviders([districtSitePack, rootedSitePack]);
    },
  },
] satisfies readonly SiteEditionLink[];
