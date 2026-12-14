import { describe, expect, it } from "vitest";
import { graft, growth, growthFields, growthPresets } from "@scenurgy/nature-pack/trees";

describe("Nature growth grammar", () => {
  it("admits editable, complete, distinct recipes without a species discriminator", () => {
    expect(growthFields.length).toBeGreaterThan(50);
    const unique = new Set<string>();
    for (const { values } of growthPresets) {
      expect(growth(structuredClone(values))).toEqual(values);
      expect(Object.keys(values)).toHaveLength(growthFields.length);
      expect(Object.values(values).every(Number.isFinite)).toBe(true);
      unique.add(JSON.stringify(values));
    }
    expect(unique.size).toBe(growthPresets.length);
    expect(unique.size).toBeGreaterThanOrEqual(20);
  });
  it("round-trips both ends, admits every parent pair and retains exact override pins", () => {
    for (const a of growthPresets) {
      expect(graft(a.values, growth(), 0)).toEqual(a.values);
      expect(graft(growth(), a.values, 1)).toEqual(a.values);
      for (const b of growthPresets) {
        const shape = graft(a.values, b.values, 0.423, { leafDensity: 0, seed: 597 });
        expect(shape.leafDensity).toBe(0);
        expect(shape.seed).toBe(597);
      }
    }
    expect(graft(growth({ flowers: 0xff0000 }), growth({ flowers: 0xff }), 0.5).flowers).toBe(
      0x800080,
    );
  });
  it("rejects unknown, off-grid and non-finite input rather than weakening a requirement", () => {
    for (const value of [
      { age: 1.1 },
      { leafDensity: -1 },
      { whorl: 1.5 },
      { radius: NaN },
      { seed: Infinity },
      { hollow: 0.139 },
      { seed: 1, type: "spruce" },
    ])
      expect(() => growth(value)).toThrow();
    expect(() => graft(growth(), growth(), 1.1)).toThrow();
    expect(() => graft(growth(), growth(), 0.1, { branchDensity: 0.321 })).toThrow();
  });
});
