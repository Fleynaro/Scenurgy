import { expect, it } from "vitest";
import { furnitureFixture } from "./furniture-fixture";
import { axisHit, draws, extents, triangleCount } from "./starship-probes";

for (const [name, width, height, depth, extension] of [
  ["banquet", 1.72, 0.81, 0.94, 0.31],
  ["compact", 1.29, 0.72, 0.79, 0],
] as const) {
  it("builds extension table " + name + " with real tabletop and clear approach", async () => {
    const host = await furnitureFixture("leaf-table");
    const recipe = await host.prepare({
      ...host.input,
      params: { width, height, depth, extension },
    });
    for (const level of [0, 1, 2]) {
      const model = await host.build(recipe, level);
      const surfaces = draws(recipe, model);
      // Probe well inside each leaf, not at the real split or shared edge.
      for (const x of [-width / 3, width / 3]) {
        for (const z of [-depth / 4, 0, depth / 4]) {
          const hit = axisHit(surfaces, x, z, 1, 1);
          expect(hit?.part).toMatch(/^leaf\./u);
          expect(hit?.height).toBeCloseTo(height, 6);
        }
      }
      expect(axisHit(surfaces, 0, 0.31, 2, 1)).toBeUndefined();
      const [lo, hi] = extents(surfaces, 0);
      expect(hi - lo).toBeCloseTo(width * (0.999 + extension), 4);
      expect(recipe.construction.supports).toHaveLength(4);
      expect(triangleCount(model)).toBeGreaterThan(0);
    }
  });
}

it("preserves a thin extension tabletop at both valid dimension boundaries and refuses smaller leases", async () => {
  const host = await furnitureFixture("leaf-table");
  const recipe = await host.prepare({
    ...host.input,
    params: { width: 2.24, depth: 0.64, height: 0.53, slab: 0.04, extension: 0 },
  });
  const near = await host.build(recipe, 0);
  const far = await host.build(recipe, 2);
  expect(triangleCount(far)).toBeLessThan(triangleCount(near));
  expect(extents(draws(recipe, near), 1)).toEqual(extents(draws(recipe, far), 1));
  expect(
    await host.operation.build(
      { ...host.input, prepared: recipe, level: 0, budget: { ...host.input.budget, work: 1 } },
      host.control,
    ),
  ).toEqual({
    kind: "Unknown",
    reason: "BudgetExceeded",
  });
});
