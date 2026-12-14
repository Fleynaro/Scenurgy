import type { SiteEditionLink } from "./editions";
import { nativeStandardPins } from "./native-connect.edition";

/** Only this reviewed catalog admits resident stair contacts on named
 * curved interiors. An archived Standard world cannot acquire them. */
export const walkableRoomsCatalog =
  "6114b01bd0fdf0592905c3db5a74a1f93c180623f9f6a467b2bb84c82566d806";

/** @returns The same bounded stock and semantic set on the author, Worker
 * and cold Player. Never infer a reader from the mere presence of a graph. */
export async function loadWalkableRooms() {
  const [{ installPinnedSiteProviders }, { walkableRooms }] = await Promise.all([
    import("../site-installation"),
    import("@scenurgy/levels-pack/site-stock"),
  ]);
  return installPinnedSiteProviders(
    nativeStandardPins.filter(([namespace]) => namespace !== "rooms"),
    [walkableRooms],
  );
}

export default [
  { catalog: walkableRoomsCatalog, load: loadWalkableRooms },
] satisfies readonly SiteEditionLink[];
