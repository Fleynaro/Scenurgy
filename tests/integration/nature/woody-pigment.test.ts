import { expect, it } from "vitest";
import { growth, buildTree, prepareTree } from "@scenurgy/nature-pack/trees";
import { grass, levels } from "@scenurgy/nature-pack/understory";

const catalog = "e".repeat(64);

it("carves different cavities and flutes from the same wood without painting a contact shadow", async () => {
  const wood = async (hollow: number, fluting: number, bark: number) =>
    prepareTree(growth({ hollow, fluting, seed: 555, bark }), catalog);
  const a = await wood(0.25, 0.16, 0x48311f);
  const b = await wood(0.95, 0.91, 0x48311f);
  const c = await wood(0.95, 0.91, 0x753629);
  for (const l of [0, 1] as const) {
    const old = buildTree(a, l).g,
      carved = buildTree(b, l).g,
      dyed = buildTree(c, l).g;
    expect(carved.surfaces.some((s) => s.slot === "hollow")).toBe(true);
    expect(carved.positions.some((v, i) => v !== old.positions[i])).toBe(true);
    const pigment = carved.colors;
    if (!pigment || !dyed.colors || !old.colors) throw Error("Missing wood colour");
    expect(pigment.length).toBe(old.colors.length);
    expect(pigment.every((v, i) => v === old.colors?.[i])).toBe(true);
    expect(pigment.some((v, i) => v !== dyed.colors?.[i])).toBe(true);
  }
});

it("keeps blade edges unlit across real folded and ribless tiers and rotating silhouettes", async () => {
  for (const fold of [0.36, -0.67]) {
    const grassStock = await grass.prepare(grass.shape({ fold, blades: 16, twist: 0.64 }), catalog);
    for (const l of levels) {
      const { g } = grass.build(grassStock, l),
        pigment = g.colors;
      const stride = l === 0 ? 3 : 2;
      let measured = 0;
      for (const s of g.surfaces) {
        if (!s.slot.startsWith("blade-") && s.slot !== "crown") continue;
        // Each blade has two rails, an optional pigment-bearing vein
        // between them and a single endpoint. Check all indexed rails,
        // using the submitted slot, not the builder's private vertex list.
        const ix = g.indices.subarray(s.firstIndex, s.firstIndex + s.indexCount);
        const lo = Math.min(...ix),
          hi = Math.max(...ix);
        if (s.slot === "crown") {
          const wood = pigment.subarray(4 * lo, 4 * (hi + 1));
          if (!wood.every((v, i) => v === wood[i % 4])) throw Error("Vertical bud shading");
          continue;
        }
        expect((hi - lo) % stride).toBe(0);
        for (let a = lo; a < hi; a += stride) {
          const b = a + stride - 1;
          expect(pigment.subarray(4 * a, 4 * a + 4)).toEqual(pigment.subarray(4 * b, 4 * b + 4));
          expect(g.normals.subarray(3 * a, 3 * a + 3)).not.toEqual(
            g.normals.subarray(3 * b, 3 * b + 3),
          );
          if (l === 0)
            expect(Number(pigment[4 * (a + 1) + 1])).toBeGreaterThan(Number(pigment[4 * a + 1]));
          measured++;
        }
      }
      expect(measured).toBeGreaterThan(0);
    }
  }
});
