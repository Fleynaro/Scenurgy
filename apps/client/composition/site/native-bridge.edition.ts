import type { SiteEditionLink } from "./editions";
import { nativeStandardPins } from "./native-connect.edition";

/** Separate retained edition; it cannot widen the already published dry reader. */
export const nativeBridgeCatalog =
  "a006a85884d5c6c124b380f8637b1377bfc57a9dc400ef0c9f24e70fd327eb22";
export default [
  {
    catalog: nativeBridgeCatalog,
    async load() {
      const [{ installPinnedSiteProviders }, { nativeBridgeSitePack }] = await Promise.all([
        import("../site-installation"),
        import("../transport/native-bridge-contract"),
      ]);
      return installPinnedSiteProviders(nativeStandardPins, [nativeBridgeSitePack]);
    },
  },
] satisfies readonly SiteEditionLink[];
