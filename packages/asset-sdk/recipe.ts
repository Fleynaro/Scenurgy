import {
  canonicalHash,
  canonicalJson,
  ContractFault,
  defaultInputLimits,
  parseSymbol,
} from "@scenurgy/contracts";
import type { AssetRecipeRecord, PreparedAsset } from "./provider";

/** Prepared SDK assemblies may contain 8,192 checked records plus LOD references.
 * A collider with two local ids, a pose and box extents routinely exceeds 200 bytes.
 * Reserve up to 384 bytes and 24 scalar/container nodes per record for the aggregate
 * canonical envelope. External assignments still use the smaller gateway defaults.
 * The wire encoding and digest of any previously valid recipe remain identical. */
export const assetRecipeLimits = Object.freeze({
  ...defaultInputLimits,
  maxBytes: 8192 * 384,
  maxNodes: 8192 * 24,
});

/** @param value - Sealed recipe or bounded registry envelope crossing the worker boundary.
 * @returns Canonical recipe JSON with the public SDK's finite construction allowance. */
export function canonicalAssetRecipe(value: unknown): string {
  return canonicalJson(value, assetRecipeLimits);
}

/**
 * Read common pins from detached canonical data while preserving every
 * provider-owned field. This checks the durable envelope. Interpret and
 * validate construction before materializing the record.
 * @param raw - Plain recipe data that already passed a bounded JSON or clone boundary.
 * @param path - JSON pointer for envelope diagnostics.
 * @returns Complete canonical record with its typed common metadata.
 */
export function decodeAssetRecipeRecord(raw: unknown, path = "/recipe"): AssetRecipeRecord {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw))
    throw new ContractFault("InvalidAsset", path, "Expected durable recipe data");
  const fields = raw as Readonly<Record<string, unknown>>;
  const { catalog, packageDigest, dependencyFingerprint, recipeVersion, construction, digest } =
    fields;
  if (
    typeof recipeVersion !== "number" ||
    !Number.isSafeInteger(recipeVersion) ||
    recipeVersion < 1 ||
    typeof construction !== "object" ||
    construction === null ||
    Array.isArray(construction)
  )
    throw new ContractFault("InvalidAsset", path, "Invalid durable recipe envelope");
  return {
    ...fields,
    provider: parseSymbol(fields.provider, path + "/provider"),
    ...(fields.outputType === undefined
      ? {}
      : { outputType: parseSymbol(fields.outputType, path + "/outputType") }),
    catalog: recipeDigest(catalog, path + "/catalog"),
    packageDigest: recipeDigest(packageDigest, path + "/packageDigest"),
    dependencyFingerprint: recipeDigest(dependencyFingerprint, path + "/dependencyFingerprint"),
    digest: recipeDigest(digest, path + "/digest"),
    recipeVersion,
    construction,
  };
}

/** @param input - Exact pin from stored recipe data. @param path - Field pointer. @returns Canonical SHA-256 digest. */
function recipeDigest(input: unknown, path: string): string {
  if (typeof input !== "string" || input.length !== 64 || !/^[a-f0-9]{64}$/u.test(input))
    throw new ContractFault("InvalidAsset", path, "Invalid durable recipe digest");
  return input;
}

/**
 * Pin the complete deterministic provider preparation. Job, writer and
 * branch fences belong to the invocation and never enter this recipe hash.
 * @param recipe - Plain prepared data with no self-referential digest field.
 * @returns Exact SHA-256 hash of the versioned canonical recipe.
 */
export function hashAssetRecipe(recipe: Omit<AssetRecipeRecord, "digest">): Promise<string> {
  return canonicalHash(["scenurgy.recipe.v1", recipe], assetRecipeLimits);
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
  canonicalAssetRecipe(value); // Establish the data-only boundary before cloning.
  const recipe = structuredClone(value);
  return { ...recipe, digest: await hashAssetRecipe(recipe) };
}
