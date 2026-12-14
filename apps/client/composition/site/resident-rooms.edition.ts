import type { SiteEditionLink } from "./editions";
import { sampledRoomsCompanions } from "./sampled-rooms.edition";

/** Pinned resident graph and seated terrain. The aggregate writer and
 * editable import both require an independent grant for this exact lock. */
export const residentRoomsCatalog =
  "fe56dbf9d26ffe052495d4205f36d0db5740e136d44c777dad4f5f8046e6b8bb";

/** @returns The released Site roster with only the rooms and terrain
 * slots replaced. Do not obtain a mutable Standard or trust a file to
 * supply a provider, edition, or planner. */
export async function loadResidentRooms() {
  const [{ installPinnedSiteProviders }, { residentRooms }, { rootedSitePack }] = await Promise.all(
    [
      import("../site-installation"),
      import("@scenurgy/levels-pack/site-stock"),
      import("@scenurgy/settlement-pack/specialists/input"),
    ],
  );
  return installPinnedSiteProviders(
    sampledRoomsCompanions.filter(([name]) => name !== "habitat"),
    [residentRooms, rootedSitePack],
  );
}

export default [
  { catalog: residentRoomsCatalog, load: loadResidentRooms },
] satisfies readonly SiteEditionLink[];
