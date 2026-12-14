import { describe, expect, it } from "vitest";
import { Draft, type Shape, type V } from "@scenurgy/buildings-pack/houses/draft";
import { decodeHouse, type House } from "@scenurgy/buildings-pack/houses/parameters";
import { roof, roofTypes } from "@scenurgy/buildings-pack/houses/roof";

/** @param input - Sparse public parameters.
 * @param level - Detail index, zero for close inspection.
 * @param seed - Stable variation key.
 * @returns Ungrouped geometry and ownership tree before SDK batching. */
function build(input: Partial<House>, level = 0, seed = 41): Draft {
  const d = new Draft(level, seed);
  roof(d, decodeHouse(input));
  return d;
}

/** Independent shoelace projection. The main roof panels should partition the entire
 * overhanging footprint except for a measured opening in both skins under the dormer.
 * @param points - Ordered planar vertices in metres.
 * @returns Unsigned horizontal area in square metres. */
function planArea(points: readonly V[]): number {
  let total = 0;
  let previous = points.at(-1);
  for (const next of points) {
    if (previous) total += previous[0] * next[2] - next[0] * previous[2];
    previous = next;
  }
  return Math.abs(total) / 2;
}

/** @param d - Generated roof.
 * @param sign - +1 for weather skin or -1 for lining.
 * @returns Projected area across every pitched facet with this orientation. */
function deckArea(d: Draft, sign: number): number {
  return d.shapes.reduce(
    (sum, s) =>
      sum + (s.type === "RoofDeck" && s.outward?.[1] === sign && s.points ? planArea(s.points) : 0),
    0,
  );
}

/** @param d - Generated roof.
 * @returns Triangle count from convex fans and six four-sided box faces. */
function triangles(d: Draft): number {
  return d.shapes.reduce((n, s) => n + (s.points ? s.points.length - 2 : 12), 0);
}

/** @param d - Generated roof.
 * @param id - Stable occurrence under inspection.
 * @returns First patch or solid. Missing geometry is a test fault. */
function shape(d: Draft, id: string): Shape {
  const s = d.shapes.find((item) => item.id === id);
  if (!s) throw Error("Missing roof part " + id);
  return s;
}

describe("residential roof construction", () => {
  it("closes wide, deep, square and near-square hips without a collapsed ridge", () => {
    for (let i = 0; i < 120; i++) {
      // Coprime progressions sweep unrelated widths, lengths and projections, including
      // a central tip, both ridge directions, max height and a low one-storey building.
      const width = 9 + ((i * 29) % 101) * 0.088;
      const depth =
        i % 5 === 0 ? width : i % 5 === 1 ? width + 0.0000001 : 9 + ((i * 31) % 101) * 0.09;
      const input: Partial<House> = {
        roof: "hip",
        width,
        depth,
        overhang: 0.2 + ((i * 19) % 101) / 100,
        pitch: ((i * 11) % 101) / 100,
        floors: (i % 8) + 1,
        abandonment: (i % 9) / 8,
      };
      const p = decodeHouse(input);
      const d = build(input, i % 3, i);
      const area = (width + 2 * p.overhang) * (depth + 2 * p.overhang);
      expect(deckArea(d, 1)).toBeCloseTo(area, 8);
      expect(deckArea(d, -1)).toBeCloseTo(area, 8);
      expect(d.shapes.some((s) => s.type === "GableWall" || s.type === "DormerCheek")).toBe(false);
      expect(d.shapes.filter((s) => s.type === "HipRafter")).toHaveLength(4);
      const cap = d.shapes.find((s) => s.type === "RoofRidge");
      if (Math.abs(width - depth) < 0.16) expect(cap?.id).toBe("roof.crown");
      else expect(cap?.size[0]).toBeCloseTo(Math.abs(width - depth), 8);
      for (const s of d.shapes) {
        if (!s.center.every(Number.isFinite)) throw Error("Nonfinite position " + s.id);
        if (s.points && s.type === "RoofDeck" && planArea(s.points) <= 0)
          throw Error("Collapsed deck " + s.id);
      }
    }
  });

  it.each([0, 1, 2])("cuts open the attic and shed behind real panes at detail %i", (level) => {
    const p = decodeHouse({
      roof: "gable",
      russian: 0.77,
      modern: 0.4,
      width: 9,
      depth: 18,
      dormer: 1,
      overhang: 1.2,
      pitch: 0,
    });
    const d = build(p, level);
    const glass = shape(d, "roof.front.window.glass");
    expect(glass.finish).toBe("glass");
    const [x, y] = glass.center;
    const walls = d.shapes.filter((s) => s.id === "roof.front.wall");
    // At the pane centre each convex patch is strictly separated by a horizontal or
    // vertical line. A front polygon spanning the glass fails this test on either skin.
    expect(walls.length).toBeGreaterThan(0);
    for (const { points } of walls) {
      expect(
        points &&
          (points.every((q) => q[0] < x) ||
            points.every((q) => q[0] > x) ||
            points.every((q) => q[1] < y) ||
            points.every((q) => q[1] > y)),
      ).toBe(true);
    }
    const cheeks = d.shapes.filter((s) => s.type === "DormerCheek").flatMap((s) => s.points ?? []);
    const dx = cheeks.map((v) => v[0]),
      dz = cheeks.map((v) => v[2]);
    const cut = (Math.max(...dx) - Math.min(...dx)) * (Math.max(...dz) - Math.min(...dz));
    expect(cut).toBeGreaterThan(1);
    const full = (p.width + 2 * p.overhang) * (p.depth + 2 * p.overhang);
    for (const sign of [-1, 1]) {
      expect(deckArea(d, sign) + cut).toBeCloseTo(full, 8);
      expect(deckArea(build({ ...p, dormer: 0 }, level), sign)).toBeCloseTo(full, 8);
    }
  });

  it.each([
    { roof: "flat", medieval: 0.7, scifi: 0.83 },
    { roof: "hip", mediterranean: 1, depth: 18, width: 20 },
    { roof: "gable", russian: 1, alpine: 0.9, gothic: 0.6, abandonment: 1 },
    { roof: "gable", modern: 1, pitch: 1, chimney: 0, ornament: 0, dormer: 0 },
  ] as const)("keeps the near ownership tree with a strict detail reduction for %o", (input) => {
    const near = build(input),
      medium = build(input, 1),
      far = build(input, 2);
    expect(build(input).shapes).toEqual(near.shapes);
    expect(triangles(far)).toBeLessThan(triangles(medium));
    expect(triangles(medium)).toBeLessThan(triangles(near));
    expect(triangles(near)).toBeLessThan(5000);
    const byId = new Map(near.shapes.map((s) => [s.id, [s.type, s.finish, s.options.parent]]));
    for (const d of [near, medium, far]) {
      for (const s of d.shapes) {
        expect(byId.get(s.id)).toEqual([s.type, s.finish, s.options.parent]);
        expect(d.groups.has(s.options.parent ?? "")).toBe(true);
        expect(roofTypes).toContain(s.type);
      }
      expect(d.groups).toEqual(near.groups);
    }
  });

  it("keeps explicit silhouettes and zeros independent of style and weathering", () => {
    expect(build({ modern: 1 }).shapes.some((s) => s.type === "Parapet")).toBe(true);
    expect(build({ japanese: 1 }).shapes.some((s) => s.type === "HipRafter")).toBe(true);
    const pinned = { roof: "gable", modern: 1, chimney: 0, dormer: 0 } as const;
    const fair = build(pinned);
    expect(fair.groups.has("roof.front")).toBe(true);
    expect(fair.groups.has("roof.chimney")).toBe(false);
    expect(fair.groups.has("roof.right.dormer")).toBe(false);
    const worn = build({ ...pinned, abandonment: 1 });
    expect(worn.shapes.some((s) => s.type === "Boarding")).toBe(true);
    expect(deckArea(worn, 1)).toBe(deckArea(fair, 1));
    expect(build({ ...pinned, abandonment: 1 }, 0, 13).shapes).not.toEqual(worn.shapes);
  });
});
