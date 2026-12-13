import type { SiteEditionLink } from "./editions";
import { nativeStandardPins } from "./native-connect.edition";

/** Exact two-height opt-in edition. Dry road, wet bridge and Standard retain
 * the same immutable recipes and cannot acquire the overpass writer. */
export const nativeOverpassCatalog =
  "eb94c9cf1895b776b251bea42bc5612da03c37d8a73429834ecd4e82868c6056";
export default [
  {
    catalog: nativeOverpassCatalog,
    async load() {
      const [{ installPinnedSiteProviders }, { nativeOverpassSitePack }] = await Promise.all([
        import("../site-installation"),
        import("../transport/native-overpass-contract"),
      ]);
      return installPinnedSiteProviders(nativeStandardPins, [nativeOverpassSitePack]);
    },
  },
] satisfies readonly SiteEditionLink[];
