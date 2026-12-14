import { canonicalHash, parseWorldSeed } from "@scenurgy/contracts";
import { describe, expect, it } from "vitest";
import { terrainSampler } from "@scenurgy/nature-pack/elevation/terrain-design";
import { createTerrainRegion } from "../../../apps/client/terrain/terrain-region";
import { prepareTerrainVegetation } from "../../../apps/client/terrain/rendering/terrain-vegetation";
import type { TerrainVegetationMask } from "../../../apps/client/terrain/rendering/terrain-vegetation";

describe("committed terrain vegetation projection", () => {
  it("reconstructs pins on both sides, ignores residency order, and excludes complete wet rectangles", async () => {
    // Use the actual committed region and independent worker-like preparation.
    // An empty exclusion list here is explicit fixture evidence, not a default.
    const { authority } = await createTerrainRegion(parseWorldSeed("41017"));
    const mask: TerrainVegetationMask = {
      kind: "Complete",
      reliefPin: authority.pin,
      sourceDigest: await canonicalHash(["probe", "all dry"]),
      exclusions: [],
    };
    const host = await prepareTerrainVegetation(authority, mask);
    const worker = await prepareTerrainVegetation(
      structuredClone(authority),
      structuredClone(mask),
    );
    if (!host || !worker) throw new Error("Complete fixture should admit vegetation");
    const terrain = await terrainSampler(authority.seed, authority.catalog, authority.pin);
    const owner = { x: 0, z: 0 };
    worker.build({ x: 1, z: 0 });
    const emitted = worker.build(owner);
    const { featureScope, ...legacyPin } = host.expected(owner);
    expect(emitted).toMatchObject(legacyPin);
    expect(emitted.candidates.every((site) => site.key.startsWith(featureScope + "/"))).toBe(true);
    expect(emitted).toEqual(host.build(owner));
    for (const tree of emitted.candidates) {
      expect(tree.xM).toBeGreaterThanOrEqual(0);
      expect(tree.xM).toBeLessThan(64);
      expect(tree.heightMm).toBe(terrain.heightMm(tree.xM, tree.zM));
      expect(tree.zM * 1000 - tree.radiusMm).toBeGreaterThanOrEqual(0);
      expect(tree.zM * 1000 + tree.radiusMm).toBeLessThanOrEqual(64_000);
    }
    const tree = emitted.candidates[0];
    if (!tree) throw new Error("Positive fixture emitted no tree");
    const wet = await prepareTerrainVegetation(authority, {
      ...mask,
      sourceDigest: await canonicalHash(["probe", "wet at root"]),
      exclusions: [
        {
          kind: "Wet",
          minXMm: tree.xM * 1000 + tree.radiusMm,
          maxXMm: tree.xM * 1000 + tree.radiusMm,
          minZMm: tree.zM * 1000,
          maxZMm: tree.zM * 1000,
        },
      ],
    });
    // Tangency is an exclusion. The change must invalidate the checked ground
    // without inventing new site IDs or rerolling unrelated trees.
    expect(wet?.expected(owner).recipeDigest).toBe(host.expected(owner).recipeDigest);
    expect(wet?.expected(owner).groundDigest).not.toBe(host.expected(owner).groundDigest);
    expect(wet?.build(owner).candidates.some((candidate) => candidate.key === tree.key)).toBe(
      false,
    );
  });

  it("never turns missing water coverage, a stale relief pin, or out-of-domain demand into trees", async () => {
    const { authority } = await createTerrainRegion(parseWorldSeed("40"));
    expect(await prepareTerrainVegetation(authority)).toBeUndefined();
    const mask = {
      kind: "Complete",
      reliefPin: authority.pin,
      sourceDigest: "a".repeat(64),
      exclusions: [],
    } as const;
    await expect(
      prepareTerrainVegetation(authority, { ...mask, reliefPin: "0".repeat(64) }),
    ).rejects.toThrow(/stale/);
    await expect(
      prepareTerrainVegetation({ ...authority, catalog: "0".repeat(64) }, mask),
    ).rejects.toThrow(/lock/);
    const projection = await prepareTerrainVegetation(authority, mask);
    if (!projection) throw new Error("Expected projection");
    for (const bad of [
      { x: -2, z: 0 },
      { x: 1, z: 1 },
      { x: NaN, z: 0 },
    ]) {
      expect(() => projection.expected(bad)).toThrow(RangeError);
      expect(() => projection.build(bad)).toThrow(RangeError);
    }
    // A deliberately tiny host work budget cannot produce a partial tile.
    expect(() => projection.build({ x: 0, z: 0 }, { maxAttempts: 1 })).toThrow(/budget/i);
  });
});
