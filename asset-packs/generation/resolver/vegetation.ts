import { checkedGalleryValues, type GalleryBuilder } from "@scenurgy/asset-sdk";
import {
  graft,
  growth,
  growthPresets,
  treeModel,
  woodlandTreeModels,
  treePortrait,
  projectTreeSeason,
  treeSeason,
  type Growth,
  type TreeSeason,
} from "@scenurgy/nature-pack/trees";
import { grass, shrub, rock, rosette } from "@scenurgy/nature-pack/understory";
import type { Provider, ResolveRequest, Values } from "../contracts";
import { dice } from "../core/geometry";
import { treeSeasonContext } from "../core/season";
import { assetResult, rejection } from "./assets";

const root = { x: 0, y: 0, z: 0 };

/**
 * @param woodland - Optional resolver-owned 256px image factory, never
 * shared across revisions or invoked by gallery inspection.
 * @returns The existing tree offer. Viewer tiers still select native growth
 * levels 2/3/4; only a footprint reservation needs to build all of them.
 */
function treeProvider(woodland?: ReturnType<typeof woodlandTreeModels>): Provider {
  return {
    id: "nature.branching-tree",
    classes: ["tree"],
    eras: ["medieval"],
    variableFootprint: true,
    build: (r) => Promise.resolve(shape(r, woodland)),
  };
}

// A stand needs a shared growing season. Derive nurseries from independent
// physical controls, never a named species, seed range or preset position.
// Bare, dying, flowering and autumn stock stay available via explicit pins;
// don't sprinkle all four through an otherwise healthy summer forest.
const living = growthPresets
  .map((p) => p.values)
  .filter((g) => g.leafDensity >= 0.55 && g.autumn < 0.4 && g.blossom < 0.4 && g.infection < 0.4);
const cold = living.filter((g) => g.needle > 0.7 && g.leader > 0.9 && g.upper > 0.6);
const warm = living.filter(
  (g) => g.pinnate > 0.7 || g.trunkRadius > 1 || g.windsweep > 0.6 || g.rootExposure > 0.9,
);
const temperate = living.filter((g) => !warm.includes(g));

/** @param seed - Stock seed. @param warmth - Inherited climate.
 * @returns Selected nursery; variation is stable across all projections. */
function nursery(seed: number, warmth: number) {
  // Probabilistic ecotone: changing warmth gradually replaces cohorts rather
  // than switching an entire district when an arbitrary threshold is crossed.
  return dice(seed, "specialist") < Math.abs(2 * warmth - 1)
    ? warmth < 0.5
      ? cold
      : warm
    : temperate;
}

/** @param seed - Native tree template seed. @param pool - Climate cohort.
 * @param params - Final native pins. @returns The complete shared phenotype. */
function treeRecipe(seed: number, pool: readonly Growth[], params?: Values) {
  const a = pool[Math.floor(dice(seed, "crown") * pool.length)];
  // Don't graft wide scaffold forks onto a terminal plume, or needle sprays
  // into a large-leaf crown, unless a director explicitly asks for a hybrid.
  const donors =
    a &&
    pool.filter(
      (g) => Math.abs(g.pinnate - a.pinnate) < 0.5 && Math.abs(g.needle - a.needle) < 0.5,
    );
  const b = donors?.[Math.floor(dice(seed, "scaffold") * donors.length)];
  if (!a || !b) throw Error("Missing tree morphology");
  const hybrid = graft(a, b, 0.05 + 0.3 * dice(seed, "hybrid"));
  return growth({ ...hybrid, seed: 1 + Math.floor(dice(seed, "tree") * 999999), ...params });
}

/** @returns Bounded worker-session cache. The stock key depends on the
 * selected climate pool, never on a moving camera or a raw position.
 * A continuous warmth field still has only three distinct nursery pools. */
export function portraits() {
  const cache = new Map<string, ReturnType<typeof treePortrait>>();
  return (seed: number, warmth = 0.5, params?: Values, season?: TreeSeason) => {
    const pool = nursery(seed, warmth);
    const sample = treeSeason(treeSeasonContext(season));
    const key = JSON.stringify([
      seed,
      pool === temperate ? 0 : pool === cold ? 1 : 2,
      params,
      ...(sample ? [sample] : []),
    ]);
    let portrait = cache.get(key);
    if (!portrait) {
      portrait = treePortrait(treeRecipe(seed, pool, params), params !== undefined, sample);
      const oldest = cache.keys().next().value;
      if (cache.size >= 64 && oldest !== undefined) cache.delete(oldest);
      cache.set(key, portrait);
    }
    return portrait;
  };
}

/** @param r - Admitted stock request.
 * @param woodland - Optional private atlas factory owned by the resolver.
 * @returns One checked, worker-local representation. */
function shape(r: ResolveRequest, woodland?: ReturnType<typeof woodlandTreeModels>) {
  const warmth = r.context?.warmth ?? 0.5;
  if (!Number.isFinite(warmth) || warmth < 0 || warmth > 1)
    return rejection(r, "invalid", "Tree warmth must be between 0 and 1");
  let season;
  try {
    season = treeSeason(treeSeasonContext(r.context));
  } catch {
    return rejection(r, "invalid", "Tree winter and snow must be between 0 and 1");
  }
  let recipe;
  try {
    recipe = treeRecipe(r.seed, nursery(r.seed, warmth), r.params);
  } catch (error) {
    return rejection(
      r,
      "unsupported",
      error instanceof Error ? error.message : "Invalid tree controls",
    );
  }
  const level = ([2, 3, 4] as const)[r.lod];
  // Multi-tier clearance checks reuse only the identical summer raster.
  // Normal one-tier trees avoid extra retention; each tier's geometry still
  // passes its own native stock and reserve admission.
  const model = r.reserveLods && woodland
    ? woodland(recipe, level)
    : treeModel(recipe, level, 256);
  const checked = assetResult(r, "nature.branching-tree", recipe, model.meshes, 0, root);
  // The trunk carries this template. The canopy is a clearance envelope,
  // not dozens of square metres of foundation requiring a level cliff.
  if (!checked.asset) return checked;
  // The measured summer fit is the lease, even if leaf triangles disappear.
  // Seasonal projection only removes/reindexes triangles or changes reflectance.
  const visible = season ? projectTreeSeason(model, recipe, season) : model;
  return {
    asset: { ...checked.asset, meshes: visible.meshes, bearingRadius: recipe.trunkRadius },
  };
}

/** @param classId - Request vocabulary. @param card - Actual native foliage or rock geometry.
 * @returns Stock anchored at soil level, not the lowest root or buried vertex. */
function understory(classId: string, card: GalleryBuilder): Provider {
  const id = "nature." + card.id;
  return {
    id,
    classes: [classId],
    eras: ["medieval"],
    variableFootprint: true,
    async build(r) {
      const preset = card.presets[Math.floor(dice(r.seed, id) * card.presets.length)];
      if (!preset) return rejection(r, "failed", "Missing understory morphology");
      const seed = card.fields.find((f) => f.key === "seed");
      if (seed?.kind !== "range") return rejection(r, "failed", "Missing native scatter seed");
      let recipe: Values;
      try {
        recipe = checkedGalleryValues(card, {
          ...preset.values,
          seed: seed.min + Math.floor(dice(r.seed, id + ":shape") * (seed.max - seed.min + 1)),
          detail: r.lod + 1,
          ...r.params,
        });
      } catch (error) {
        return rejection(
          r,
          "unsupported",
          error instanceof Error ? error.message : "Invalid understory controls",
        );
      }
      const model = await card.build(recipe);
      return assetResult(r, id, recipe, model.meshes, 0, root);
    },
  };
}
const understoryProviders = [
  understory("shrub", shrub.gallery),
  understory("grass", grass.gallery),
  understory("rock", rock.gallery),
  understory("flower", rosette.gallery),
];

/** Stable metadata and ordinary standalone builds need no retained atlas. */
export const vegetationProviders: readonly Provider[] = [treeProvider(), ...understoryProviders];

/** @returns The same stock with private per-resolver texture ownership. */
export function createVegetationProviders(): readonly Provider[] {
  return [treeProvider(woodlandTreeModels()), ...understoryProviders];
}
