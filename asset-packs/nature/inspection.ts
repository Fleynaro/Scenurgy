import type { Catalog } from "@scenurgy/contracts";
import type { RuleInspection } from "@scenurgy/generation/planning";
import { installedTerrain } from "@scenurgy/nature-pack/elevation/terrain-design";
import { installedTerrainPortals, portalIds } from "./specialists/portals/catalog";

/** @param metadata - Host-verified catalog. @param setting - Active discovery scope.
 * @returns Provenance for the matched terrain profile. These implementations supply direct
 * measurements, so neither a derived rule nor a firing is manufactured for the explorer. */
export async function inspect(
  metadata: Catalog,
  setting: string,
): Promise<RuleInspection | undefined> {
  if (setting === portalIds.setting && metadata.lock === (await installedTerrainPortals()).catalog)
    return {
      pack: "Nature",
      sources: { rock: "asset-packs/nature/specialists/portals/catalog.ts" },
    };
  if (metadata.packPin("nature") && metadata.lock === (await installedTerrain()).catalog)
    return {
      pack: "Nature",
      sources: { nature: "asset-packs/nature/specialists/elevation/terrain-design.ts" },
    };
  return undefined;
}
