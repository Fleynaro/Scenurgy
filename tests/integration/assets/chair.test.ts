import { expect, it } from "vitest";
import { decodeAssetRecipeRecord, validatePreparedAsset } from "@scenurgy/asset-sdk";
import { furnitureFixture } from "./furniture-fixture";
import { axisHit, draws, extents, triangleCount } from "./starship-probes";

for (const [name, width, lean, wood] of [
  ["windsor", 0.51, 0.13, 0x884a2d],
  ["country-ash", 0.59, 0.21, 0xd1ac7c],
] as const) {
  it(
    "materializes spindle chair " + name + " with measured contacts and three representations",
    async () => {
      const f = await furnitureFixture();
      const recipe = await f.prepare({ ...f.input, params: { width, lean, wood } });
      const geometry = await Promise.all([
        f.build(recipe, 0),
        f.build(recipe, 1),
        f.build(recipe, 2),
      ]);
      const counts = geometry.map(triangleCount);
      expect(counts[0]).toBeGreaterThan(counts[1] ?? 0);
      expect(counts[1]).toBeGreaterThan(counts[2] ?? 0);
      const contact = recipe.construction.supports;
      expect(contact).toHaveLength(4);
      for (const model of geometry) {
        const parts = draws(recipe, model);
        const [lo, hi] = extents(parts, 0);
        expect(hi - lo).toBeCloseTo(width, 5);
        // Nominal production default: the seat centre is 48% of height and
        // the upper face is half the 44 mm plank thickness above it.
        const top = axisHit(parts, 0.012, 0, 1, 1);
        expect(top?.part).toBe("seat.saddle");
        expect(top?.height).toBeCloseTo(0.94 * 0.48 + 0.022, 5);
        for (const port of contact) {
          const [x, , z] = port.pose.position;
          expect(axisHit(parts, x + 0.00003, z, 1, -1)?.height).toBeCloseTo(0, 6);
        }
      }
    },
  );
}

it("rebuilds spindle chair from an independently admitted cold recipe and rejects null controls", async () => {
  const f = await furnitureFixture();
  const prepared = await f.prepare({ ...f.input, params: { depth: 0.54, spindles: 12 } });
  const cold = await furnitureFixture();
  const restored = validatePreparedAsset(
    decodeAssetRecipeRecord(JSON.parse(JSON.stringify(prepared)) as unknown),
  );
  expect(await cold.build(restored, 1)).toEqual(await f.build(prepared, 1));
  for (const key of ["width", "wood", "spindles"]) {
    await expect(f.prepare({ ...f.input, params: { [key]: null } })).rejects.toMatchObject({
      code: "InvalidAsset",
      path: "/furniture/spindle-chair",
    });
  }
});
