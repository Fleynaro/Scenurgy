import { assetRecipeLimits, validateBuiltAsset, type GeometryBatch } from "@scenurgy/asset-sdk";
import { canonicalHash } from "@scenurgy/contracts";
import { key, local, stationSymbols } from "../death-star/station/identity";
import { terrainSymbols } from "./terrain";
import { budget, type buildMustafar } from "./layout";

/** @param site - Completed connected model with unmasked mesh streams.
 * @returns SDK validation of the transformed contact owners, semantic
 * surface ranges and every triangle. This local audit is not a World pin. */
export async function verifyMustafar(site: Awaited<ReturnType<typeof buildMustafar>>) {
  const geometry = site.complete.map((draw, i): GeometryBatch => {
    if (!draw.normals || !draw.surfaces) throw RangeError("Missing occurrence normals or owners");
    return {
      id: local("batch." + String(i)),
      positions: draw.positions,
      normals: draw.normals,
      indices: draw.indices,
      surfaces: draw.surfaces,
      ...(draw.colors ? { colors: draw.colors } : {}),
      mapping: draw.surfaceMap
        ? { kind: "uv0", uv: draw.surfaceMap.uv }
        : { kind: "triplanar", metresPerUnit: 1 },
    };
  });
  const catalog = await canonicalHash([...stationSymbols, ...terrainSymbols]);
  const record = {
    provider: key("resident"),
    catalog,
    packageDigest: catalog,
    dependencyFingerprint: await canonicalHash(site.settings),
    recipeVersion: 1,
    construction: site.construction,
  };
  // The complete site carries every occurrence rather than one recipe.
  // Use the same finite local envelope as the assembly, never loosen the
  // global acceptance limits on persisted assets or wire manifests.
  const digest = await canonicalHash(["scenurgy.recipe.v1", record], {
    ...assetRecipeLimits,
    maxArrayItems: budget.maxRecords,
    maxNodes: budget.maxRecords * 24,
    maxBytes: budget.maxRecords * 384,
  });
  return validateBuiltAsset(
    { ...record, digest },
    { schemaVersion: 1, recipe: digest, level: site.settings.lod, geometry },
    budget,
  );
}
