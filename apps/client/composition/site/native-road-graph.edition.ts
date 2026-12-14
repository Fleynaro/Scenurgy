import type { SiteEditionLink } from "./editions";
import { nativeStandardPins } from "./native-connect.edition";

/** A graph vocabulary, not a different implementation of either physical provider. */
export const roadGraphCatalog = "0c30e7bdd1e10eb7c87cb1b30bcb4c9666399af6d9737ad154ec15abfe900d80";

/** @returns The exact composition of existing stock and reviewed graph semantics. */
export async function loadRoadGraphSite() {
  const [
    { installPinnedSiteProviders },
    { nativePortalPack },
    { nativeCurvePack },
    { roadGraphPack },
  ] = await Promise.all([
    import("../site-installation"),
    import("../transport/retained-portals/contract"),
    import("../transport/curve-connector/contract"),
    import("../transport/road-graph/contract"),
  ]);
  return installPinnedSiteProviders(nativeStandardPins, [
    nativePortalPack,
    nativeCurvePack,
    roadGraphPack,
  ]);
}

export default [
  { catalog: roadGraphCatalog, load: loadRoadGraphSite },
] satisfies readonly SiteEditionLink[];
