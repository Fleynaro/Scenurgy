import type { SiteEditionLink } from "./editions";

/** Only this explicit import may use measured group footprints. Older
 * signed streets and Standard retain their exact dispatch contracts. */
export const urbanFootprintCatalog =
  "2d18af2a8e0ad98a95216eb4dc4be7c13f022b7dac74c9a9025968c8d8fc5bf4";

export default [
  {
    catalog: urbanFootprintCatalog,
    async load() {
      const [
        { installPinnedSiteProviders },
        { urbanFootprintSitePack, urbanLateralSitePack },
        { compactCommercialSiteBuildings },
      ] = await Promise.all([
        import("../site-installation"),
        import("@scenurgy/settlement-pack/specialists/input"),
        import("@scenurgy/buildings-pack/site"),
      ]);
      return installPinnedSiteProviders(
        [
          ["regional", "1.0.0"],
          ["feeder", "1.0.0"],
          ["feederbranches", "1.0.0"],
          ["blockstreet", "1.0.0"],
          ["urbanblocks", "1.0.0"],
          ["parcelinfill", "1.0.0"],
          ["streetsections", "1.0.0"],
          ["streetribbons", "1.0.0"],
          ["streetfronts", "1.0.0"],
          ["streetlanes", "1.0.0"],
          ["streetjunctions", "1.0.0"],
        ],
        [urbanLateralSitePack, urbanFootprintSitePack, compactCommercialSiteBuildings],
      );
    },
  },
] satisfies readonly SiteEditionLink[];
