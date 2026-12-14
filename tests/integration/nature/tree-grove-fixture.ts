import { canonicalHash, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import {
  ReliefSampler,
  ReliefVegetationGround,
  TerrainTileBuilder,
  VegetationDistribution,
} from "@scenurgy/nature-pack";
import type { VegetationCandidate } from "@scenurgy/nature-pack";
import {
  growthPresets,
  graft,
  prepareTree,
  buildTree,
  treeAtlas,
  treeLevels,
} from "@scenurgy/nature-pack/trees";

/** A review-only planting brief. It is intentionally NOT the small-crown
 * grant in the signed-flight projection. No generated locations are baked in;
 * the existing vegetation distribution owns all root addresses, the spacing
 * test and cross-cell competition. Nine cells share one final ground field.
 * @param rawSeed - Survey and planting key.
 * @param reversed - Mutate cell arrival order without touching site identity.
 * @returns Actual asset buffers, stock-level atlas ownership and draw inputs.
 */
export async function matureGrove(rawSeed: number, reversed = false) {
  const frame = parseDurableId("gallery:nature", ""),
    seed = parseWorldSeed(rawSeed);
  const relief = await ReliefSampler.prepare({
    frame,
    seed,
    featureKey: "gallery/grove-ground",
    datumMm: 0,
    bands: [
      { kind: "smooth", wavelengthM: 48, amplitudeMm: 3300 },
      { kind: "smooth", wavelengthM: 13, amplitudeMm: 430 },
    ],
  });
  const ground = await ReliefVegetationGround.prepare(relief, {
    min: { x: -3, z: -3 },
    max: { x: 3, z: 3 },
    attemptsPerCell: 64,
    exclusions: [],
  });
  const placement = await VegetationDistribution.prepare({
    frame,
    seed,
    featureKey: "gallery/grove",
    minRadiusMm: 640,
    maxRadiusMm: 1024,
    minSpacingMm: 4600,
    maxSlopePermille: 460,
  });
  const cells = Array.from({ length: 9 }, (_, i) => ({ x: (i % 3) - 1, z: Math.floor(i / 3) - 1 }));
  const terrain = new TerrainTileBuilder(relief);
  const tiles = (reversed ? cells.reverse() : cells).map((cell) => ({
    // Distribution rounds samples to metres. One segment per metre puts
    // every root exactly on the displayed vertex, not a second surface.
    ground: terrain.build(cell, 64),
    sites: placement.distribute(cell, ground).candidates,
  }));
  const get = (i: number) => {
    const profile = growthPresets[i];
    if (!profile) throw Error("Missing reference parameters");
    return profile.values;
  };
  const mixed = graft(get(7), get(8), 0.62, { seed: 625017, autumn: 0.53, leafDensity: 0.92 });
  const inputs = [get(0), get(1), get(3), mixed, get(19)];
  const catalogue = await canonicalHash(["review:mature", inputs]);
  const bucket = Array.from({ length: inputs.length }, () =>
    treeLevels.map(() => [] as VegetationCandidate[]),
  );
  for (const root of tiles.flatMap((t) => t.sites)) {
    // Sample weights, not a rule inside the provider. The fourth treatment
    // isn't a named species. Sparse snags must not silently grow leaves at
    // the horizon, even when the next batch is a green neighbouring stock.
    const q = root.priority % 19;
    const family = q < 5 ? 0 : q < 9 ? 1 : q < 13 ? 2 : q < 18 ? 3 : 4;
    const d = Math.hypot(root.xM - 32, root.zM - 32);
    const level = d < 10 ? 0 : d < 23 ? 1 : d < 43 ? 2 : d < 71 ? 3 : 4;
    const batch = bucket[family]?.[level];
    if (!batch) throw Error("Unbound treatment");
    batch.push(root);
  }
  const families = await Promise.all(
    inputs.map(async (shape, index) => {
      const recipe = await prepareTree(shape, catalogue);
      const atlas = treeAtlas(shape, 256);
      const batches = treeLevels.flatMap((level) => {
        const sites = bucket[index]?.[level];
        if (!sites?.length) return [];
        const { g, report } = buildTree(recipe, level);
        const matrices = new Float32Array(16 * sites.length);
        const colors = new Float32Array(4 * sites.length);
        // Reuse native tree coordinates, not a flattened plane or a decorative
        // skybox. Only yaw, maturity scale and tint vary inside the group.
        sites.forEach((site, i) => {
          const angle = (2 * Math.PI * (site.priority & 65535)) / 65536;
          const age = site.radiusMm / 1024;
          const x = Math.cos(angle) * age,
            z = Math.sin(angle) * age;
          const h = age * (0.89 + (0.26 * (site.priority >>> 16)) / 65536);
          matrices.set(
            [x, 0, -z, 0, 0, h, 0, 0, z, 0, x, 0, site.xM, site.heightMm / 1000, site.zM, 1],
            16 * i,
          );
          const tone = ((site.priority >>> 12) & 255) / 255;
          colors.set([0.72 + tone * 0.47, 0.88 + 0.19 * tone, 0.97 - 0.27 * tone, 1], 4 * i);
        });
        return [{ level, g, report, sites, matrices, colors }];
      });
      return { recipe, atlas, batches };
    }),
  );
  return { tiles, families };
}
