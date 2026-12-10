import { canonicalHash, canonicalJson } from "@scenurgy/contracts";
import type { AssetRecipeRecord, PreparedAsset } from "./provider";

/**
 * Pin the complete deterministic provider preparation. Job, writer and
 * branch fences belong to the invocation and never enter this recipe hash.
 * @param recipe - Plain prepared data with no self-referential digest field.
 * @returns Exact SHA-256 hash of the versioned canonical recipe.
 */
export function hashAssetRecipe(recipe: Omit<AssetRecipeRecord, "digest">): Promise<string> {
  return canonicalHash(["scenurgy.recipe.v1", recipe]);
}

/**
 * Capture a provider recipe before awaiting hashing. The caller may reuse its
 * local scratch objects after emission without changing the evidence.
 * @param value - Provider-specific prepared data extending the SDK contract.
 * @returns Detached prepared representation with a complete deterministic digest.
 */
export async function sealAssetRecipe<Prepared extends Omit<PreparedAsset, "digest">>(
  value: Prepared,
): Promise<Prepared & { readonly digest: string }> {
  canonicalJson(value); // Establish the data-only boundary before cloning.
  const recipe = structuredClone(value);
  return { ...recipe, digest: await hashAssetRecipe(recipe) };
}
