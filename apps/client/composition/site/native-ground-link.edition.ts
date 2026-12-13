import type { SiteEditionLink } from "./editions";
import { nativeStandardPins } from "./native-connect.edition";

/** Exact opt-in, preserving both prior flyover profiles and Standard archives. */
export const nativeGroundLinkCatalog =
  "dc97d84fff8985cccbb03681a03e6a5c59bd778273b10a3fa0e68f19c0cca92b";
export default [
  {
    catalog: nativeGroundLinkCatalog,
    async load() {
      const [{ installPinnedSiteProviders }, { nativeGroundLinkSitePack }] = await Promise.all([
        import("../site-installation"),
        import("../transport/native-ground-link-contract"),
      ]);
      return installPinnedSiteProviders(nativeStandardPins, [nativeGroundLinkSitePack]);
    },
  },
] satisfies readonly SiteEditionLink[];
