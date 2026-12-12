import { describe, expect, it } from "vitest";
import { surveyRim } from "../../apps/client/rendering/site/survey-rim";

describe("finite survey optical rim", () => {
  it("keeps the full survey available to steep, boundary and exterior inspection", () => {
    const at = surveyRim(32, 4, 256);
    for (const direction of [-1, -0.55, 0.55, 1]) expect(at(0, 0, direction)).toBeUndefined();
    for (const x of [-10000, -64, 64, 240]) {
      expect(at(x, 0, 0)).toBeUndefined();
      expect(at(0, x, 0)).toBeUndefined();
    }
    const clear = at(0, 0, 0);
    expect(clear).toEqual({
      x: 0,
      z: 0,
      halfWidth: 64,
      halfDepth: 64,
      guard: { radius: 20, strength: 1, backdrop: 0.25 },
    });
    for (const sign of [-1, 1]) {
      expect(at(0, 0, sign * 0.37)?.guard?.strength).toBeCloseTo(0.5, 9);
      expect(at(0, sign * 57.6, 0)?.guard?.strength).toBeCloseTo(0.5, 9);
      expect(at(sign * 57.6, 0, sign * 0.37)?.guard?.strength).toBeCloseTo(0.25, 9);
    }
    expect(at(0, 0, 0)).toBe(clear);
  });

  it("is continuous and reflection invariant across 151 positions and pitches", () => {
    // Scale and rotate both the survey and camera without changing the
    // normalised pose. A discontinuity near either gate would turn into a
    // whole-screen jump on the next frame, even at fixed simulation time.
    const small = surveyRim(21, 2, 100);
    const large = surveyRim(42, 5, 500);
    let previous = 1;
    for (let i = 0; i <= 150; i++) {
      const u = i / 150;
      const x = 21 * (0.74 + 0.32 * u);
      const y = 0.1 + 0.54 * u;
      const current = small(x, 0.5 * x, y)?.guard?.strength ?? 0;
      const reflected = large(2.5 * x, -5 * x, -y)?.guard?.strength ?? 0;
      expect(reflected).toBeCloseTo(current, 10);
      expect(current).toBeLessThanOrEqual(previous);
      expect(previous - current).toBeLessThan(0.035);
      previous = current;
    }
    expect(previous).toBe(0);
  });

  it("protects near inspections even when the entire map fits inside the clear radius", () => {
    const compact = surveyRim(8, 1, 16);
    const expansive = surveyRim(128, 9, 2300);
    expect(compact(0, 0, 0)?.guard?.radius).toBeGreaterThan(Math.hypot(4, 4));
    expect(expansive(0, 0, 0)?.guard?.radius).toBe(45);
    const local = compact(0, 0, 0);
    expansive(0, 0, 0.41);
    expect(local?.guard?.strength).toBe(1);
  });
});
