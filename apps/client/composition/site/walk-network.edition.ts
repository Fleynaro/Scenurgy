import type { SiteEditionLink } from "./editions";
import type { SiteInstallation } from "@scenurgy/settlement-pack/specialists/input";

/** Exact archive and worker edition for counted pedestrian districts. */
export const walkNetworkCatalog =
  "0c016d2fe81419bfb041ab19a053c6b35ed97ba4dd79fe7338b2e27bdc04faf6";

/** @returns The independently registered vocabulary and stock for this authoring tool. */
export async function buildWalkNetworkSite(): Promise<SiteInstallation> {
  const [
    {
      districtSitePack,
      riparianSitePack,
      traverseSitePack,
      walkNetworkSitePack,
      installSiteProviders,
    },
    { siteBuildings },
  ] = await Promise.all([
    import("@scenurgy/settlement-pack/specialists/input"),
    import("@scenurgy/buildings-pack/site"),
  ]);
  const edition = await installSiteProviders([
    districtSitePack,
    riparianSitePack,
    traverseSitePack,
    walkNetworkSitePack,
    siteBuildings,
  ]);
  if (!edition.walkNetworks) throw Error("Unlinked walk network");
  return edition;
}

export default [
  { catalog: walkNetworkCatalog, load: buildWalkNetworkSite },
] satisfies readonly SiteEditionLink[];
