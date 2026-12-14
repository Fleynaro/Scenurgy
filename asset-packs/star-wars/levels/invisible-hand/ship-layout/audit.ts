import { assetRecipeLimits, validateBuiltAsset, type GeometryBatch } from "@scenurgy/asset-sdk";
import { canonicalHash, parseLocalId } from "@scenurgy/contracts";
import { shipLayoutReason } from "./identity";
import { shipLayoutBudget } from "./assembly";
import type { buildInvisibleHandLayout } from "./builder";

/** Check actual fitted triangle/slot streams, not just plans or preview facts.
 * Use the intact layer so survey mode cannot hide invalid or missing surfaces. */
export async function auditShipLayout(
  result: Awaited<ReturnType<typeof buildInvisibleHandLayout>>,
) {
  const geometry = result.complete.map((mesh, i): GeometryBatch => {
    if (!mesh.normals || !mesh.surfaces?.length) throw RangeError("Unowned ship layout draw");
    return {
      id: parseLocalId(`ship.${String(i)}`, "/ship-layout/geometry"),
      positions: mesh.positions,
      normals: mesh.normals,
      indices: mesh.indices,
      surfaces: mesh.surfaces,
      ...(mesh.colors ? { colors: mesh.colors } : {}),
      mapping: mesh.surfaceMap
        ? { kind: "uv0", uv: mesh.surfaceMap.uv }
        : { kind: "triplanar", metresPerUnit: 1 },
    };
  });
  const catalog = await canonicalHash(["star-wars:ship-layout/v1"]);
  const recipe = {
    provider: shipLayoutReason,
    outputType: shipLayoutReason,
    catalog,
    packageDigest: catalog,
    dependencyFingerprint: catalog,
    recipeVersion: 1,
    construction: result.construction,
  };
  const n = shipLayoutBudget.maxRecords;
  const digest = await canonicalHash(["scenurgy.recipe.v1", recipe], {
    ...assetRecipeLimits,
    maxBytes: n * 416,
    maxArrayItems: n,
    maxNodes: n * 24,
  });
  return validateBuiltAsset(
    { ...recipe, digest },
    { schemaVersion: 1, geometry, level: result.facts.LOD, recipe: digest },
    shipLayoutBudget,
  );
}
