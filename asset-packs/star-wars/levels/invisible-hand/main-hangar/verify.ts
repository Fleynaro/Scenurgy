import {
  assetRecipeLimits,
  validateBuiltAsset,
  type AssetConstruction,
  type GalleryMesh,
  type GeometryBatch,
} from "@scenurgy/asset-sdk";
import { canonicalHash } from "@scenurgy/contracts";
import { key, local } from "./identity";
import { mainBudget } from "./assembly";
import type { HangarLod } from "./controls";
/** Audit the actual intact drawing rather than an inspection projection.
 * @returns Independent SDK geometry and range validation. */
export async function verifyMainHangar(r: {
  complete: readonly GalleryMesh[];
  construction: AssetConstruction;
  facts: { LOD: HangarLod };
}) {
  const geometry = r.complete.map((m, i): GeometryBatch => {
    if (!m.surfaces || !m.normals) throw RangeError("Missing main hangar material owners");
    return {
      id: local("batch." + String(i)),
      indices: m.indices,
      positions: m.positions,
      normals: m.normals,
      surfaces: m.surfaces,
      ...(m.colors ? { colors: m.colors } : {}),
      mapping: m.surfaceMap
        ? { kind: "uv0", uv: m.surfaceMap.uv }
        : { kind: "triplanar", metresPerUnit: 1 },
    };
  });
  const catalog = await canonicalHash(["star-wars:main-hangar/v1"]);
  const data = {
    provider: key("resident"),
    outputType: key("part.shell"),
    catalog,
    dependencyFingerprint: catalog,
    packageDigest: catalog,
    recipeVersion: 1,
    construction: r.construction,
  };
  const n = mainBudget.maxRecords,
    digest = await canonicalHash(["scenurgy.recipe.v1", data], {
      ...assetRecipeLimits,
      maxBytes: n * 416,
      maxArrayItems: n,
      maxNodes: n * 24,
    });
  return validateBuiltAsset(
    { ...data, digest },
    { schemaVersion: 1, recipe: digest, level: r.facts.LOD, geometry },
    mainBudget,
  );
}
