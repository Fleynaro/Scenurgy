import type { SiteEditionLink } from "./editions";
import { nativeStandardPins } from "./native-connect.edition";

/** Separate exact opt-in writer: the staged-only and other archival editions stay unchanged. */
export const nativeCurveCatalog =
  "629708ef767db9cf428d769ed3720c52fec63adbc6aa86f2806e80d504202ac6";

/** @returns The exact regular Site, staged decks and connector provider for this edition only. */
export async function loadNativeCurveSite() {
  const [{ installPinnedSiteProviders }, { nativePortalPack }, { nativeCurvePack }] =
    await Promise.all([
      import("../site-installation"),
      import("../transport/retained-portals/contract"),
      import("../transport/curve-connector/contract"),
    ]);
  return installPinnedSiteProviders(nativeStandardPins, [nativePortalPack, nativeCurvePack]);
}

export default [
  { catalog: nativeCurveCatalog, load: loadNativeCurveSite },
] satisfies readonly SiteEditionLink[];
