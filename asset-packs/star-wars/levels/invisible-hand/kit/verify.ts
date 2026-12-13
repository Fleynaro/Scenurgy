import { assetRecipeLimits, validateBuiltAsset, type GeometryBatch } from "@scenurgy/asset-sdk";
import { canonicalHash } from "@scenurgy/contracts";
import { deckBudget, type buildDeckComponent } from "./assembly";
import { local, sym } from "./identity";
/** Full independent SDK audit for tests or an editor inspection. The host
 * need not recompute a recipe hash for every hover or preview frame. */
export async function verifyObservationDeck(deck: Awaited<ReturnType<typeof buildDeckComponent>>) {
  const geometry = deck.meshes.map((m, i): GeometryBatch => {
    if (!m.normals || !m.surfaces) throw RangeError("Unmapped deck batch");
    return {
      id: local("batch." + String(i)),
      mapping: { kind: "triplanar", metresPerUnit: 1 },
      indices: m.indices,
      positions: m.positions,
      normals: m.normals,
      surfaces: m.surfaces,
    };
  });
  const catalog = await canonicalHash(["star-wars:observation-deck/v1"]);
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
    maxBytes: deckBudget.maxRecords * 416,
    maxArrayItems: deckBudget.maxRecords,
    maxNodes: deckBudget.maxRecords * 24,
  });
  return validateBuiltAsset(
    { ...data, digest },
    { schemaVersion: 1, recipe: digest, level: deck.facts.LOD, geometry },
    deckBudget,
  );
}
