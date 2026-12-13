import type { SiteEditionLink } from "./editions";
import { sampledRoomsCompanions } from "./sampled-rooms.edition";

/** Separate import grant for the already released resident room stock and
 * bend-aware terrain. Never infer this lock from the presence of a crossing. */
export const bendSettlementCatalog =
  "e8ecebda832df3565da87933e876f343517987a793438e2afbfbfa12687719f1";

/** @returns The same pinned roster in the author, Worker and Continue.
 * Neither the previous room survey nor Highland Brook is upgraded on read. */
export async function loadBendSettlement() {
  const [{ installPinnedSiteProviders }, { residentRooms }, { bendSitePack }] = await Promise.all([
    import("../site-installation"),
    import("@scenurgy/levels-pack/site-stock"),
    import("@scenurgy/settlement-pack/specialists/input"),
  ]);
  return installPinnedSiteProviders(
    sampledRoomsCompanions.filter(([name]) => name !== "habitat"),
    [residentRooms, bendSitePack],
  );
}
export default [
  { catalog: bendSettlementCatalog, load: loadBendSettlement },
] satisfies readonly SiteEditionLink[];
