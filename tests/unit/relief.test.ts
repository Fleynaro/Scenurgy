import { parseWorldSeed, parseDurableId } from "@scenurgy/contracts";
import { ReliefSampler } from "@scenurgy/nature-pack";
import type { ReliefRecipe } from "@scenurgy/nature-pack";
import { describe, it, expect } from "vitest";

const terrain: ReliefRecipe = {
  seed: parseWorldSeed(41017),
  frame: parseDurableId("fixture:surface", "/frame"),
  featureKey: "base/valley",
  datumMm: 1000,
  bands: [
    { kind: "smooth", amplitudeMm: 6000, wavelengthM: 128 },
    { kind: "ridge", amplitudeMm: 2500, wavelengthM: 32 },
  ],
};
const points = [
  [0, 0],
  [-64, -64],
  [63, 19],
  [64, 19],
  [68719476759, -68719476700],
] as const;

describe("versioned reference relief", () => {
  it("matches independent digest and signed integer-mixer reference heights", async () => {
    // Reference vectors were derived independently with SHA-256, exact integer modulo
    // 2^32 arithmetic and Euclidean divmod; they do not call the production noise code.
    const model = await ReliefSampler.prepare(terrain);
    expect(points.map((p) => model.heightMm(p[0], p[1]))).toEqual([3036, 2061, 894, 846, 4219]);
    expect(model.bandCount).toBe(2);
    expect(model.digest).toMatch(/^[a-f0-9]{64}$/u);
  });
  it("isolates frame identity, feature addressing and the vertical datum", async () => {
    const a = await ReliefSampler.prepare(terrain);
    const moved = await ReliefSampler.prepare({
      ...terrain,
      frame: parseDurableId("world:other", "/frame"),
      datumMm: 1500,
    });
    const changed = await ReliefSampler.prepare({ ...terrain, seed: parseWorldSeed(41018) });
    const alternate = await ReliefSampler.prepare({ ...terrain, featureKey: "base/plateau" });
    for (const alt of [changed, alternate])
      expect(points.map((p) => alt.heightMm(p[0], p[1]))).not.toEqual(
        points.map((p) => a.heightMm(p[0], p[1])),
      );
    expect(a.digest).not.toBe(moved.digest);
    for (const p of points) expect(moved.heightMm(p[0], p[1]) - a.heightMm(p[0], p[1])).toBe(500);
  });
  it("detaches before asynchronous seed preparation and handles deliberately flat worlds", async () => {
    const bands = terrain.bands.map((b) => ({ ...b }));
    const pending = ReliefSampler.prepare({ ...terrain, bands });
    bands.length = 0;
    expect((await pending).heightMm(63, 19)).toBe(894);
    const flat = await ReliefSampler.prepare({ ...terrain, bands: [], datumMm: -37 });
    expect(points.map((p) => flat.heightMm(p[0], p[1]))).toEqual(points.map(() => -37));
    // Public callers cannot silently quantize a non-lattice point.
    expect(() => flat.heightMm(1.5, 0)).toThrow();
    expect(() => flat.heightMm(2 ** 40, 0)).toThrow();
  });
  it("rejects inputs outside the declared costs and representable elevation envelope", async () => {
    for (const bad of [
      { ...terrain, featureKey: "" },
      { ...terrain, datumMm: 4_000_001 },
      { ...terrain, datumMm: NaN },
      { ...terrain, bands: [{ kind: "smooth" as const, wavelengthM: 0, amplitudeMm: 0 }] },
    ])
      await expect(ReliefSampler.prepare(bad)).rejects.toMatchObject({
        code: "InvalidRequirement",
      });
    await expect(
      ReliefSampler.prepare({
        ...terrain,
        bands: [
          ...terrain.bands,
          ...terrain.bands,
          ...terrain.bands,
          ...terrain.bands,
          ...terrain.bands,
        ],
      }),
    ).rejects.toMatchObject({ code: "BudgetExceeded" });
  });
});
