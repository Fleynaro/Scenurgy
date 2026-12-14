import { expect } from "vitest";
import { hashAssetRecipe } from "@scenurgy/asset-sdk";
import { canonicalHash } from "@scenurgy/contracts";
import type { WorldReplayCheckpoint } from "@scenurgy/world";
import type { SiteRecord } from "@scenurgy/settlement-pack/specialists";

/** @param saved - Single initial survey. @param change - One change to the
 * construction only. @returns A physically loadable envelope with a consistent
 * recipe digest. The original receipt and its intent remain independent. */
export async function altered(
  saved: WorldReplayCheckpoint,
  change: (record: SiteRecord) => SiteRecord,
) {
  const batch = saved.batches[0];
  if (!batch) throw Error("Missing terrain batch");
  let changed = 0;
  const events = await Promise.all(
    batch.events.map(async (e) => {
      if (e.kind !== "Asset.Bind" || e.binding.recipe.outputType !== "site:Surface") return e;
      changed++;
      const { digest, ...prior } = e.binding.recipe;
      const original = prior.construction as SiteRecord;
      if (!original.siteSource) throw Error("Missing source");
      expect(await canonicalHash(original.siteSource.ir)).toBe(batch.outcome.hash);
      const recipe = { ...prior, construction: change(original) };
      const next = await hashAssetRecipe(recipe);
      expect(next).not.toBe(digest);
      return { ...e, binding: { ...e.binding, recipe: { ...recipe, digest: next } } };
    }),
  );
  expect(changed).toBe(1);
  return { ...saved, batches: [{ ...batch, events }] };
}
