import { describe, it, expect } from "vitest";
import { createResolver, exteriorProviders } from "@scenurgy/generation-pack/providers";

const request = {
  id: "district:-12",
  seed: 9248,
  context: { era: "medieval", gothic: 0.5, royal: 0.9, scifi: 0.7, cost: 0.8 },
};
describe("Actual vector-world stock", () => {
  it("uses every native exterior pack rather than aliasing class names to proxies", () => {
    expect(new Set(exteriorProviders.map((p) => p.id.split(".")[0]))).toEqual(
      new Set([
        "buildings",
        "nature",
        "streetscape",
        "rural-stock",
        "public-space",
        "utilities",
        "transit-fixtures",
        "settlement",
      ]),
    );
  });
  for (const provider of exteriorProviders) {
    it(provider.id + " materializes at all three neighbourhood tiers", async () => {
      const classId = provider.classes[0];
      if (!classId) throw Error("Empty stock offer");
      const resolve = createResolver();
      let triangles = Infinity;
      for (const lod of [0, 1, 2] as const) {
        const result = await resolve({ ...request, classId, lod, providerId: provider.id });
        if (result.issue) throw Error(result.issue.message);
        const asset = result.asset;
        expect(asset.providerId).toBe(provider.id);
        expect(asset.max.y).toBeGreaterThan(asset.min.y);
        expect(asset.meshes.every((m) => m.material && m.part)).toBe(true);
        const count = asset.meshes.reduce((sum, m) => sum + m.indices.length / 3, 0);
        expect(count).toBeGreaterThan(0);
        expect(count).toBeLessThanOrEqual(triangles);
        triangles = count;
      }
    });
  }
  it("preserves real author overrides and independent context influences, including zero", async () => {
    const resolve = createResolver();
    const input = {
      ...request,
      classId: "commercial",
      lod: 2 as const,
      params: { width: 24.6, floors: 17, glazing: 0 },
    };
    const a = await resolve(input),
      b = await resolve({ ...input, context: { ...input.context, royal: 0, gothic: 0 } });
    expect(a.asset?.params).toMatchObject({
      ...input.params,
      baroque: 0.9,
      gothic: 0.5,
      scifi: 0.7,
      luxury: 0.8,
    });
    expect(b.asset?.params).toMatchObject({
      ...input.params,
      baroque: 0,
      gothic: 0,
      scifi: 0.7,
      luxury: 0.8,
    });
    expect(a.asset?.meshes.map((m) => m.color)).not.toEqual(b.asset?.meshes.map((m) => m.color));
    expect((await resolve({ ...input, maxWidth: 5 })).issue?.code).toBe("conflict");
    expect((await resolve({ ...input, params: { ignored: 1 } })).issue?.code).toBe("unsupported");
  });
  it("shares an in-flight woodland atlas, not a transferred buffer", async () => {
    const resolve = createResolver();
    const input = { ...request, classId: "tree", lod: 2 as const };
    const [a, b] = await Promise.all([resolve(input), resolve({ ...input, id: "sibling" })]);
    const tree = a.asset?.meshes[0];
    if (!tree) throw Error("Missing tree");
    expect(tree.surfaceMap?.width).toBe(256);
    expect(tree).toBe(b.asset?.meshes[0]);
    const first = tree.positions.slice();
    structuredClone(tree.positions, { transfer: [tree.positions.buffer] });
    const fresh = await resolve(input);
    expect(fresh.asset?.meshes[0]?.positions).toEqual(first);
  });
});
