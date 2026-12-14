import type { AssetRecipeRecord } from "@scenurgy/asset-sdk";
import { assetRecipeLimits } from "@scenurgy/asset-sdk";
import {
  canonicalJson,
  ContractFault,
  decodeStrictJson,
  GenerationGateway,
  parseDurableId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import { planLevel, type LevelPlan } from "../plan/search";
import { address } from "../shell/assembly";
import { describeGate } from "../shell/gate-mechanism";
import { levelsEdition, levelsIds, levelsWorld } from "./catalog";
import { levelsAuthority, readLevelLayout, resolveLevelSeed } from "./input";

/** Derive exactly the requested link occurrences and rigid trajectories.
 * This is linear in the number of planned gates, not in the number of room
 * triangles; a first command must never need WebGL or a second shell build. */
export function gateInventory(plan: LevelPlan) {
  const controls = plan.links.flatMap((link) =>
    link.door === "none"
      ? []
      : [
          describeGate(
            { prefix: address(link), lod: levelsEdition.lod },
            link.a,
            link.door,
            link.open,
            ["link", link.id, "gate"],
          ),
        ],
  );
  return controls.length ? { schemaVersion: 1 as const, controls } : undefined;
}

/** An explicit host install link. No fallback from a v1/static recipe; an
 * object received from Models or an unreviewed draft cannot supply this pin. */
export async function levelsMechanismCapability() {
  const { catalog, packageDigest, recipeVersion, metadata, edition } =
    await levelsWorld("interactive");
  return {
    catalog,
    provider: levelsIds.provider,
    packageDigest,
    recipeVersion,
    read: async (recipe: AssetRecipeRecord) => {
      try {
        if (
          recipe.catalog !== catalog ||
          recipe.packageDigest !== packageDigest ||
          recipe.provider !== levelsIds.provider ||
          recipe.outputType !== levelsIds.type ||
          recipe.recipeVersion !== recipeVersion ||
          !("source" in recipe) ||
          typeof recipe.source !== "string" ||
          !("worldSeed" in recipe)
        )
          throw Error("Missing interactive source");
        const raw = decodeStrictJson(recipe.source);
        if (!raw || typeof raw !== "object" || !("world" in raw) || !("timeline" in raw))
          throw Error("Missing level address");
        const seed = parseWorldSeed(recipe.worldSeed);
        const authority = levelsAuthority({
          world: parseDurableId(raw.world, "/world"),
          timeline: parseDurableId(raw.timeline, "/timeline"),
          catalog,
          seed,
        });
        // An outer digest can match a re-sealed but inconsistent manifest.
        // Recover the authored graph under the original pin and graph budget.
        // The journal and session separately grant this owner and live head.
        const admission = await new GenerationGateway(metadata, authority).admit(recipe.source);
        if (admission.kind !== "Admitted" || admission.ir.effectiveSeed !== seed)
          throw Error("Unadmitted source");
        const layout = readLevelLayout(admission.ir);
        if (!layout) throw Error("Not the installed layout contract");
        const expected = gateInventory(
          planLevel({ ...layout, seed: await resolveLevelSeed(layout, edition.version, seed) }),
        );
        const saved = "mechanisms" in recipe ? recipe.mechanisms : undefined;
        if (
          canonicalJson(expected ?? null, assetRecipeLimits) !==
          canonicalJson(saved ?? null, assetRecipeLimits)
        )
          throw Error("Stale gate inventory");
        return expected;
      } catch {
        throw new ContractFault(
          "InvalidAsset",
          "/levels/mechanisms",
          "Retained gate inventory does not match the authored apertures",
        );
      }
    },
  } as const;
}
