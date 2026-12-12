import { expect, it } from "vitest";
import {
  resolveZoneFields,
  siteVectorCells,
  type Cell,
  type SiteLayer,
  type SiteSample,
  type ZoneField,
} from "@scenurgy/settlement-pack";

const scope = (cellSize: number, vertices: readonly Cell[]) =>
  new Set(siteVectorCells({ size: 11, cellSize }, { id: "area", vertices }));
const field = (zone: string, value: number, layer: SiteLayer = "forest"): ZoneField => ({
  zone,
  layer,
  value,
});
const rectangle = (left: number, top: number, right: number, bottom: number): Cell[] => [
  [left, top],
  [right, top],
  [right, bottom],
  [left, bottom],
];

it("moves the live child rather than old point paint, including inside a concave parent", () => {
  const defaults = [field("hills", 0.39), field("hills", 0.84, "height"), field("grove", 0.94)];
  const paint: SiteSample[] = [
    { at: [2, 2], layer: "forest", value: 0 },
    { at: [3, 2], layer: "height", value: 0.32 },
  ];
  const parent = scope(2.77, [
    [1, 1],
    [10, 1],
    [10, 4],
    [4, 4],
    [4, 10],
    [1, 10],
  ]);
  const solve = (child: Cell[]) =>
    resolveZoneFields(
      11,
      defaults,
      new Map([
        ["hills", parent],
        ["grove", scope(2.77, child)],
      ]),
      paint,
    );
  const first = solve(rectangle(2, 2, 4, 4)),
    moved = solve(rectangle(6, 1, 9, 4));
  if (first.kind !== "Resolved" || moved.kind !== "Resolved") throw Error("Missing field");
  const before = first.inherited,
    after = moved.inherited;
  expect(before).toContainEqual({ at: [3, 2], layer: "forest", value: 0.94, zones: ["grove"] });
  expect(after).toContainEqual({ at: [3, 2], layer: "forest", value: 0.39, zones: ["hills"] });
  expect(after).toContainEqual({ at: [7, 1], layer: "forest", value: 0.94, zones: ["grove"] });
  for (const output of [before, after]) {
    expect(output.filter((row) => row.at[0] === 2 && row.at[1] === 2)).toEqual([
      { at: [2, 2], layer: "height", value: 0.84, zones: ["hills"] },
    ]);
    expect(output.some(({ at: [x, z] }) => x >= 4 && z >= 4)).toBe(false);
  }
  // The moved corner straddles the notch: fewer cells does not mean contained.
  expect(solve(rectangle(3, 3, 5, 5)).kind).toBe("Conflict");
  expect(paint[0]?.value).toBe(0);
});

it("requires all incomparable shoulders to agree except where a child or explicit mark resolves them", () => {
  const masks = new Map([
    ["west", scope(1.17, rectangle(1, 2, 6, 7))],
    ["north", scope(1.17, rectangle(4, 1, 9, 5))],
    ["inner", scope(1.17, rectangle(4, 2, 6, 4))],
  ]);
  const rules = [field("west", 0.2), field("north", 0.3), field("inner", 0.4)];
  const one: SiteSample = { at: [4, 4], layer: "forest", value: 0.8 };
  const two: SiteSample = { at: [5, 4], layer: "forest", value: 0 };
  const result = resolveZoneFields(11, rules, masks, [one]);
  expect(result).toMatchObject({
    kind: "Conflict",
    conflicts: [{ at: [5, 4], layer: "forest", zones: ["north", "west"] }],
  });
  expect(resolveZoneFields(11, [...rules].reverse(), new Map([...masks].reverse()), [one])).toEqual(
    result,
  );
  expect(resolveZoneFields(11, rules, masks, [one, two]).kind).toBe("Resolved");
  expect(resolveZoneFields(11, rules, masks, [one, two, { ...two, value: 1 }])).toMatchObject({
    kind: "Conflict",
    conflicts: [{ at: [5, 4], layer: "forest", zones: [] }],
  });
});

it("uses centre membership rather than continuous area when two outlines sample the same stations", () => {
  const masks = new Map([
    ["square", scope(1.25, rectangle(1, 1, 4, 4))],
    // The cut clips a corner but the cell centre on that diagonal belongs to both.
    [
      "cut",
      scope(1.25, [
        [2, 1],
        [4, 1],
        [4, 4],
        [1, 4],
        [1, 2],
      ]),
    ],
  ]);
  expect(masks.get("square")).toEqual(masks.get("cut"));
  const same = resolveZoneFields(11, [field("cut", 0.18), field("square", 0.18)], masks, []);
  if (same.kind !== "Resolved") throw Error("Equal requirements should agree");
  expect(same.inherited).toHaveLength(9);
  expect(same.inherited[0]?.zones).toEqual(["cut", "square"]);
  const closer = resolveZoneFields(
    11,
    [field("square", 0.18), field("cut", 0.18 + Number.EPSILON)],
    masks,
    [],
  );
  if (closer.kind !== "Conflict") throw Error("Inexact bond");
  expect(closer.conflicts).toHaveLength(9);
});

it("matches an independent set-inclusion oracle for 192 moved, reversed and partly overlapping grids", () => {
  for (let seed = 0; seed < 192; seed++) {
    const step = 1 + ((seed * 113) % 701) / 100;
    const scopes = new Map<string, Set<number>>();
    const rules: ZoneField[] = [];
    for (let i = 0; i < 7; i++) {
      const vertices = rectangle(
        (seed * 3 + i * 5) % 6,
        (seed + i * i) % 6,
        6 + ((seed * 5 + i * i) % 6),
        6 + ((seed + i * 7) % 6),
      );
      const id = String.fromCharCode(107 - i);
      scopes.set(id, scope(step, i % 2 ? vertices.reverse() : vertices));
      rules.push(field(id, ((seed + i * 3) % 5) / 5));
    }
    const pin = seed % 121;
    const actual = resolveZoneFields(11, rules, scopes, [
      { layer: "forest", at: [pin % 11, Math.floor(pin / 11)], value: 0 },
    ]);
    if (actual.kind === "Unsupported" || actual.kind === "BudgetExceeded")
      throw Error("Fixture admission");
    const expected: string[] = [],
      observed: string[] = [];
    for (let at = 0; at < 121; at++) {
      if (at === pin) continue;
      const active = [...scopes].filter(([, cells]) => cells.has(at));
      const maximal = active.filter(
        ([, cells]) =>
          !active.some(
            ([, inner]) => inner.size < cells.size && [...inner].every((i) => cells.has(i)),
          ),
      );
      if (!maximal.length) continue;
      const names = maximal.map(([name]) => name).sort();
      const values = new Set(
        rules.filter((rule) => names.includes(rule.zone)).map((rule) => rule.value),
      );
      expected.push([at, names, values.size === 1 ? [...values][0] : "conflict"].join("/"));
    }
    for (const row of [...actual.inherited, ...actual.conflicts])
      observed.push(
        [row.at[1] * 11 + row.at[0], row.zones, "value" in row ? row.value : "conflict"].join("/"),
      );
    expect(observed.sort(), String(seed)).toEqual(expected.sort());
  }
});

it("bounds the projection and refuses unknown scopes, empty masks and malformed addresses", () => {
  const footprint = new Set([1, 2, 3]);
  const one = [field("open", 0.7)];
  const resolve = (mask: Set<number>, fields: ZoneField[] = one) =>
    resolveZoneFields(11, fields, new Map([["open", mask]]), []);
  expect(resolve(new Set())).toMatchObject({ kind: "Conflict", empty: ["open"] });
  expect(resolve(new Set([-1])).kind).toBe("Unsupported");
  expect(resolve(new Set([121])).kind).toBe("Unsupported");
  expect(resolve(footprint, [field("wrong", 0)]).kind).toBe("Unsupported");
  expect(resolve(footprint, [field("open", NaN)]).kind).toBe("Unsupported");
  expect(resolve(footprint, [field("open", 0.5, "water")]).kind).toBe("Unsupported");
  expect(resolve(footprint, [...one, ...one]).kind).toBe("Unsupported");
  const masks = new Map(
    Array.from({ length: 16 }, (_, i) => [String(i), new Set([0, i + 1])] as const),
  );
  const fields = [...masks.keys()].map((id) => field(id, 0.8));
  const all = resolveZoneFields(11, fields, masks, []);
  if (all.kind !== "Resolved") throw Error("Missing top bit");
  expect(all.inherited[0]?.zones).toEqual([...masks.keys()].sort());
  expect(resolveZoneFields(11, [...fields, field("17", 0)], masks, []).kind).toBe("BudgetExceeded");
  const full = new Map([["open", new Set(Array.from({ length: 48 * 48 }, (_, i) => i))]]);
  expect(resolveZoneFields(48, one, full, []).kind).toBe("Resolved");
  expect(resolveZoneFields(48, [...one, field("open", 0.4, "height")], full, [])).toEqual({
    kind: "BudgetExceeded",
  });
});
