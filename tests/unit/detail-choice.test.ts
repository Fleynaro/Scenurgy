import type { AssetLod } from "@scenurgy/asset-sdk";
import { expect, it } from "vitest";
import { chooseVisualLevel } from "../../apps/client/rendering/detail-choice";

/** A three-level provider with distinct error and monotonically decreasing costs. */
const levels: readonly AssetLod[] = [0, 0.02, 0.04].map((deviation, level) => ({
  level,
  deviation,
  maxTriangles: 100 - 20 * level,
  maxBytes: 400 - 80 * level,
  exactParts: [],
  ports: [],
}));

it("matches independent per-camera choices over 1,152 eligibility and installation variants", () => {
  // This reference enumerates each camera separately and takes the finest
  // request. The implementation instead aggregates densities before ranking.
  for (const mask of [0, 1, 2, 3, 4, 5, 6, 7]) {
    const eligible = (level: AssetLod) => (mask & (1 << level.level)) !== 0;
    const valid = levels.filter(eligible);
    for (const installed of [undefined, 0, 1, 2]) {
      const current = valid.find((level) => level.level === installed);
      for (const a of [0, 20, 50, 64, 110, Infinity]) {
        for (const b of [0, 20, 50, 64, 110, Infinity]) {
          const perCamera = [a, b].map((density) => {
            if (!Number.isFinite(density)) return valid[0]?.level;
            const limit = current && current.deviation * density <= 2 ? 1 : 2;
            const candidates = valid.filter((level) => level.deviation * density <= limit);
            const choice = candidates.at(-1)?.level;
            if (current && limit === 1) return Math.max(current.level, choice ?? current.level);
            return choice ?? valid[0]?.level;
          });
          const expected = perCamera.every((level) => level !== undefined)
            ? Math.min(...perCamera)
            : undefined;
          expect(chooseVisualLevel(levels, installed, [a, b], eligible)).toBe(expected);
        }
      }
    }
  }
});

it("holds equality through perspective rounding and oscillation at the promotion depth", () => {
  const density = (depth: number) => 1000 / (2 * Math.tan(Math.PI / 4) * depth);
  let installed: number | undefined = 2;
  for (const [depth, expected] of [
    [10, 2],
    [8, 1],
    [10.01, 1],
    [9.99, 1],
    [20, 2],
    [25, 2],
  ] as const) {
    installed = chooseVisualLevel(levels, installed, [density(depth)], () => true);
    expect(installed).toBe(expected);
  }
});

it("requires an actual cheaper admissible level and handles hidden and unbounded projections", () => {
  const costs = levels.map((level) => ({
    ...level,
    deviation: 0,
    maxBytes: 100,
    maxTriangles: level.level === 2 ? 100 : 10,
  }));
  expect(chooseVisualLevel(costs, 0, [0], () => true)).toBe(0);
  expect(chooseVisualLevel(costs, 2, [Infinity], (level) => level.level > 0)).toBe(1);
  expect(chooseVisualLevel(costs, 2, [], () => true)).toBeUndefined();
  expect(chooseVisualLevel(costs, 2, [Number.NaN], () => true)).toBe(0);
});
