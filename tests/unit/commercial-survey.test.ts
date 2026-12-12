import { describe, it, expect } from "vitest";
import { construction } from "@scenurgy/buildings-pack/commercial/construction";
import { survey } from "@scenurgy/buildings-pack/commercial/survey";
import { examples } from "@scenurgy/buildings-pack/commercial/examples";
import { decodeCommercial, styles } from "@scenurgy/buildings-pack/commercial/parameters";
import { validatePreparedAsset } from "@scenurgy/asset-sdk";
import { parseSymbol } from "@scenurgy/contracts";

describe("commercial survey", () => {
  it.each(examples)("accounts for $name in one SDK construction", ({ values }) => {
    const { seed, lod, cutaway, ...p } = values;
    expect(lod).toBe("near");
    expect(cutaway).toBe(0);
    const c = construction(decodeCommercial(p), Number(seed));
    // The registry tests separately cover digest checks. This matrix checks the
    // entire physical hierarchy at an independent variation, including all holes.
    const digest = "1".repeat(64);
    validatePreparedAsset({
      provider: parseSymbol("buildings:commercial", ""),
      digest,
      packageDigest: digest,
      catalog: digest,
      dependencyFingerprint: digest,
      recipeVersion: 1,
      construction: c,
    });
    expect(c.parts.some((a) => a.type === "buildings:Interior")).toBe(p.interior);
    expect(c.attachments.length > 0).toBe(p.interior);
    const costs = c.lods.map((l) => l.maxTriangles);
    expect(costs).toEqual([...new Set(costs)].sort((a, b) => b - a));
  });
  it("measures all twenty continuous geometric influences independently of paint", () => {
    const controls = { interior: false, customColours: true, roof: "flat", floors: 3 };
    const sample = (pins: Record<string, number>) => {
      const { d } = survey(decodeCommercial({ ...controls, ...pins }), 42, 0);
      return JSON.stringify(d.shapes.map((s) => [s.center, s.size, s.points]));
    };
    const plain = sample({});
    for (const style of Object.keys(styles)) {
      const a = sample({ [style]: 0.33 }),
        b = sample({ [style]: 0.89 });
      expect(new Set([plain, a, b]).size, style).toBe(3);
    }
  });
  it("keeps the reference contacts when the display cuts through an occupied building", () => {
    const p = decodeCommercial({
      floors: 5,
      plan: "suites",
      atrium: true,
      interior: true,
      roomsPerWing: 3,
    });
    const count = (level: number, cut: number) => {
      const { d } = survey(p, 7, level, cut);
      const groups = Array.from(d.groups.values());
      return ["Storey", "Room", "Roof", "ElevatorShaft", "Atrium"].map(
        (t) => groups.filter((g) => g.type === t).length,
      );
    };
    expect(count(0, 2)).toEqual([2, 24, 0, 2, 2]);
    expect(count(0, 0)).toEqual([5, 60, 1, 5, 5]);
    for (const lod of [1, 2]) expect(count(lod, 2)).toEqual([5, 0, 1, 0, 0]);
  });
});
