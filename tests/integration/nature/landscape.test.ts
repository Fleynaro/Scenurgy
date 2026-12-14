import { describe, expect, it } from "vitest";
import { parseWorldSeed } from "@scenurgy/contracts";
import { ReliefSampler, TerrainTileBuilder, terrainEdgeProfile } from "@scenurgy/nature-pack";
import { terrainRecipe, terrainDomain } from "@scenurgy/nature-pack/elevation/terrain-design";
import { LandscapeSampler } from "@scenurgy/nature-pack/landscape";
import { createTerrainRegion } from "../../../apps/client/terrain/terrain-region";

const recipe = (n = 41017) => terrainRecipe(parseWorldSeed(n));

describe("signed drainage field and climate", () => {
  it("extends an actual published and recovered surface without changing old triangles or halo normals", async () => {
    const { authority } = await createTerrainRegion(parseWorldSeed(487));
    const old = await ReliefSampler.prepare(terrainRecipe(authority.seed));
    expect(old.digest).toBe(authority.pin);
    const s = await LandscapeSampler.prepare(terrainRecipe(authority.seed), terrainDomain());
    expect(s.digest).not.toBe(old.digest);
    const a = new TerrainTileBuilder(old),
      b = new TerrainTileBuilder(s);
    for (const x of [-1, 0, 1]) {
      const c = { x, z: 0 };
      expect(b.build(c, 16).geometry).toEqual(a.build(c, 16).geometry);
      expect(terrainEdgeProfile(b.build({ x, z: -1 }, 8), "north")).toEqual(
        terrainEdgeProfile(a.build(c, 16), "south"),
      );
    }
    for (const x of [-65, 0, 129])
      for (const z of [-1, 26, 65]) {
        expect(s.heightMm(x, z)).toBe(old.heightMm(x, z));
        expect(s.sample(x, z).waterLevelMm).toBeUndefined();
      }
  });
  it("keeps signed climate and hydraulic stages deterministic, with shore, shelf, descent and dry strata", async () => {
    const seen = new Set<string>(),
      wet = new Set<string>();
    let low = Infinity,
      high = -Infinity,
      invalid = 0;
    for (const seed of [1, 70, 370, 19192, 42875, 92345, 1048576]) {
      const a = await LandscapeSampler.prepare(recipe(seed));
      const b = await LandscapeSampler.prepare(recipe(seed));
      expect(a.digest).toBe(b.digest);
      for (let i = -1024; i <= 1024; i += 3) {
        // Diagonal traverses multiple tributary axes, broad basins and high banks.
        const x = i * 7,
          z = -i * 3;
        const point = a.sample(x, z);
        if (point.heightMm !== b.heightMm(x, z)) invalid++;
        if (
          ![point.temperature, point.moisture, point.treeDensity, point.saturation].every(
            (v) => v >= 0 && v <= 1,
          )
        )
          invalid++;
        low = Math.min(low, point.heightMm);
        high = Math.max(high, point.heightMm);
        if (point.waterKind) {
          wet.add(point.waterKind);
          if (
            point.waterLevelMm !== point.stageMm ||
            point.waterLevelMm <= point.heightMm ||
            point.treeDensity !== 0
          )
            invalid++;
          if (point.waterKind === "lake" && point.waterLevelMm !== 3420) invalid++;
        } else {
          seen.add(point.biome);
          if (point.waterLevelMm !== undefined || point.stageMm > point.heightMm) invalid++;
        }
      }
    }
    expect(invalid).toBe(0);
    expect(seen).toEqual(
      new Set(["desert", "snow", "tundra", "steppe", "grassland", "forest", "jungle", "marsh"]),
    );
    expect(wet).toEqual(new Set(["estuary", "river", "lake", "cascade"]));
    expect(low).toBeLessThan(-5000);
    expect(high).toBeGreaterThan(65000);
  });
  it("changes climate without moving the bed, rejects unknown budgets and detaches the old domain", async () => {
    const r = recipe(77),
      d = { min: { x: 2, z: -3 }, maxExclusive: { x: 6, z: -1 } };
    const task = LandscapeSampler.prepare(r, d, { heat: -1 });
    d.min.x = 123;
    const a = await task,
      b = await LandscapeSampler.prepare(r, a.preserved, { heat: 1, moisture: 1 });
    expect(a.preserved?.min.x).toBe(2);
    expect(a.digest).not.toBe(b.digest);
    expect(a.heightMm(-456, 891)).toBe(b.heightMm(-456, 891));
    expect(a.sample(-456, 891).temperature).toBeLessThan(b.sample(-456, 891).temperature);
    await expect(LandscapeSampler.prepare(r, d)).rejects.toThrow(/rectangle/);
    await expect(LandscapeSampler.prepare(r, undefined, { uplift: NaN })).rejects.toThrow(
      /climate/,
    );
    await expect(LandscapeSampler.prepare({ ...r, datumMm: 3990000, bands: [] })).rejects.toThrow(
      /envelope/,
    );
    expect(() => a.sample(1 / 3, 124)).toThrow(/lattice/);
    expect(() =>
      new TerrainTileBuilder(a).build({ x: 0, z: 0 }, 16, { maxBandEvaluations: 5000 }),
    ).toThrow(/budget/i);
  });
  it("matches mixed-LOD edges at both limits of the signed address space", async () => {
    const s = await LandscapeSampler.prepare(recipe());
    const b = new TerrainTileBuilder(s);
    for (const x of [-(2 ** 31), 2 ** 31 - 2]) {
      const z = x < 0 ? 2 ** 31 - 1 : -(2 ** 31);
      const west = b.build({ x, z }, 8),
        east = b.build({ x: x + 1, z }, 16);
      expect(terrainEdgeProfile(west, "east")).toEqual(terrainEdgeProfile(east, "west"));
    }
  });
});
