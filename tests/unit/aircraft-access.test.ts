import { expect, it } from "vitest";
import { parameters } from "@scenurgy/vehicles-pack/aircraft/parameters";
import { Aircraft, Pen } from "@scenurgy/vehicles-pack/aircraft/mesh";
import { assemble } from "@scenurgy/vehicles-pack/aircraft/fuselage";

/** @param p - Controls for the occupied installation. @returns Independent shell
 * and furnishings, including the ordinary entry and support datums. */
function plan(p: unknown) {
  const a = new Aircraft(parameters(p));
  assemble(a);
  return a;
}

it("extends both stringers to ground independently of door height and the gear datum", () => {
  for (const ride of [18, 55, 140]) {
    const a = plan({
      length: 21,
      width: 2.1,
      height: 2.3,
      ride,
      doors: 1,
      windows: 8,
      doorStyle: "stairs",
      doorSelection: "frontPair",
      doorOpen: 100,
      propulsion: "none",
      interior: "empty",
    });
    for (const lod of [0, 1]) {
      const batches = new Pen(lod).render(a.parts);
      if (!batches) throw Error("Missing door assembly");
      const rails = new Map<string, number>();
      for (const b of batches)
        for (const r of b.surfaces) {
          if (!r.slot.includes("Exit0.leaf.")) continue;
          let min = Infinity;
          for (let i = r.firstIndex; i < r.firstIndex + r.indexCount; i++)
            min = Math.min(min, Number(b.positions[3 * Number(b.indices[i]) + 1]));
          expect(min, r.slot).toBeGreaterThan(-1e-5);
          if (r.slot.endsWith("Rail.metal")) rails.set(r.slot, min);
        }
      expect(rails.size).toBe(4);
      for (const depth of rails.values()) expect(depth).toBeCloseTo(0, 5);
    }
  }
});

it("lines both cabin ceilings and addresses locker doors without keeping them in an empty hold", () => {
  const a = plan({
    decks: 2,
    rows: 11,
    windows: 6,
    seatsAcross: 4,
    interior: "passenger",
    bins: true,
  });
  expect(a.parts.filter((b) => b.id.endsWith(".ceiling"))).toHaveLength(2);
  const bins = a.parts.filter((b) => b.type === "OverheadBin");
  expect(bins).toHaveLength(16);
  for (const bin of bins)
    expect(a.parts.some((b) => b.id === bin.id + ".catch" && b.type === "DoorHandle")).toBe(true);
  const b = plan({ interior: "empty", bins: true, readingLights: true });
  expect(b.parts.some((p) => p.type === "OverheadBin" || p.id.endsWith(".ceiling"))).toBe(false);
});
