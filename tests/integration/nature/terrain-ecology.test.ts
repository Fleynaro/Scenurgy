import { parseWorldSeed } from "@scenurgy/contracts";
import { TerrainTileBuilder } from "@scenurgy/nature-pack";
import { describe, expect, it } from "vitest";
import { createUplandEcologyCache } from "../../../apps/client/terrain/generation/terrain-ecology";
import { terrainSampler } from "../../../apps/client/terrain/generation/terrain-design";
import { createTerrainRegion } from "../../../apps/client/terrain/terrain-region";
import { composeTerrainWater } from "../../../apps/client/terrain/physics/terrain-water-profile";

describe("decorative upland ecology", () => {
  it("reconstructs independent pins and keeps every trunk clear of BOTH actually rendered bank footprints", async () => {
    const { authority } = await createTerrainRegion(parseWorldSeed("41017"));
    const host = createUplandEcologyCache(),
      worker = createUplandEcologyCache();
    const requested = host(authority);
    // Demand sequence, object identity and camera focus are not ecology inputs.
    expect(host(structuredClone(authority))).toBe(requested);
    const [trusted, computed] = await Promise.all([requested, worker(structuredClone(authority))]);
    if (!trusted || !computed) throw new Error("Expected a closed preview region");
    const east = { x: 1, z: 0 };
    const tile = computed.build(east);
    expect(tile).toMatchObject(trusted.expected(east));
    expect(tile.candidates.length).toBeGreaterThan(0);
    const sampler = await terrainSampler(authority.seed, authority.catalog, authority.pin);
    const builder = new TerrainTileBuilder(sampler);
    for (const detail of [8, 16] as const) {
      const bank = builder.build(east, detail);
      const wet = composeTerrainWater(sampler, {
        cell: east,
        frame: bank.frame,
        samplerDigest: bank.samplerDigest,
        positions: bank.geometry.positions,
        indices: Uint16Array.from(bank.geometry.indices),
      });
      if (wet.kind !== "WaterMesh") throw new Error("This fixture must actually have water");
      // Read independent frame-space bounds from the displayed water vertices.
      // Checking just tree centres or one detail would miss shoreline contact.
      const xs: number[] = [],
        zs: number[] = [];
      for (let i = 0; i < wet.positions.length; i += 3) {
        xs.push((64 + Number(wet.positions[i])) * 1000);
        zs.push(Number(wet.positions[i + 2]) * 1000);
      }
      for (const tree of tile.candidates) {
        const x = tree.xM * 1000,
          z = tree.zM * 1000;
        const dx = Math.max(0, Math.min(...xs) - x, x - Math.max(...xs));
        const dz = Math.max(0, Math.min(...zs) - z, z - Math.max(...zs));
        expect(Math.hypot(dx, dz)).toBeGreaterThan(tree.radiusMm);
      }
    }
  });

  it("retires stale preparation, reports bounded outcomes, and retries after rejected authority", async () => {
    const a = (await createTerrainRegion(parseWorldSeed("41017"))).authority;
    const b = (await createTerrainRegion(parseWorldSeed("42"))).authority;
    const load = createUplandEcologyCache();
    const reasons: string[] = [];
    const stale = load(a, () => ({
      finish: (_outcome, reason) => {
        if (reason) reasons.push(reason);
      },
    }));
    const latest = load(b);
    expect(await stale).toBeUndefined();
    expect(reasons).toEqual(["Superseded"]);
    expect(await latest).toBeDefined();
    // Invalid authority and a broken exporter must not poison valid future loads.
    await expect(load({ ...a, pin: "0".repeat(64) })).rejects.toThrow(/recipe/);
    const work = load(a, () => {
      throw new Error("diagnostic only");
    });
    expect(await work).toBeDefined();
    expect(load(a)).toBe(work);
  });
});
