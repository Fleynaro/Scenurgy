import { assetRecipeLimits, validateBuiltAsset, type GeometryBatch } from "@scenurgy/asset-sdk";
import { canonicalHash, parseLocalId } from "@scenurgy/contracts";
import { key } from "../passages/identity";
import { venatorLayoutBudget } from "./fit";
import type { buildVenatorLayout } from "./index";

/** Check actual fitted triangle/slot streams, not just plans or preview facts.
 * Use the intact layer so survey mode cannot hide invalid or missing surfaces. */
export async function auditVenatorLayout(result: Awaited<ReturnType<typeof buildVenatorLayout>>) {
  const geometry = result.complete.map((mesh, i): GeometryBatch => {
    if (!mesh.normals || !mesh.surfaces?.length) throw RangeError("Unowned ship layout draw");
    return {
      id: parseLocalId(`ship.${String(i)}`, "/venator-layout/geometry"),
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
  const catalog = await canonicalHash(["star-wars:venator-layout/v1"]);
  const recipe = {
    provider: key("fixed"),
    outputType: key("fixed"),
    catalog,
    packageDigest: catalog,
    dependencyFingerprint: catalog,
    recipeVersion: 1,
    construction: result.construction,
  };
  const n = venatorLayoutBudget.maxRecords;
  const digest = await canonicalHash(["scenurgy.recipe.v1", recipe], {
    ...assetRecipeLimits,
    maxBytes: n * 416,
    maxArrayItems: n,
    maxNodes: n * 24,
  });
  return validateBuiltAsset(
    { ...recipe, digest },
    { schemaVersion: 1, geometry, level: result.facts.LOD, recipe: digest },
    venatorLayoutBudget,
  );
}
