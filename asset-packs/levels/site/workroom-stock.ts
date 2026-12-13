import type { PackPin } from "@scenurgy/contracts";
import type { SiteProviderPack } from "@scenurgy/settlement-pack/specialists/input";
import { siteWorkroomType, workroomSitePack } from "@scenurgy/settlement-pack/specialists/workroom";
import { legacyRoomsV11 } from "../site-stock";

/** @param workroom - Exact independently linked neutral role contract.
 * @returns A Levels-owned successor of the verified scalar rooms. Their
 * existing floor/support contracts qualify them for the common type. Keep
 * every constructor, native recipe and historical room reader unchanged. */
export function workroomRooms(workroom: PackPin): SiteProviderPack {
  if (workroom.namespace !== workroomSitePack.namespace)
    throw RangeError("Expected exact workroom vocabulary before certifying native rooms");
  return {
    ...legacyRoomsV11,
    version: "1.1.1",
    dependencies: [...(legacyRoomsV11.dependencies ?? []), workroom],
    symbols: legacyRoomsV11.symbols.map((symbol) =>
      symbol.kind === "type" && symbol.id === "rooms:Interior"
        ? { ...symbol, parents: [...(symbol.parents ?? []), siteWorkroomType] }
        : symbol,
    ),
  };
}
