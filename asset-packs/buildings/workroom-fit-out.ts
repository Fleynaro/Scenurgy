import type { PackPin } from "@scenurgy/contracts";
import type { SiteFitOut } from "@scenurgy/settlement-pack/fit-out";
import type { SiteProviderPack } from "@scenurgy/settlement-pack/specialists/input";
import { siteWorkroomType, workroomSitePack } from "@scenurgy/settlement-pack/specialists/workroom";
import { fitDwelling } from "./fit-out";

/** @param interior - An independently linked partition/floor provider.
 * @param workroom - Exact neutral capability dependency, validated at installation.
 * @returns A Buildings-owned successor manifest. Only the already fitted
 * Habitable family acquires the shared type; nothing changes the native
 * stock rows, contact geometry or historical fitted dwelling manifest. */
export function fitWorkroom(interior: SiteFitOut, workroom: PackPin): SiteProviderPack {
  if (workroom.namespace !== workroomSitePack.namespace)
    throw RangeError("Expected exact workroom vocabulary before certifying a fitted home");
  const existing = fitDwelling(interior);
  return {
    ...existing,
    version: "1.1.1",
    dependencies: [...(existing.dependencies ?? []), workroom],
    symbols: existing.symbols.map((symbol) =>
      symbol.kind === "type" && symbol.id === "built:Habitable"
        ? { ...symbol, parents: [...(symbol.parents ?? []), siteWorkroomType] }
        : symbol,
    ),
  };
}
