import type { SiteEditionLink } from "./editions";

/** Direct genesis with native fitted-room support. This exact imported
 * catalogue does not add room authority to Standard or its older saves. */
export const fittedContactCatalog =
  "9a50af7d333e97d6329b0089dcbe35b87a71a0cf551f8dbad191884781fcc91f";

export default [
  {
    catalog: fittedContactCatalog,
    async load() {
      const [
        { installPinnedSiteProviders },
        { furnishApartments },
        { partitions },
        { vertical },
        { steppedCells },
        { fittedContactSourceSitePack },
      ] = await Promise.all([
        import("../site-installation"),
        import("@scenurgy/buildings-pack/shared-fit-out"),
        import("@scenurgy/levels-pack/fit-out"),
        import("@scenurgy/levels-pack/stack-fit-out"),
        import("@scenurgy/levels-pack/shared-fit-out"),
        import("@scenurgy/settlement-pack/specialists"),
      ]);
      return installPinnedSiteProviders(
        [
          ["orientation", "1.0.0"],
          ["furnish", "1.0.0"],
          ["props", "1.0.0"],
          ["civic-fixtures", "1.0.0"],
        ],
        [furnishApartments(partitions, vertical, steppedCells(18)), fittedContactSourceSitePack],
      );
    },
  },
] satisfies readonly SiteEditionLink[];
