import type { SiteEditionLink } from "./editions";
import { nativeStandardPins } from "./native-connect.edition";

/** Exact opt-in, preserving the old independent-overpass and Standard readers. */
export const nativeApproachCatalog =
  "96cc8fb27e7166aa3a87ba29b5eb2deaf6dfbc91049988985bc7f97fe99cda78";
export default [
  {
    catalog: nativeApproachCatalog,
    async load() {
      const [{ installPinnedSiteProviders }, { nativeApproachSitePack }] = await Promise.all([
        import("../site-installation"),
        import("../transport/native-approach-contract"),
      ]);
      return installPinnedSiteProviders(nativeStandardPins, [nativeApproachSitePack]);
    },
  },
] satisfies readonly SiteEditionLink[];
