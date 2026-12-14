import type { AssetRecipeRecord } from "@scenurgy/asset-sdk";
import { levelsIds, levelsWorld } from "./catalog";

/** An explicit host install link. No fallback from a v1/static recipe; an
 * object received from Models or an unreviewed draft cannot supply this pin. */
export async function levelsMechanismCapability() {
  const { catalog, packageDigest, recipeVersion } = await levelsWorld("interactive");
  return {
    catalog,
    provider: levelsIds.provider,
    packageDigest,
    recipeVersion,
    read: (recipe: AssetRecipeRecord) => ("mechanisms" in recipe ? recipe.mechanisms : undefined),
  } as const;
}
