import {
  assetRecipeLimits,
  validateBuiltAsset,
  type AssetConstruction,
  type GalleryMesh,
  type GeometryBatch,
} from "@scenurgy/asset-sdk";
import { canonicalHash, parseLocalId, parseSymbol } from "@scenurgy/contracts";
import type { PalaceControls } from "./controls";
import { palaceBudget } from "./assembly";

/** @param construction - All installed part frames and collider descriptors.
 * @param complete - The intact batches before inspection masking.
 * @param c - The resolved input. @returns Independent SDK checks of the
 * actual resident geometry. A wide audit hash is opt-in: this whole-building
 * diagnostic never replaces individual provider recipes in the save system. */
export async function verifyTheedPalace(
  construction: AssetConstruction,
  complete: readonly GalleryMesh[],
  c: PalaceControls,
) {
  const geometry = complete.map((m, i): GeometryBatch => {
    if (!m.normals || !m.surfaces) throw RangeError("Incomplete palace surface data");
    return {
      id: parseLocalId("batch." + String(i), ""),
      positions: m.positions,
      normals: m.normals,
      indices: m.indices,
      surfaces: m.surfaces,
      ...(m.colors ? { colors: m.colors } : {}),
      mapping: m.surfaceMap
        ? { kind: "uv0", uv: m.surfaceMap.uv }
        : { kind: "triplanar", metresPerUnit: 1 },
    };
  });
  const catalog = await canonicalHash(["star-wars:palace.resident/v1"]);
  const record = {
    provider: parseSymbol("star-wars:palace.resident", ""),
    catalog,
    packageDigest: catalog,
    dependencyFingerprint: await canonicalHash(c),
    recipeVersion: 1,
    construction,
  };
  const digest = await canonicalHash(["scenurgy.recipe.v1", record], {
    ...assetRecipeLimits,
    maxArrayItems: palaceBudget.maxRecords,
    maxNodes: palaceBudget.maxRecords * 24,
    maxBytes: palaceBudget.maxRecords * 384,
  });
  return validateBuiltAsset(
    { ...record, digest },
    { schemaVersion: 1, recipe: digest, level: c.lod, geometry },
    palaceBudget,
  );
}
