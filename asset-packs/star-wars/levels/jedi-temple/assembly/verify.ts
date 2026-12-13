import { assetRecipeLimits, validateBuiltAsset, type GeometryBatch } from "@scenurgy/asset-sdk";
import { canonicalHash, parseLocalId } from "@scenurgy/contracts";
import { symbol } from "../halls/identity";
import { templeBudget } from "./fitting";
import type { buildTempleAssembly } from "./builder";

/** Full SDK check of the *intact* assembly. This diagnostic has a wider
 * local document envelope than an individual recipe because the view owns
 * every module at once. Never substitute it for a World save or authorize
 * a less restrictive gallery limit. Renderer-only textures are additionally
 * counted during LevelAssembly.append, before survey masking.
 * @param temple - Completed, fitted module set.
 * @returns Measured geometry and semantic validation report. */
export async function verifyTempleAssembly(
  temple: Awaited<ReturnType<typeof buildTempleAssembly>>,
) {
  const geometry = temple.complete.map((m, i): GeometryBatch => {
    if (!m.normals || !m.surfaces) throw RangeError("Unattributed Temple batch");
    return {
      id: parseLocalId("batch." + String(i), "/jedi-temple/assembly"),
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
  const catalog = await canonicalHash(["star-wars:jedi-temple-assembly/v1"]);
  const record = {
    provider: symbol("resident"),
    catalog,
    packageDigest: catalog,
    dependencyFingerprint: await canonicalHash(temple.settings),
    recipeVersion: 1,
    construction: temple.construction,
  };
  const n = templeBudget.maxRecords;
  const digest = await canonicalHash(["scenurgy.recipe.v1", record], {
    ...assetRecipeLimits,
    maxArrayItems: n,
    maxNodes: n * 24,
    maxBytes: n * 384,
  });
  return validateBuiltAsset(
    { ...record, digest },
    { schemaVersion: 1, recipe: digest, level: temple.settings.lod, geometry },
    templeBudget,
  );
}
