import { describe, expect, it } from "vitest";
import { CloudBudget } from "../../apps/client/rendering/atmosphere/budget";

describe("viewport-local cloud detail", () => {
  it("does not react to a single hitch, a suspended tab or invalid deltas", () => {
    const budget = new CloudBudget(6, true);
    for (const dt of [
      16,
      17,
      2,
      120,
      19,
      4000,
      NaN,
      Infinity,
      -3,
      0,
      ...Array<number>(150).fill(16),
    ]) {
      budget.sample(dt);
      expect(budget.bands).toBe(6);
    }
    for (const cap of [1, -1, NaN, 4.5, Infinity])
      expect(() => new CloudBudget(cap, true)).toThrow();
  });
  it.each([3, 4, 6])(
    "fades slowly, clamps and recovers to the original ceiling of %i",
    (maximum) => {
      const budget = new CloudBudget(maximum, true);
      const reference = new CloudBudget(maximum, false);
      let fractional = false;
      const frames = (ms: number, count: number) => {
        for (let n = 0; n < count; n++) {
          const before = budget.bands;
          budget.sample(ms);
          reference.sample(ms);
          if (!Number.isInteger(budget.bands)) fractional = true;
          if (
            Math.abs(budget.bands - before) > ms / 420 + 1e-10 ||
            budget.bands < 2 ||
            budget.bands > maximum
          )
            throw Error("Cloud budget jumped or escaped its tier");
        }
      };
      frames(54, 120);
      expect(fractional).toBe(true);
      expect(budget.bands).toBe(2);
      frames(26, 500);
      frames(16, 200);
      expect(budget.bands).toBe(2);
      frames(16, 1600);
      expect(budget.bands).toBe(maximum);
      expect(reference.bands).toBe(maximum);
    },
  );
});
