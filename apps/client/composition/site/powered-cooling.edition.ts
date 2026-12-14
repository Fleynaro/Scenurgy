import type { SiteEditionLink } from "./editions";

/** Independently links a fitted floor and a technical appliance only for this
 * explicitly imported request edition. Existing streams keep their providers. */
export const poweredCoolingCatalog =
  "ceca7311b63797b5b12fd2c89a05d271c0b9ba5efceb8d45cd3a6ef3c0a49992";

export default [
  {
    catalog: poweredCoolingCatalog,
    async load() {
      const [
        { installPinnedSiteProviders },
        { fitDwelling },
        { partitions },
        { regionalTechnologySitePack, relationalSourceSitePack },
      ] = await Promise.all([
        import("../site-installation"),
        import("@scenurgy/buildings-pack/fit-out"),
        import("@scenurgy/levels-pack/fit-out"),
        import("@scenurgy/settlement-pack/specialists"),
      ]);
      return installPinnedSiteProviders(
        [
          ["furnish", "1.0.0"],
          ["palette", "1.1.0"],
          ["props", "1.1.0"],
          ["street-fixtures", "1.1.0"],
        ],
        [fitDwelling(partitions), relationalSourceSitePack, regionalTechnologySitePack],
      );
    },
  },
] satisfies readonly SiteEditionLink[];
