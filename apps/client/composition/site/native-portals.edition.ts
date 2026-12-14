import type { SiteEditionLink } from "./editions";
import { nativeStandardPins } from "./native-connect.edition";

/** New staged custody; never amend Standard or any retained one-append edition. */
export const nativePortalCatalog =
  "cdc01b29e01b332a373cd44c105a086cc38f59a9f1194acdf2d5d7f8fc5e4545";

/** @returns The exact opt-in settings, without active gallery/default registration. */
export async function loadNativePortalSite() {
  const [{ installPinnedSiteProviders }, { nativePortalPack }] = await Promise.all([
    import("../site-installation"),
    import("../transport/retained-portals/contract"),
  ]);
  return installPinnedSiteProviders(nativeStandardPins, [nativePortalPack]);
}

export default [
  { catalog: nativePortalCatalog, load: loadNativePortalSite },
] satisfies readonly SiteEditionLink[];
