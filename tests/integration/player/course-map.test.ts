import { expect, it } from "vitest";
import { siteVectorCells, type Cell, type SiteSketch } from "@scenurgy/settlement-pack";
import {
  changeDrawing,
  createMapReview,
} from "../../../apps/client/player/site-editor/vector-review";
import { editSketchObject } from "../../../apps/client/player/site-editor/objects";
import { sample, walk, journey } from "./course-fields-input";

it("moves permissions only with the addressed role, shape and bridge, and does not erase a journey", () => {
  const zone = sample.zones?.[1],
    road = sample.courses?.[0],
    item = sample.items[0];
  if (!zone || !road || !item) throw Error("Lost review input");
  const renamed = changeDrawing(sample, "zone.gap", { ...zone, id: "inner" });
  expect(renamed.decks?.map((d) => d.zones)).toEqual([["inner", "shelf"], ["turn"]]);
  expect(() => changeDrawing(renamed, "zone.inner")).toThrow(/bridge west/u);
  const course = changeDrawing(renamed, "course.stair", { ...road, id: "lane" });
  const moved = editSketchObject(course, item.id, { ...item, id: "wells" });
  expect(moved.links).toEqual([{ ...walk, from: "wells", along: { ...journey, course: "lane" } }]);
  expect(() => editSketchObject(moved, "wells")).toThrow(/road section/u);
  expect(() => changeDrawing(course, "course.lane")).toThrow(/road section/u);
  for (const wrong of [
    { ...road, layer: "water" as const },
    { ...road, vertices: road.vertices.slice(1) },
    { ...road, vertices: [...road.vertices].reverse() },
  ])
    expect(() => changeDrawing(course, "course.lane", wrong)).toThrow(/road section/u);
  expect(sample.links).toEqual([walk]);
});

it("does not confuse a deck assigned elsewhere along the river with the mandatory section", () => {
  const review = createMapReview();
  const baseline = review(sample);
  expect(baseline.section).toEqual([11, 10, 9, 8, 7, 6, 5].map((x) => 6 * 17 + x));
  expect(baseline.terrain).toEqual([]);
  expect(review({ ...sample, links: [{ ...walk, via: "fan" }] }).terrain).toEqual([
    expect.stringContaining("fan: the required road"),
  ]);
  expect(
    review({ ...sample, links: [{ ...walk, along: { ...journey, first: 2 } }] }).terrain,
  ).toHaveLength(1);
  const dry = review({
    ...sample,
    samples: [...sample.samples, { layer: "water", value: 0, at: [8, 6] }],
  });
  expect(dry.terrain).toEqual([expect.stringContaining("west: the required road")]);
  expect(review({ ...sample, links: [] }).section).toBeUndefined();
  expect(dry.section).toEqual(baseline.section);
  expect(review(sample).section).toBe(dry.section);
  const edge = (from: string, to: string, via: string) => ({
    from,
    to,
    via,
    kind: "connect" as const,
    distance: 1,
  });
  const edges = [edge("seat", "spring", "west"), edge("spring", "bed", "fan")];
  expect(review({ ...sample, links: edges }).terrain).toEqual([]);
  expect(review({ ...sample, links: [...edges, edge("bed", "seat", "fan")] }).terrain).toEqual([
    expect.stringContaining("kelp: crossing routes"),
  ]);
});

it("displays only the selected direction of fractional-pitch corner and bend crossings", () => {
  const review = createMapReview();
  let probes = 0;
  for (const cellSize of [1.01, 1.877, 2.83, 4.333, 7.21])
    for (let j = 0; j < 24; j++) {
      const a: Cell = [3 + (j % 5), 2 + (j % 6)],
        b: Cell = [9, 9],
        c: Cell = [14 - (j % 4), 12 + (j % 3)];
      const road = {
        id: "turn",
        layer: "road" as const,
        vertices: [[1, 1], a, b, c, [16, 16]] as const,
      };
      const request = (first: number, last: number): SiteSketch => ({
        ...sample,
        cellSize,
        decks: [],
        samples: [],
        courses: [road],
        links: [
          {
            from: "spring",
            to: "seat",
            distance: 1,
            kind: "connect",
            along: { course: "turn", first, last },
          },
        ],
      });
      const form = request(1, 3);
      const forward = review(form).section;
      if (!forward) throw Error("Lost ordered path");
      expect(forward[0]).toBe(a[1] * 17 + a[0]);
      expect(forward.at(-1)).toBe(c[1] * 17 + c[0]);
      expect(new Set(forward)).toEqual(
        new Set(siteVectorCells(form, { ...road, vertices: [a, b, c] })),
      );
      expect(review(request(3, 1)).section).toEqual([...forward].reverse());
      probes++;
    }
  expect(probes).toBe(120);
});
