import { assetRecipeLimits, validateBuiltAsset, type GeometryBatch } from "@scenurgy/asset-sdk";
import { canonicalHash, parseLocalId } from "@scenurgy/contracts";
import { commandBridgeReason } from "./identity";
import type { buildCommandBridgeScene } from "./index";

export const commandBridgeBudget = {
  maxTriangles: 195_000,
  maxBytes: 29 * 1024 ** 2,
  maxRecords: 22_000,
  maxDraws: 720,
};

/** Check actual fitted triangle/slot streams, not just plans or preview facts.
 * Use the intact layer so survey mode cannot hide invalid or missing surfaces. */
export async function auditCommandBridge(
  result: Awaited<ReturnType<typeof buildCommandBridgeScene>>,
) {
  const geometry = result.complete.map((mesh, i): GeometryBatch => {
    if (!mesh.normals || !mesh.surfaces?.length) throw RangeError("Unowned command bridge draw");
    return {
      id: parseLocalId(`bridge.${String(i)}`, "/command-bridge/geometry"),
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
  const catalog = await canonicalHash(["star-wars:command-bridge/v1"]);
  const recipe = {
    provider: commandBridgeReason,
    outputType: commandBridgeReason,
    catalog,
    packageDigest: catalog,
    dependencyFingerprint: catalog,
    recipeVersion: 1,
    construction: result.construction,
  };
  const n = commandBridgeBudget.maxRecords;
  const digest = await canonicalHash(["scenurgy.recipe.v1", recipe], {
    ...assetRecipeLimits,
    maxBytes: n * 416,
    maxArrayItems: n,
    maxNodes: n * 24,
  });
  return validateBuiltAsset(
    { ...recipe, digest },
    { schemaVersion: 1, geometry, level: result.facts.LOD, recipe: digest },
    commandBridgeBudget,
  );
}
