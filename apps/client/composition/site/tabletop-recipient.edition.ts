import type { SiteEditionLink } from "./editions";
import type { FloorRecipientFamily } from "./floor-recipient-contract";

/** Explicit release of the exact native tabletop option. Earlier basic
 * cookware, room floors, powered kitchens and Standard are not aliases. */
export const joinedTabletopCatalog =
  "de66f3e7779ac376fdd27855c28667a01b47c8541a8532178f106fdebad636e8";

/** @returns Exact shared Site, fitted building and installed tabletop operations. */
export async function assembleJoinedTabletop() {
  const [
    { tabletopFurniture },
    { countertopPlacement, countertopKettleReceivers, placeCountertopKettles },
    { fitDwelling },
    { partitions },
    { installSiteProviders, regionalTechnologySitePack, relationalSourceSitePack },
    { readTabletopForRecipient },
  ] = await Promise.all([
    import("@scenurgy/furniture-pack/site-tabletop"),
    import("@scenurgy/indoor-props-pack/site-kettles"),
    import("@scenurgy/buildings-pack/fit-out"),
    import("@scenurgy/levels-pack/fit-out"),
    import("@scenurgy/settlement-pack/specialists"),
    import("./tabletop-recipient-support"),
  ]);
  const kit = await installSiteProviders([
    tabletopFurniture,
    placeCountertopKettles,
    fitDwelling(partitions),
    relationalSourceSitePack,
    regionalTechnologySitePack,
  ]);
  const pin = kit.metadata.packPin(placeCountertopKettles.namespace);
  if (!pin) throw Error("Exact countertop receiver package not installed");
  const link: FloorRecipientFamily = Object.freeze({
    clearance: countertopPlacement.clearance,
    receivers: Object.freeze(countertopKettleReceivers(pin)),
    support: readTabletopForRecipient,
  });
  return Object.freeze({ kit, link });
}

let cached: ReturnType<typeof assembleJoinedTabletop> | undefined;
/** @returns One retained installation promise in the current realm. */
export function loadJoinedTabletop() {
  return (cached ??= assembleJoinedTabletop().then((v) => {
    if (v.kit.metadata.lock !== joinedTabletopCatalog)
      throw Error("Wrong joined tabletop edition: " + v.kit.metadata.lock);
    return v;
  }));
}

export default [
  { catalog: joinedTabletopCatalog, load: async () => (await loadJoinedTabletop()).kit },
] satisfies readonly SiteEditionLink[];
