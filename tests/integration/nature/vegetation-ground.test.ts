import { parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import {
  ReliefSampler,
  ReliefVegetationGround,
  TerrainTileBuilder,
  VegetationDistribution,
} from "@scenurgy/nature-pack";
import type { ReliefGroundWindow, VegetationExclusion } from "@scenurgy/nature-pack";
import { expect, it, describe } from "vitest";

const frame = parseDurableId("fixture:terrain", "/frame"),
  seed = parseWorldSeed(41017),
  cell = { x: -1, z: 0 };
const window: ReliefGroundWindow = {
  min: { x: -3, z: -2 },
  max: { x: 1, z: 2 },
  attemptsPerCell: 20,
  exclusions: [],
};
const recipe = {
  frame,
  seed,
  featureKey: "valley/upland",
  minSpacingMm: 3000,
  minRadiusMm: 600,
  maxRadiusMm: 1500,
  maxSlopePermille: 1000,
};
const terrain = () =>
  ReliefSampler.prepare({
    frame,
    seed,
    featureKey: "base/valley",
    datumMm: 700,
    bands: [
      { kind: "smooth", amplitudeMm: 3500, wavelengthM: 90 },
      { kind: "ridge", amplitudeMm: 1500, wavelengthM: 41 },
    ],
  });

describe("pinned relief-backed ground projection", () => {
  it("places on actual fine mesh vertices and never rekeys sites when a coarse tile is built", async () => {
    const s = await terrain(),
      ground = await ReliefVegetationGround.prepare(s, window),
      dist = await VegetationDistribution.prepare(recipe);
    const before = dist.distribute(cell, ground),
      builder = new TerrainTileBuilder(s);
    const coarse = builder.build(cell, 4),
      fine = builder.build(cell, 64);
    expect(coarse.geometry.indices.length).toBeLessThan(fine.geometry.indices.length);
    expect(dist.distribute(cell, ground)).toEqual(before);
    const { positions: p, normals: n } = fine.geometry,
      measured = new Map<string, { heightMm: number; slope: number }>();
    for (let i = 0; i < p.length; i += 3) {
      const x = p[i],
        y = p[i + 1],
        z = p[i + 2],
        nx = n[i],
        ny = n[i + 1],
        nz = n[i + 2];
      if (
        x === undefined ||
        y === undefined ||
        z === undefined ||
        nx === undefined ||
        ny === undefined ||
        nz === undefined
      )
        throw new Error("Incomplete emitted mesh");
      measured.set([64 * cell.x + x, 64 * cell.z + z].join(","), {
        heightMm: Math.round(1000 * y),
        slope: (Math.hypot(nx, nz) * 1000) / ny,
      });
    }
    expect(before.candidates.length).toBeGreaterThan(5);
    for (const c of before.candidates) {
      const read = measured.get([c.xM, c.zM].join(","));
      if (!read) throw new Error("The accepted site missed the actual emitted terrain lattice");
      expect(c.heightMm).toBe(read.heightMm);
      const sample = ground.sample(c.xM, c.zM, c.radiusMm);
      if (sample?.kind !== "Supported") throw new Error("Accepted site lacks support");
      // Read physical gradient from emitted normals, not from the sampler's own height derivatives.
      expect(Math.abs(sample.slopePermille - read.slope)).toBeLessThanOrEqual(1.0001);
    }
  });
  it("rejects an actual emitted trunk tangent to a protected rectangle and preserves updated negative reads", async () => {
    const s = await terrain(),
      base = await ReliefVegetationGround.prepare(s, window),
      dist = await VegetationDistribution.prepare(recipe);
    const site = dist.distribute(cell, base).candidates[0];
    if (!site) throw new Error("Fixture needs an accepted anchor");
    const x = 1000 * site.xM + site.radiusMm,
      z = 1000 * site.zM;
    const rect: VegetationExclusion = {
      kind: "Protected",
      minXMm: x,
      maxXMm: x + 30,
      minZMm: z,
      maxZMm: z + 30,
    };
    const wet: VegetationExclusion = {
      kind: "Wet",
      minXMm: x,
      maxXMm: x + 30,
      minZMm: z,
      maxZMm: z + 30,
    };
    const mask = [wet, rect];
    const pending = ReliefVegetationGround.prepare(s, { ...window, exclusions: mask });
    mask.length = 0;
    const revised = await pending;
    expect(revised.digest).toBe(
      (await ReliefVegetationGround.prepare(s, { ...window, exclusions: [rect, wet] })).digest,
    );
    expect(revised.digest).not.toBe(base.digest);
    expect(revised.sample(site.xM, site.zM, site.radiusMm)).toEqual({ kind: "Protected" });
    expect(revised.sample(site.xM, site.zM, site.radiusMm - 1)?.kind).toBe("Supported");
    expect(dist.distribute(cell, revised).candidates.some((c) => c.key === site.key)).toBe(false);
    const flooded = await ReliefVegetationGround.prepare(s, { ...window, exclusions: [wet] });
    expect(flooded.sample(site.xM, site.zM, site.radiusMm)).toEqual({ kind: "Wet" });
  });
  it("does not confuse an axis-aligned bounding-box overlap with disc contact or missing coverage", async () => {
    const s = await terrain();
    // A 1 m trunk at the origin does not intersect the nearest corner (0.8,0.8).
    // It DOES touch (0.6,0.8); the 3/4/5 test distance is exactly representable in mm.
    const rect = (x: number): VegetationExclusion => ({
      kind: "Wet",
      minXMm: x,
      minZMm: 800,
      maxXMm: 1500,
      maxZMm: 1500,
    });
    const g = await ReliefVegetationGround.prepare(s, { ...window, exclusions: [rect(800)] });
    expect(g.sample(0, 0, 1000)?.kind).toBe("Supported");
    expect(
      (await ReliefVegetationGround.prepare(s, { ...window, exclusions: [rect(600)] })).sample(
        0,
        0,
        1000,
      ),
    ).toEqual({ kind: "Wet" });
    expect(g.sample(-192, 0, 1)).toBeUndefined(); // Footprint crosses the explicit coverage boundary.
    expect(g.attempts({ x: -4, z: 0 })).toBeUndefined();
    await expect(
      ReliefVegetationGround.prepare(s, {
        ...window,
        exclusions: Array.from({ length: 65 }, () => rect(800)),
      }),
    ).rejects.toThrow("At most 64");
    await expect(
      ReliefVegetationGround.prepare(s, { ...window, exclusions: [rect(1600)] }),
    ).rejects.toThrow("Invalid closed exclusion");
  });
});
