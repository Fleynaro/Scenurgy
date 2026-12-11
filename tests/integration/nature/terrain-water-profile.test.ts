import { parseWorldSeed } from "@scenurgy/contracts";
import { ReliefSampler, TerrainTileBuilder } from "@scenurgy/nature-pack";
import { describe, expect, it } from "vitest";
import { terrainRecipe } from "../../../apps/client/terrain/generation/terrain-design";
import {
  composeTerrainWater,
  containsTerrainWater,
  terrainWaterExclusion,
  planTerrainWater,
} from "../../../apps/client/terrain/physics/terrain-water-profile";
import type { TerrainWater } from "../../../apps/client/terrain/physics/terrain-water-profile";
/** Reuse the exact game terrain and emitted mixed-resolution banks, not an artificial pond. */
async function fixture() {
  const sampler = await ReliefSampler.prepare(terrainRecipe(parseWorldSeed("41017")));
  const builder = new TerrainTileBuilder(sampler);
  const bank = (x: number, detail: 8 | 16) => {
    const tile = builder.build({ x, z: 0 }, detail);
    return {
      frame: tile.frame,
      samplerDigest: tile.samplerDigest,
      cell: tile.cell,
      positions: tile.geometry.positions,
      indices: Uint16Array.from(tile.geometry.indices),
    };
  };
  return { sampler, bank };
}
describe("offline upland water profile", () => {
  it("admits one measured positive depression, without an open water seam or an invented pond per tile", async () => {
    const { sampler, bank } = await fixture();
    expect(planTerrainWater(sampler)).toMatchObject({
      kind: "Planned",
      owner: { x: 1, z: 0 },
      request: { seedXM: 88, seedZM: 56, waterLevelMm: -2367 },
    });
    expect(planTerrainWater(sampler)).toBe(planTerrainWater(sampler));
    for (const d of [8, 16] as const) {
      const east = composeTerrainWater(sampler, bank(1, d));
      if (east.kind !== "WaterMesh")
        throw Error("Expected closed 41017 east lake; got " + east.kind + ":" + east.reason);
      expect(east.positions[1]).toBe(Math.fround(-2.367));
      expect(east.indices.length / 3).toBe(d === 8 ? 43 : 81);
      expect(east.areaM2).toBeGreaterThan(40);
      expect(east.volumeM3).toBeGreaterThan(5);
      expect(east.touchesTileBoundary).toBe(false);
      expect(containsTerrainWater(east, 24, 56)).toBe(true);
      expect(containsTerrainWater(east, 1, 1)).toBe(false);
      const box = terrainWaterExclusion(east);
      if (!box) throw Error("Missing actual wet footprint");
      for (let i = 0; i < east.positions.length; i += 3) {
        const xm = (64 + Number(east.positions[i])) * 1000,
          zm = Number(east.positions[i + 2]) * 1000;
        expect(xm).toBeGreaterThanOrEqual(box.minXMm);
        expect(xm).toBeLessThanOrEqual(box.maxXMm);
        expect(zm).toBeGreaterThanOrEqual(box.minZMm);
        expect(zm).toBeLessThanOrEqual(box.maxZMm);
      }
      for (const x of [0, -1]) {
        const other = composeTerrainWater(sampler, bank(x, d));
        expect(other).toEqual({ kind: "NoLocalLake", reason: "DifferentOwner" });
        expect(terrainWaterExclusion(other)).toBeUndefined();
      }
    }
  });
  it("rejects an out-of-domain bank or mismatched projection instead of certifying dry placement", async () => {
    const { sampler, bank } = await fixture(),
      ok = bank(0, 8);
    const missing: TerrainWater = composeTerrainWater(sampler, {
      ...ok,
      samplerDigest: "0".repeat(64),
    });
    expect(missing).toEqual({ kind: "Unknown", reason: "UnpinnedBank" });
    expect(() => containsTerrainWater(missing, 0, 0)).toThrow(/unresolved/);
    expect(() => terrainWaterExclusion(missing)).toThrow(/unresolved/);
    expect(composeTerrainWater(sampler, { ...ok, cell: { x: 0, z: 1 } })).toEqual({
      kind: "Unknown",
      reason: "OutsideDomain",
    });
  });
});
