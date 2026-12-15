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
  it("chooses coherent canopy cohorts from local warmth without overriding explicit morphology", async () => {
    const resolve = createResolver();
    const input = { ...request, classId: "tree", lod: 2 as const };
    for (const seed of [0, -3, 8049217, 41258, 0x8000_0001]) {
      const tree = async (warmth?: number) => {
        const result = await resolve({
          ...input,
          seed,
          context: warmth === undefined ? {} : { warmth },
        });
        if (result.issue) throw Error(result.issue.message);
        return result.asset.params;
      };
      const ordinary = await tree();
      expect(ordinary).toEqual(await tree(0.5));
      expect(ordinary.pinnate).toBeLessThan(0.5);
      expect(ordinary.leafDensity).toBeGreaterThanOrEqual(0.55);
      expect(ordinary.autumn).toBeLessThan(0.4);
      expect((await tree(0)).needle).toBeGreaterThan(0.7);
      expect((await tree(1)).needle).toBeLessThan(0.5);
    }
    const pins = { leafDensity: 0, needle: 0, pinnate: 1, trunkRadius: 0.22 };
    const unusual = await resolve({ ...input, context: { warmth: 0 }, params: pins });
    expect(unusual.asset?.params).toMatchObject(pins);
    expect(unusual.asset?.bearingRadius).toBe(0.22);
  });
  it("reserves pinned plant overhangs independently of cached render order", async () => {
    const resolve = createResolver();
    for (const classId of ["tree", "rock", "grass", "flower", "shrub"]) {
      const point = { ...request, seed: 161, classId, lod: 2 as const };
      const far = await resolve(point);
      const plan = await resolve({ ...point, reserveLods: true });
      if (!far.asset || !plan.asset) throw Error("No geometry for " + classId);
      expect(plan.asset.anchor).toEqual(far.asset.anchor);
      expect(plan.asset.meshes.length).toBe(far.asset.meshes.length);
      for (const lod of [1, 0] as const) {
        const v = await resolve({ ...point, lod });
        if (!v.asset) throw Error(v.issue.message);
        for (const k of ["x", "y", "z"] as const) {
          expect(v.asset.min[k]).toBeGreaterThanOrEqual(plan.asset.min[k]);
          expect(v.asset.max[k]).toBeLessThanOrEqual(plan.asset.max[k]);
        }
      }
      const again = await resolve({ ...point, id: "sibling", reserveLods: true });
      expect(again.asset).toBe(plan.asset);
      expect((await resolve(point)).asset).toBe(far.asset);
    }
  });
  it("keeps compact stock through byte pressure and rebuilds a discarded crown identically", async () => {
    const resolve = createResolver();
    const template = async (classId: string, seed: number) => {
      const result = await resolve({ ...request, classId, seed, lod: 2 });
      if (result.issue) throw Error(result.issue.message);
      return result.asset;
    };
    const small = await template("entry-apron", 1);
    const first = await template("tree", 1);
    // 72 distinct trees alone charge >16 MiB in atlases. This crosses
    // only the byte ceiling; the first, inexpensive entry should outlive
    // the older crowns, and touching a crown makes it recent again.
    const recent = await template("tree", 2);
    for (let i = 3; i <= 72; i++) {
      await template("tree", i);
      if (i % 10 === 0) expect(await template("tree", 2)).toBe(recent);
    }
    expect(await template("entry-apron", 1)).toBe(small);
    const rebuilt = await template("tree", 1);
    expect(rebuilt).not.toBe(first);
    expect(rebuilt.meshes.map((m) => m.positions)).toEqual(first.meshes.map((m) => m.positions));
    expect(rebuilt.meshes.map((m) => m.indices)).toEqual(first.meshes.map((m) => m.indices));
  }, 20_000);
  it("uses ordinary LRU under entry pressure and refreshes a touched key", async () => {
    const resolve = createResolver();
    const apron = async (seed: number) => {
      const result = await resolve({ ...request, seed, classId: "entry-apron", lod: 2 });
      if (result.issue) throw Error(result.issue.message);
      return result.asset;
    };
    const first = await apron(1);
    const second = await apron(2);
    for (let i = 3; i <= 256; i++) await apron(i);
    expect(await apron(1)).toBe(first);
    await apron(257);
    expect(await apron(1)).toBe(first);
    expect(await apron(2)).not.toBe(second);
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

describe("Native urban envelopes", () => {
  for (const classId of ["apartment", "commercial"]) {
    it(
      classId + " projects diverse intrinsic finishes and physical heights without new draw passes",
      async () => {
        const resolve = createResolver();
        const facade: number[] = [],
          glazing: number[] = [],
          heights: number[] = [],
          gloss: number[] = [];
        let bytes = 0;
        for (const seed of [5, -29, 3029, 45671, 17, 914721, 81920, 683, 302, -53, 7010337]) {
          const input = {
            classId,
            seed,
            id: "holdout/" + String(seed),
            context: { cost: 0.53, era: "modern" },
            params: { floors: 19, width: 27, depth: 22 },
          };
          const close = await resolve({ ...input, lod: 0 });
          const far = await resolve({ ...input, lod: 2 });
          if (!close.asset || !far.asset) throw Error(close.issue?.message ?? far.issue?.message);
          expect(close.asset.anchor).toEqual(far.asset.anchor);
          expect(close.asset.params).toEqual(far.asset.params);
          const wall = close.asset.meshes.find((m) => m.part === "wall");
          const glass = close.asset.meshes.find((m) => m.part === "glass");
          if (!wall || !glass) throw Error("Missing physical facade stock");
          expect(far.asset.meshes.find((m) => m.part === "glass")?.color).toEqual(glass.color);
          facade.push(wall.color[0]);
          glazing.push(glass.color[2]);
          gloss.push(wall.roughness ?? 1);
          const vertices = wall.positions;
          let top = -Infinity;
          for (let i = 1; i < vertices.length; i += 3) top = Math.max(top, Number(vertices[i]));
          heights.push(top);
          for (const m of close.asset.meshes)
            bytes +=
              m.positions.byteLength +
              m.indices.byteLength +
              (m.normals?.byteLength ?? 0) +
              (m.colors?.byteLength ?? 0) +
              (m.surfaceMap?.rgba.byteLength ?? 0) +
              (m.surfaceMap?.uv.byteLength ?? 0);
        }
        const range = (n: number[]) => Math.max(...n) - Math.min(...n);
        expect(range(facade)).toBeGreaterThan(0.2);
        expect(range(glazing)).toBeGreaterThan(0.09);
        expect(range(gloss)).toBeGreaterThan(0.08);
        expect(range(heights)).toBeGreaterThan(2);
        // A sample of eleven tower shells must leave several MiB to streets and stock.
        expect(bytes).toBeLessThan(10 * 1024 * 1024);
      },
    );
    it(classId + " preserves explicitly pinned appearance in the emitted mesh", async () => {
      const params = {
        customColours: true,
        wallColour: 0x985843,
        trimColour: 0x323432,
        glassColour: 0x315878,
        wallRoughness: 0.78,
        abandonment: 0,
        roof: "flat",
      };
      const result = await createResolver()({ ...request, classId, lod: 2, params });
      if (result.issue) throw Error(result.issue.message);
      expect(result.asset.params).toMatchObject(params);
      expect(result.asset.meshes.find((m) => m.part === "wall")?.roughness).toBe(0.78);
      expect(result.asset.meshes.find((m) => m.part === "glass")?.color).toEqual([
        0x31 / 255,
        0x58 / 255,
        0x78 / 255,
      ]);
    });
  }
});
