import { assetRecipeLimits, validateBuiltAsset, type GeometryBatch } from "@scenurgy/asset-sdk";
import { canonicalHash } from "@scenurgy/contracts";
import { flightBudget, type buildHangarPiece } from "./assembly";
import { local, sym } from "./identity";
/** Full independent SDK audit for tests or an editor inspection. The host
 * need not recompute a recipe hash for every hover or preview frame. */
export async function verifyHangarDeck(deck: Awaited<ReturnType<typeof buildHangarPiece>>) {
  const geometry = deck.meshes.map((m, i): GeometryBatch => {
    if (!m.normals || !m.surfaces) throw RangeError("Unmapped flight deck batch");
    return {
      id: local("batch." + String(i)),
      mapping: { kind: "triplanar", metresPerUnit: 1 },
      indices: m.indices,
      positions: m.positions,
      normals: m.normals,
      surfaces: m.surfaces,
    };
  });
  const catalog = await canonicalHash(["star-wars:main-hangar-deck/v1"]);
  const data = {
    provider: sym("deck"),
    outputType: sym("part.deck"),
    catalog,
    dependencyFingerprint: catalog,
    packageDigest: catalog,
    recipeVersion: 1,
    construction: deck.construction,
  };
  const digest = await canonicalHash(["scenurgy.recipe.v1", data], {
    ...assetRecipeLimits,
    maxBytes: flightBudget.maxRecords * 416,
    maxArrayItems: flightBudget.maxRecords,
    maxNodes: flightBudget.maxRecords * 24,
  });
  return validateBuiltAsset(
    { ...data, digest },
    { schemaVersion: 1, recipe: digest, level: deck.facts.LOD, geometry },
    flightBudget,
  );
}
