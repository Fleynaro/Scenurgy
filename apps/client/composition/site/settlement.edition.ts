import type { SiteInstallation } from "@scenurgy/settlement-pack/specialists/input";
import type { SiteEditionLink } from "./editions";

/** Exact reader for measured walks on the original local survey. */
export const routeCatalog = "b7469e8f2295e85880911ba9f1906b884fca95e6ca6beb14434bb2c50e62d47d";
/** Exact reader adding regional field defaults to measured walks. */
export const layeredCatalog = "98f69583f86de77c8893e280d9907380617f9abaef6a5c7c9c6410aad4af8a91";
/** Underlying survey for detached signed-road pages. */
export const roadPageCatalog = "c67002496534122db9b89c753ec6c02442f0a23f5933d0117e575c557cfe1203";
/** Explicit survey linking exterior premises and underground stock. */
export const districtCaveCatalog =
  "102ca9cb56d6be831319f65a68fcdee704fd0f2d0ff7fd28f2bc9f07f2d2c9bf";

/** @param fields - Whether this released reader explicitly includes regional field defaults.
 * @returns Linked measured walk providers. The reader registry also checks the released digest. */
async function measuredWalk(fields: boolean): Promise<SiteInstallation> {
  const [
    { districtSitePack, installSiteProviders, reachSitePack, strataSitePack },
    { promenadeSitePack },
  ] = await Promise.all([
    import("@scenurgy/settlement-pack/specialists/input"),
    import("@scenurgy/settlement-pack/specialists/course"),
  ]);
  const providers = [districtSitePack, reachSitePack, promenadeSitePack];
  if (fields) providers.push(strataSitePack);
  const kit = await installSiteProviders(providers);
  if (!kit.reaches || !kit.promenades || (kit.strata === true) !== fields)
    throw Error("Unlinked measured walk edition");
  return kit;
}

/** @returns The survey underlying the signed-road reader. Road bodies need their own grant. */
async function roadPages(): Promise<SiteInstallation> {
  const { installSiteProviders, habitatSitePack, layeredRoadSitePack } = await import(
    "@scenurgy/settlement-pack/specialists/input"
  );
  const kit = await installSiteProviders([habitatSitePack, layeredRoadSitePack]);
  if (!kit.layeredRoads) throw Error("Unlinked signed road edition");
  return kit;
}

/** @returns The measured walk, signed street and underground stock included in this reader. */
async function districtCave(): Promise<SiteInstallation> {
  const [
    {
      avenueSitePack,
      cavernSitePack,
      districtSitePack,
      installSiteProviders,
      reachSitePack,
      regionalSitePack,
      strataSitePack,
    },
    { promenadeSitePack },
    { siteBuildings },
  ] = await Promise.all([
    import("@scenurgy/settlement-pack/specialists/input"),
    import("@scenurgy/settlement-pack/specialists/course"),
    import("@scenurgy/buildings-pack/site"),
  ]);
  const kit = await installSiteProviders([
    districtSitePack,
    reachSitePack,
    promenadeSitePack,
    strataSitePack,
    regionalSitePack,
    avenueSitePack,
    cavernSitePack,
    siteBuildings,
  ]);
  if (
    !kit.reaches ||
    !kit.promenades ||
    !kit.strata ||
    !kit.regional ||
    !kit.avenues ||
    !kit.metadata.packPin("hollow") ||
    !kit.metadata.packPin("built")
  )
    throw Error("Unlinked district and cavern edition");
  return kit;
}

/** These bindings expose readers. Player and writer registrations grant their own operations. */
export default [
  { catalog: routeCatalog, load: () => measuredWalk(false) },
  { catalog: layeredCatalog, load: () => measuredWalk(true) },
  { catalog: roadPageCatalog, load: roadPages },
  { catalog: districtCaveCatalog, load: districtCave },
] satisfies readonly SiteEditionLink[];
