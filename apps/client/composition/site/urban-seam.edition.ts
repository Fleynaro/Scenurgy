import type { SiteEditionLink } from "./editions";

/** Separate reader for the station-phase-safe page partition. This is not
 * an automatic layout deployment, an upgrade of the current installation or
 * permission to use a sibling service's subdivision grant. */
export const urbanSeamCatalog = "75ac9fc40b738f2adaff5150ef5b54aaab00f04cc7037c8c973ddebad74d93ee";

export default [
  {
    catalog: urbanSeamCatalog,
    async load() {
      const [{ installPinnedSiteProviders }, { urbanSeamSitePack }] = await Promise.all([
        import("../site-installation"),
        import("@scenurgy/settlement-pack/specialists/input"),
      ]);
      // Match the 2a0a9be7 Standard witness exactly, apart from the explicit
      // urbanpairs 1.2.0 reader. In particular, the old terrain and frontage
      // interpretation must not drift as new providers are registered.
      return installPinnedSiteProviders(
        [
          ["blockstreet", "1.0.0"],
          ["built", "1.0.0"],
          ["civic-fixtures", "1.0.0"],
          ["district", "1.0.0"],
          ["feeder", "1.0.0"],
          ["feederbranches", "1.0.0"],
          ["fold", "1.0.0-4500.205.either"],
          ["furnish", "1.0.0"],
          ["habitat", "1.9.0"],
          ["hollow", "1.1.0"],
          ["karst", "1.2.0"],
          ["move", "1.0.0"],
          ["orientation", "1.0.0"],
          ["palette", "1.1.0"],
          ["parcelinfill", "1.0.0"],
          ["props", "1.0.0"],
          ["regional", "1.0.0"],
          ["rift", "1.2.0-4500.205.either.4850.38"],
          ["rooms", "1.6.0"],
          ["rural-fittings", "1.0.0"],
          ["station-fixtures", "1.0.0"],
          ["street-fixtures", "1.1.0"],
          ["streetfronts", "1.0.0"],
          ["streetjunctions", "1.0.0"],
          ["streetlanes", "1.0.0"],
          ["streetribbons", "1.0.0"],
          ["streetsections", "1.0.0"],
          ["traverse", "1.0.0"],
          ["urbanblocks", "1.0.0"],
          ["urbanrims", "1.3.0"],
          ["utility-fixtures", "1.0.0"],
        ],
        [urbanSeamSitePack],
      );
    },
  },
] satisfies readonly SiteEditionLink[];
