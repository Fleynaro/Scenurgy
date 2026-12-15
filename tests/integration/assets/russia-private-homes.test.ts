import { expect, it } from "vitest";
import { checkedGalleryValues } from "@scenurgy/asset-sdk";
import buildings from "@scenurgy/buildings-pack/gallery";
import { decodeHouse } from "@scenurgy/buildings-pack/houses/parameters";
import gallery from "@scenurgy/russia-pack/gallery";
import { measureHousing } from "@scenurgy/russia-pack/urban";
import {
  decodeBlock,
  decodeBrezhnevka,
  panelEntrances,
  privateHousePins,
  type PanelRecipe,
} from "@scenurgy/russia-pack/urban/parameters";

it("keeps appearance variations sparse, deterministic, and separate from the private lot", () => {
  const cladding = new Set<string>(), roofs = new Set<string>(), paint = new Set<number>();
  for (let seed = 0; seed < 64; seed++) {
    const p = privateHousePins({ cost: 0, warmth: 0.4, wear: 0.2 }, seed);
    expect(p).toEqual(privateHousePins({ cost: 0, warmth: 0.4, wear: 0.2 }, seed));
    expect(p).not.toHaveProperty("width");
    expect(p).not.toHaveProperty("depth");
    expect(p).not.toHaveProperty("floors");
    expect(p).not.toHaveProperty("annex");
    expect(p).not.toHaveProperty("plinth");
    const cottage = decodeHouse({ ...p, width: 9.7, depth: 11.9, floors: 1, roofColour: 0x705246 });
    expect(cottage.width).toBe(9.7);
    expect(cottage.roofColour).toBe(0x705246);
    const derived = decodeHouse(p);
    cladding.add(derived.cladding);
    roofs.add(derived.roof);
    paint.add(derived.roofColour);
  }
  expect([...cladding].sort()).toEqual(["brick", "plaster"]);
  expect([...roofs].sort()).toEqual(["gable", "hip"]);
  expect(paint.size).toBeGreaterThanOrEqual(6);
  expect(privateHousePins({ wear: 0 }, 1745).abandonment).toBe(0);
  expect(privateHousePins({ wear: 1 }, 1745).abandonment).toBeLessThan(0.2);
  expect(privateHousePins({ cost: 0 }, 1745)).not.toEqual(privateHousePins({}, 1745));
  expect(() => privateHousePins({ wear: 2 }, 1745)).toThrow();
  expect(() => privateHousePins({}, -1)).toThrow();
});

it("uses the same native Houses controls and build without duplicating geometry", async () => {
  const base = buildings.find((card) => card.id === "houses");
  const item = gallery.find((card) => card.id === "private-home");
  if (!base || !item) throw Error("Private native house card lane missing");
  expect(item.presets).toHaveLength(5);
  for (const p of item.presets) expect(() => checkedGalleryValues(item, p.values)).not.toThrow();
  expect(item.fields.map((f) => f.key)).toEqual(base.fields.map((f) => f.key));
  // Distinct variants are checked as actual native stock at all three levels,
  // not pictures selected from an unrelated Buildings gallery.
  for (const index of [0, 2]) {
    const preset = item.presets[index];
    if (!preset) throw Error("Private house review fixture no longer exists");
    let previous = Infinity;
    for (const lod of ["near", "mid", "far"] as const) {
      const values = checkedGalleryValues(item, { ...preset.values, lod });
      const model = await item.build(values);
      const expected = await base.build(values);
      expect(model.meshes).toEqual(expected.meshes);
      const count = model.meshes.reduce((sum, mesh) => sum + mesh.indices.length / 3, 0);
      expect(count).toBeLessThan(previous);
      previous = count;
    }
  }
}, 15000);

it("cold entrance stations agree with real leafs/treads at diverse panel offsets and rises", () => {
  const cases: readonly PanelRecipe[] = [
    { kind: "khrushchyovka", params: decodeBlock({ sections: 1, plinth: 0.36, stairRise: 0.21 }) },
    { kind: "khrushchyovka", params: decodeBlock({ sections: 4, plinth: 1.16, stairRise: 0.14 }) },
    { kind: "brezhnevka", params: decodeBrezhnevka({ sections: 1, coreStep: -0.78, annexDepth: 0 }) },
    { kind: "brezhnevka", params: decodeBrezhnevka({ sections: 3, stagger: 1.72, annexDepth: 2.6, plinth: 1.22 }) },
  ];
  for (const recipe of cases) {
    const cheap = panelEntrances(recipe);
    const actual = measureHousing(recipe, 48150).entries;
    expect(cheap).toHaveLength(recipe.params.sections);
    expect(actual).toHaveLength(cheap.length);
    for (const [i, entry] of cheap.entries()) {
      const a = actual[i];
      if (!a) throw Error("Missing native approach owner");
      expect(a.id).toBe(entry.id);
      expect(a.leaves).toEqual(entry.leaves);
      expect(a.normal).toEqual(entry.normal);
      expect(a.usableWidth).toBeCloseTo(entry.usableWidth, 8);
      expect(a.stairWidth).toBeCloseTo(entry.stairWidth, 8);
      expect(a.landingRise).toBeCloseTo(entry.landingRise, 8);
      for (const [axis, n] of entry.threshold.entries()) expect(a.threshold[axis]).toBeCloseTo(n, 8);
      for (const [axis, n] of entry.approach.entries()) expect(a.approach[axis]).toBeCloseTo(n, 8);
      expect(a.clearance.min[0]).toBeCloseTo(entry.clearance.min[0], 8);
      expect(a.clearance.max[0]).toBeCloseTo(entry.clearance.max[0], 8);
      expect(a.clearance.max[1]).toBeCloseTo(entry.clearance.max[1], 8);
    }
  }
}, 12000);
