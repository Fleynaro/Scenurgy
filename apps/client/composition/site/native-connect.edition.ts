import type { SiteEditionLink } from "./editions";

/** v1 extends Standard 7bb1d19, without taking any new defaults installed since. */
export const nativeConnectCatalog =
  "785c2befe8538065100055c6e4bfc4ed9b169cd670a26e19317c30972c9bee16";
export const nativeStandardPins = [
  ["blockstreet", "1.0.0"],
  ["built", "1.0.0"],
  ["civic-fixtures", "1.0.0"],
  ["district", "1.0.0"],
  ["feeder", "1.0.0"],
  ["feederbranches", "1.0.0"],
  ["fold", "1.0.0-4500.205.either"],
  ["furnish", "1.0.0"],
  ["habitat", "1.5.0"],
  ["hollow", "1.1.0"],
  ["karst", "1.0.0"],
  ["move", "1.0.0"],
  ["orientation", "1.0.0"],
  ["palette", "1.1.0"],
  ["parcelinfill", "1.0.0"],
  ["props", "1.0.0"],
  ["regional", "1.0.0"],
  ["rift", "1.2.0-4500.205.either.4850.38"],
  ["rooms", "1.2.0"],
  ["rural-fittings", "1.0.0"],
  ["station-fixtures", "1.0.0"],
  ["street-fixtures", "1.1.0"],
  ["streetribbons", "1.0.0"],
  ["streetsections", "1.0.0"],
  ["traverse", "1.0.0"],
  ["urbanblocks", "1.0.0"],
  ["utility-fixtures", "1.0.0"],
] as const;

/** Retain this exact reader when a successor is published. A package with
 * matching display names, or the new Standard's lock, cannot be used instead. */
export default [
  {
    catalog: nativeConnectCatalog,
    async load() {
      const [{ installPinnedSiteProviders }, { nativeConnectSitePack }] = await Promise.all([
        import("../site-installation"),
        import("../transport/native-connect-contract"),
      ]);
      return installPinnedSiteProviders(nativeStandardPins, [nativeConnectSitePack]);
    },
  },
] satisfies readonly SiteEditionLink[];
