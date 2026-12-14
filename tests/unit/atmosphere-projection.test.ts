import { describe, expect, it } from "vitest";
import { CanopyBuilder } from "@scenurgy/atmosphere-pack";
import { canonicalHash, parseSymbol, parseWorldSeed } from "@scenurgy/contracts";
import { sealAssetRecipe, validateBuiltAsset } from "@scenurgy/asset-sdk";

describe("atmospheric projection carrier", () => {
  it("verifies actual transferable geometry, exact budget, ignored optics and declining cost", async () => {
    const provider = new CanopyBuilder();
    // This test envelope exercises the normal SDK verifier without creating
    // a World entity or giving a presentation-only surface a gameplay catalog.
    const prepared = await sealAssetRecipe({
      provider: parseSymbol("fixture:Sky", "/provider"),
      packageDigest: await canonicalHash("sky-test"),
      catalog: await canonicalHash("fixture"),
      dependencyFingerprint: await canonicalHash([]),
      recipeVersion: 1,
      construction: provider.construction,
    });
    let previous = Infinity;
    for (const lod of prepared.construction.lods) {
      const built = provider.build(parseWorldSeed(17), lod.level);
      const batch = built.geometry;
      const report = validateBuiltAsset(prepared, {
        schemaVersion: 1,
        recipe: prepared.digest,
        level: lod.level,
        geometry: [batch],
      });
      expect(report.bytes).toBe(lod.maxBytes);
      expect(report.triangles).toBe(lod.maxTriangles);
      expect(report.triangles).toBeLessThan(previous);
      previous = report.triangles;
      expect(report.bounds).toEqual(prepared.construction.bounds);
      expect(batch.surfaces).toEqual([
        { firstIndex: 0, indexCount: batch.indices.length, slot: "radiance" },
      ]);
      expect(prepared.construction.slots[0]?.optical.kind).toBe("ignored");
      expect(prepared.construction.colliders[0]?.response).toBe("none");
      expect(lod.ports).toEqual([]);
      // All CCW triangles have positive area; their summed screen coverage
      // must also equal four square units, not merely attain all four corners.
      const pos = (i: number, axis: number) =>
        batch.positions[3 * (batch.indices[i] ?? -1) + axis] ?? NaN;
      let area = 0;
      for (let i = 0; i < batch.indices.length; i += 3) {
        const twice =
          (pos(i + 1, 0) - pos(i, 0)) * (pos(i + 2, 1) - pos(i, 1)) -
          (pos(i + 2, 0) - pos(i, 0)) * (pos(i + 1, 1) - pos(i, 1));
        expect(twice).toBeGreaterThan(0);
        area += twice / 2;
      }
      expect(area).toBeCloseTo(4, 6);
    }
    expect(prepared.construction.lods).toHaveLength(3);
  });

  it("preserves a wide seed across quality tiers and rejects unknown levels", () => {
    const provider = new CanopyBuilder();
    const seed = parseWorldSeed("340282366920938463463374607431768211454");
    const a = provider.build(seed, 0);
    for (const level of [0, 1, 2]) {
      const b = provider.build(seed, level);
      expect(b.noise).toEqual(a.noise);
      expect(b.noise.buffer).not.toBe(a.noise.buffer);
      expect(b.noise.byteLength).toBe(b.size * b.size * 4);
      expect(b.geometry.positions).toEqual(provider.build(seed, level).geometry.positions);
    }
    const next = parseWorldSeed("340282366920938463463374607431768211455");
    expect(provider.build(next, 0).noise).not.toEqual(a.noise);
    for (const level of [-1, 0.1, 3, NaN]) expect(() => provider.build(seed, level)).toThrow();
  });
});
