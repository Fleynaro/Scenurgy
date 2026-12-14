import { it, expect } from "vitest";
import { Aircraft, Pen } from "@scenurgy/vehicles-pack/aircraft/mesh";
import { parameters } from "@scenurgy/vehicles-pack/aircraft/parameters";
import { gear } from "@scenurgy/vehicles-pack/aircraft/gear";

it("uses actual contact vertices for each deployed tyre, float and skid through all LODs", () => {
  for (const [equipment, supports] of [
    ["none", 0],
    ["wheels", 26],
    ["fixed", 26],
    ["floats", 2],
    ["skids", 2],
    ["amphibious", 26],
  ] as const) {
    const a = new Aircraft(parameters({ gear: equipment, bogie: 3, mainPairs: 2 }));
    gear(a);
    const feet = a.joints.filter((j) => j.kind === "support");
    expect(feet).toHaveLength(supports);
    for (const level of [0, 1, 2]) {
      const geometry = new Pen(level).render(a.parts);
      if (!geometry) throw Error("Unexpected lease failure");
      const low = new Map<string, number>();
      for (const m of geometry)
        for (const range of m.surfaces) {
          const id = range.slot.slice(0, range.slot.lastIndexOf("."));
          let y = Infinity;
          for (let k = range.firstIndex; k < range.firstIndex + range.indexCount; k++)
            y = Math.min(y, Number(m.positions[3 * Number(m.indices[k]) + 1]));
          low.set(id, Math.min(y, low.get(id) ?? Infinity));
        }
      for (const f of feet) expect(low.get(f.id)).toBeCloseTo(0, 5);
      expect(Math.min(...low.values())).toBeGreaterThanOrEqual(-1e-6);
    }
  }
});
it("stows the whole truck, leaves its doors and retains no suspended support", () => {
  for (const extension of [0, 25, 53, 99]) {
    const a = new Aircraft(parameters({ extension, stance: "quad", wheelSpats: true }));
    gear(a);
    expect(a.joints.some((j) => j.kind === "support")).toBe(false);
    expect(a.parts.filter((t) => t.type === "GearDoor")).toHaveLength(8);
    expect(a.parts.some((t) => t.type === "Tyre")).toBe(extension > 0);
  }
});
