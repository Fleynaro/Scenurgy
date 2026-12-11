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
