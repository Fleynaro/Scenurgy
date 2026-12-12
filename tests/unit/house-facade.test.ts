import { expect, it } from "vitest";
import { Draft, type Shape } from "@scenurgy/buildings-pack/houses/draft";
import { defaults, type House } from "@scenurgy/buildings-pack/houses/parameters";
import { facade, facadeTypes, resolvedCladding } from "@scenurgy/buildings-pack/houses/facade";

/**
 * @param p - Overrides to the provider's decoded defaults.
 * @param level - Requested representation.
 * @param seed - Stable test recipe key.
 * @returns Geometry emitted before material batching, independently of the layout helper.
 */
function build(p: Partial<House>, level = 0, seed = 41): Draft {
  const d = new Draft(level, seed);
  facade(d, { ...defaults, ...p });
  return d;
}

/**
 * @param d - Constructed facade.
 * @param p - Physical dimensions used to derive independent wall and threshold extents.
 * @returns True only if no solid in the front elevation crosses the entrance rectangle.
 */
function clearThreshold(d: Draft, p: House): boolean {
  const epsilon = 1e-8;
  return !d.shapes.some(
    (s) =>
      s.options.solid &&
      s.center[2] > p.depth / 2 - 0.25 &&
      Math.abs(s.center[0]) - s.size[0] / 2 < p.doorWidth / 2 - epsilon &&
      s.center[1] - s.size[1] / 2 < p.plinth + 2.25 - epsilon,
  );
}

/** @param s - One box. @returns Stable physical projection for LOD and deterministic comparisons. */
function record(s: Shape) {
  return [s.id, s.center, s.size, s.finish, s.options.rotateY];
}

it("fits a left-hand wing, mirrored stair, balcony, tracery and a weathered door in 9 m", () => {
  const p: House = {
    ...defaults,
    width: 9,
    depth: 18,
    floors: 3,
    annex: "studio",
    annexSide: "left",
    stairSide: "left",
    annexDepth: 0.72,
    russian: 0.86,
    gothic: 0.82,
    abandonment: 0.65,
    shutters: 1,
    balcony: 0.8,
    doorWidth: 1.6,
  };
  const levels = [0, 1, 2].map((level) => build(p, level));
  const near = build(p);
  const types = new Set(near.shapes.map((s) => s.type));
  expect(types).toContain("Tracery");
  expect(types).toContain("WindowPediment");
  expect(types).toContain("BoardedWindow");
  expect(near.shapes.filter((s) => s.type === "DoorLeaf")).toHaveLength(2);
  const solids = near.shapes.filter((s) => s.options.solid).map(record);
  const byId = new Map(
    near.shapes.map((s) => [s.id, [s.type, s.finish, s.options.parent].join("/")]),
  );
  let last = Infinity;
  for (const d of levels) {
    expect(clearThreshold(d, p)).toBe(true);
    expect(d.shapes.filter((s) => s.options.solid).map(record)).toEqual(solids);
    expect(
      d.shapes.every((s) => byId.get(s.id) === [s.type, s.finish, s.options.parent].join("/")),
    ).toBe(true);
    expect(d.shapes.length).toBeLessThan(last);
    last = d.shapes.length;
    // The wing consumes the front 72 percent of the negative X flank, not its mirror.
    expect(
      d.shapes
        .filter((s) => s.type === "WindowPane" && s.id.startsWith("left.f0."))
        .every((s) => s.center[2] + s.size[0] / 2 <= p.depth * (0.5 - p.annexDepth)),
    ).toBe(true);
  }
  expect(clearThreshold(build({ ...p, interior: false }), p)).toBe(false);
  expect(near.shapes.filter((s) => s.type === "WindowPane").length).toBeLessThan(
    build({ ...p, abandonment: 0 }).shapes.filter((s) => s.type === "WindowPane").length,
  );
});

it("keeps every pane backed by a true opening over 100 recombinations", () => {
  const knownTypes = new Set<string>(facadeTypes);
  for (let n = 0; n < 100; n++) {
    const p: House = {
      ...defaults,
      width: 9 + (n % 12),
      depth: 9 + ((n * 7) % 10),
      floors: 1 + (n % 8),
      roomsPerFloor: 1 + (n % 6),
      storeyHeight: 2.8 + (1.2 * (n % 5)) / 4,
      doorWidth: 1 + (0.6 * (n % 4)) / 3,
      glazing: (n % 7) / 6,
      rhythm: (n % 3) / 2,
      stairSide: n % 2 ? "left" : "right",
      abandonment: n / 100,
      modern: n / 99,
      russian: 1 - n / 99,
      medieval: (n % 4) / 3,
      industrial: (n % 5) / 4,
      scifi: (n % 6) / 5,
    };
    const d = build(p, n % 3, 13 * n);
    expect(clearThreshold(d, p)).toBe(true);
    expect(
      d.shapes.every(
        (s) => knownTypes.has(s.type) && s.size.every((x) => x > 0 && Number.isFinite(x)),
      ),
    ).toBe(true);
    const panes = d.shapes.filter((s) => s.type === "WindowPane");
    expect(panes.length).toBeGreaterThan(0);
    // Project each physical box into the corresponding face plane. The test does not
    // call the cut planner. A sealed hole or a sign error on either flank invalidates it.
    const solids = d.shapes.filter((s) => s.options.solid && s.type !== "WindowPane");
    const epsilon = 1e-8;
    for (const pane of panes) {
      const side = pane.id.slice(0, pane.id.indexOf("."));
      const axis = side === "left" || side === "right" ? 2 : 0;
      if (
        solids.some(
          (s) =>
            s.id.startsWith(side + ".") &&
            Math.abs(s.center[axis] - pane.center[axis]) <
              (s.size[0] + pane.size[0]) / 2 - epsilon &&
            Math.abs(s.center[1] - pane.center[1]) < (s.size[1] + pane.size[1]) / 2 - epsilon,
        )
      ) {
        throw Error("Obstructed pane " + pane.id + " in recipe " + String(n));
      }
    }
  }
});

it("preserves hard cladding pins and reproduces detailed courses and shutters", () => {
  const p: House = { ...defaults, medieval: 0.8, shutters: 1, cladding: "brick" };
  expect(resolvedCladding(p)).toBe("brick");
  expect(resolvedCladding({ ...p, cladding: "auto" })).toBe("stone");
  const d = build(p);
  expect(d.shapes.some((s) => s.type === "CladdingCourse")).toBe(true);
  expect(d.shapes.some((s) => s.type === "Shutter")).toBe(true);
  expect(d.shapes.map(record)).toEqual(build(p).shapes.map(record));
  expect(d.shapes.map(record)).not.toEqual(build(p, 0, 191).shapes.map(record));
});
