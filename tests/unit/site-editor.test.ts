import { roadEnds } from "../../apps/client/player/site-editor/road-ends";
import {
  changeDrawing,
  createMapReview,
  toggleRegion,
} from "../../apps/client/player/site-editor/vector-review";
import { describe, expect, it } from "vitest";
import {
  addItems,
  cellKey,
  initialSketch,
  lineCells,
  paintSketch,
  resizeSketch,
} from "../../apps/client/player/site-editor/sketch";
import { readSiteSketch } from "../../apps/client/player/site-editor/read";
import type { Cell, SiteSketch } from "@scenurgy/settlement-pack";

describe("site sketch authoring data", () => {
  const blank: SiteSketch = { ...initialSketch(), samples: [], links: [], items: [] };
  const cells = (...points: Cell[]) => new Map(points.map((p) => [cellKey(p), p]));

  it("preserves independent samples, explicit zeroes and unknown on erasure", () => {
    const a = cells([2, 3], [4, 5]);
    const wet = paintSketch(blank, a, "water", 1);
    const crossed = paintSketch(wet, cells([4, 5]), "road", 1);
    const dry = paintSketch(crossed, cells([2, 3]), "water", 0);
    expect(dry.samples).toEqual(
      expect.arrayContaining([
        { at: [2, 3], layer: "water", value: 0 },
        { at: [4, 5], layer: "water", value: 1 },
        { at: [4, 5], layer: "road", value: 1 },
      ]),
    );
    expect(paintSketch(dry, cells([2, 3]), "water", 0)).toBe(dry);
    expect(paintSketch(dry, cells([0, 0]), "erase", 1)).toBe(dry);
    expect(paintSketch(dry, cells([4, 5]), "erase", 1).samples).toEqual([
      { at: [2, 3], layer: "water", value: 0 },
    ]);
    expect(blank.samples).toHaveLength(0);
  });

  it("fills sparse pointer intervals across at least a hundred directions without out-of-grid coordinates", () => {
    for (let x = 0; x < 19; x++)
      for (let z = 0; z < 19; z++) {
        const path = lineCells([9, 9], [x, z]);
        expect(path[0]).toEqual([9, 9]);
        expect(path.at(-1)).toEqual([x, z]);
        expect(new Set(path.map(cellKey)).size).toBe(path.length);
        expect(lineCells([x, z], [9, 9])).toEqual([...path].reverse());
        for (const [i, p] of path.entries()) {
          const prior = path[i - 1] ?? p;
          expect(Math.abs(p[0] - prior[0]) + Math.abs(p[1] - prior[1])).toBe(i === 0 ? 0 : 1);
        }
      }
  });

  it("allocates independent local roles, rejects duplicate explicit IDs and protects marks during a resize", () => {
    const group = addItems(blank, "sample", "work", 3);
    expect(group.items.map((i) => i.id)).toEqual(["sample-1", "sample-2", "sample-3"]);
    expect(() => addItems(group, "sample-1", "lamp", 1)).toThrow(/already exists/);
    expect(addItems(group, "", "trade", 2).items.slice(-2)).toEqual([
      { id: "trade-1", form: "trade" },
      { id: "trade-2", form: "trade" },
    ]);
    expect(() => addItems(group, "", "trade", 78)).toThrow(/80/);
    expect(() =>
      resizeSketch({ ...blank, items: [{ id: "a", form: "shelter", region: [1, 1, 11, 7] }] }, 10),
    ).toThrow(/outside/);
    expect(() =>
      resizeSketch({ ...blank, samples: [{ at: [10, 4], layer: "rock", value: 0 }] }, 10),
    ).toThrow(/outside/);
    expect(resizeSketch(blank, 10).size).toBe(10);
  });

  it("keeps functional uses on their named object in author order, including incompatible requests", () => {
    const draft = {
      ...blank,
      items: [
        { id: "hut", form: "house" },
        { id: "hall", form: "shelter", uses: ["gather", "shelter"] },
        { id: "pebble", form: "rock", uses: ["work"] },
      ],
    };
    expect(readSiteSketch(JSON.stringify(draft))).toEqual(draft);
    for (const uses of [["bogus"], ["gather", "gather"], "work", Array(14).fill("rest")]) {
      expect(() =>
        readSiteSketch(JSON.stringify({ ...blank, items: [{ id: "a", form: "table", uses }] })),
      ).toThrow();
    }
  });

  it("reads the same default under strict authoring-data budgets and rejects lost or injected obligations", () => {
    expect(readSiteSketch(JSON.stringify(initialSketch()))).toEqual(initialSketch());
    for (const patch of [
      { unknown: true },
      { size: 50 },
      { samples: [{ at: [1, 3], layer: "water", value: 0.5 }] },
      { items: [{ id: "x", form: "constructor" }] },
      { items: [{ id: "x", form: "shelter", script: "alert(1)" }] },
      { items: [{ id: "x", form: "shelter", region: [8, 2, 1, 3] }] },
      { style: { ...blank.style, period: 2 } },
      { links: [{ from: "x", to: "y", kind: "construct", distance: 0 }] },
      { links: [{ from: "x", to: "y", kind: "servedBy", distance: 3 }] },
      { links: [{ from: "x", to: "y", kind: "connect", distance: 0 }] },
    ])
      expect(() => readSiteSketch(JSON.stringify({ ...blank, ...patch }))).toThrow();
    expect(() =>
      readSiteSketch(JSON.stringify(blank).replace('"size":25', '"size":24,"size":25')),
    ).toThrow(/Duplicate/);
  });
});

describe("map review and scoped authoring", () => {
  const outer = {
    id: "outer",
    vertices: [
      [0, 0],
      [12, 0],
      [12, 6],
      [4, 6],
      [4, 12],
      [0, 12],
    ],
  } as const;
  const right = {
    id: "right",
    vertices: [
      [5, 7],
      [10, 7],
      [10, 11],
      [5, 11],
    ],
  } as const;
  const course = {
    id: "outer",
    layer: "road",
    vertices: [
      [0, 1],
      [3, 1],
      [3, 6],
    ],
  } as const;
  const base: SiteSketch = {
    ...initialSketch(),
    size: 12,
    zones: [outer, right],
    courses: [course],
    items: [{ id: "request", form: "shelter", zones: ["outer"] }],
    links: [],
    samples: [],
  };
  it("checks 120 independent polygon/line projections against cell oracles at multiple spacings", () => {
    const review = createMapReview();
    for (let i = 0; i < 120; i++) {
      const size = 12 + (i % 30),
        cellSize = 1 + (i % 9) * 0.97,
        reverse = i % 2 === 0;
      const sketch = {
        ...base,
        size,
        cellSize,
        zones: [{ ...outer, vertices: reverse ? [...outer.vertices].reverse() : outer.vertices }],
      };
      const { cells, at } = review(sketch);
      const zone = new Set<number>(),
        road = new Set<number>();
      for (let z = 0; z < size; z++)
        for (let x = 0; x < size; x++) {
          if (x < 12 && z < 12 && (x < 4 || z < 6)) zone.add(z * size + x);
          if ((x <= 3 && z === 1) || (x === 3 && z >= 1 && z <= 6)) road.add(z * size + x);
        }
      expect(cells.get("zone.outer")).toEqual(zone);
      expect(cells.get("course.outer")).toEqual(road);
      expect(at.get(3 + size)).toEqual(["zone.outer", "course.outer"]);
    }
    expect(() => resizeSketch(base, 11)).toThrow(/outside/);
    expect(() => resizeSketch({ ...base, zones: [] }, 6)).toThrow(/outside/);
  });

  it("retains all hard memberships across a rename; protects assigned regions from deletion", () => {
    const review = createMapReview();
    const nested = toggleRegion(base, "request", "right");
    expect(review(nested).empty).toEqual(["request"]);
    const renamed = changeDrawing(nested, "zone.outer", { ...outer, id: "renamed" });
    expect(renamed.items[0]?.zones).toEqual(["renamed", "right"]);
    expect(() => changeDrawing(renamed, "zone.renamed")).toThrow(/Release request/);
    expect(() => changeDrawing(renamed, "course.outer", outer)).toThrow(/kinds/);
    const released = toggleRegion(renamed, "request", "renamed");
    expect(review(released).empty).toEqual([]);
    expect(changeDrawing(released, "zone.renamed").courses).toEqual([course]);
    expect(toggleRegion(released, "request", "right").items[0]).not.toHaveProperty("zones");
    expect(base.items[0]?.zones).toEqual(["outer"]);
  });

  it("distinguishes an absent sample from an explicit zero and diagnoses incompatible layers", () => {
    const review = createMapReview();
    expect(review(base).warnings.size).toBe(0);
    const marked: SiteSketch = {
      ...base,
      samples: [
        { at: [1, 1], layer: "road", value: 0 },
        { at: [3, 5], layer: "exclude", value: 1 },
        { at: [2, 3], layer: "height", value: 0.2 },
        { at: [2, 3], layer: "water", value: 1 },
        { at: [6, 9], layer: "forest", value: 0.7 },
        { at: [6, 9], layer: "clear", value: 1 },
      ],
    };
    const problems = review(marked).warnings;
    expect(problems.size).toBe(4);
    expect(problems.get(13)).toMatch(/Conflicting road/);
    expect(problems.get(63)).toMatch(/reservation/);
    expect(problems.get(38)).toMatch(/elevation/);
    expect(problems.get(114)).toMatch(/vegetation/);
    expect(review({ ...marked, relief: 0 }).warnings.size).toBe(3);
    expect(review(base).warnings.size).toBe(0);
  });
});

describe("declared roads at signed district boundaries", () => {
  const review = createMapReview();
  const base = { ...initialSketch(), items: [], links: [], samples: [] };
  const inspect = (s: SiteSketch) => roadEnds(s, review(s));
  it("offers exactly one reversible station at both ends in every orientation without reordering neighbours", () => {
    for (const size of [5, 7, 18, 23, 36, 48])
      for (const reverse of [true, false])
        for (const vertical of [true, false])
          for (const high of [true, false]) {
            const at = (depth: number): Cell => {
              const q = high ? size - 1 - depth : depth;
              return vertical ? [2, q] : [q, 2];
            };
            const points = [at(2), at(1)];
            const input: SiteSketch = {
              ...base,
              size,
              cellSize: 3.7,
              courses: [
                { id: "path", layer: "road", vertices: reverse ? points.reverse() : points },
                {
                  id: "other",
                  layer: "water",
                  vertices: [
                    [0, 0],
                    [1, 0],
                  ],
                },
              ],
            };
            const edge = inspect(input);
            expect(edge.marks).toHaveLength(0);
            expect(edge.tips).toHaveLength(1);
            const tip = edge.tips[0];
            if (!tip?.extend) throw Error("Missing one-cell extension");
            expect(tip.at).toEqual(at(0));
            const extend = tip.extend;
            const changed = extend(input);
            expect(changed.courses?.[1]).toBe(input.courses?.[1]);
            const projected = (s: SiteSketch) => review(s).cells.get("course.path");
            const [x, z] = at(0);
            expect(projected(changed)).toEqual(
              new Set([...(projected(input) ?? []), x + z * size]),
            );
            expect(inspect(changed)).toMatchObject({ marks: [{ at: at(0) }], tips: [] });
            expect(() => extend(changed)).toThrow("has changed");
            expect(input.courses?.[0]?.vertices).toContainEqual(at(1));
          }
  });
  it("distinguishes unknown access, explicit denial, a pin, wet support and a drawn conflict", () => {
    const at: Cell = [7, 0];
    const slope: SiteSketch = {
      ...base,
      courses: [
        {
          id: "trail",
          layer: "road",
          vertices: [
            [7, 4],
            [7, 1],
          ],
        },
      ],
    };
    expect(inspect(base)).toEqual({ marks: [], tips: [] });
    for (const [layer, value] of [
      ["water", 1],
      ["road", 0],
      ["exclude", 1],
      ["forest", 0.1],
      ["rock", 0.6],
      ["clear", 0],
    ] as const) {
      const tip = inspect({ ...slope, samples: [{ at, layer, value }] }).tips[0];
      expect(tip?.caution).toBeTruthy();
      expect(tip?.extend).toBeUndefined();
    }
    const pinned = inspect({ ...slope, items: [{ id: "well", form: "waterSource", pin: at }] })
      .tips[0];
    expect(pinned?.caution).toContain("Pinned object: well");
    expect(pinned?.extend).toBeUndefined();
    const road = { at, layer: "road" as const, value: 1 };
    const wet = inspect({ ...slope, samples: [road, { at, layer: "water", value: 1 }] });
    expect(wet.marks[0]?.caution).toContain("bearings");
    expect(wet.tips).toEqual([]);
    const conflict = inspect({ ...slope, samples: [road, { at, layer: "exclude", value: 1 }] });
    expect(conflict.marks[0]?.caution).toContain("excludes");
    const other = inspect({
      ...slope,
      courses: [
        ...(slope.courses ?? []),
        {
          id: "blocked",
          layer: "exclude",
          vertices: [
            [6, 0],
            [8, 0],
          ],
        },
      ],
    });
    expect(other.tips[0]?.caution).toContain("excludes");
    expect(other.tips[0]?.extend).toBeUndefined();
    for (const vertices of [
      [
        [6, 4],
        [7, 1],
      ],
      [
        [0, 4],
        [0, 1],
      ],
      [
        [7, 5],
        [7, 2],
      ],
    ] as const)
      expect(
        inspect({ ...slope, courses: [{ id: "no", layer: "road", vertices }] }).tips,
      ).toHaveLength(0);
  });
});
