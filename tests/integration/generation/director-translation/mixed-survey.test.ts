import { expect, it } from "vitest";
import { parseWorldSeed } from "@scenurgy/contracts";
import {
  observeRiverSpans,
  type Cell,
  type SitePlan,
  type SiteSketch,
} from "@scenurgy/settlement-pack";
import { grove, seed } from "../../player/course-fields-input";
import { front, route } from "../../settlement/site-footpath";
import { mixedSurvey } from "./mixed-survey";

/** A solver-selected village, a real named river passing two nonrectangular
 * regions, and a nearby forest and cave. No placement, support or asset pin. */
const refuge: SiteSketch = {
  size: 29,
  cellSize: 3.91,
  relief: 0.7,
  vegetation: 0.46,
  rivers: 0,
  lakes: 0,
  style: { period: 0.33, richness: 0.62, hue: 146 },
  zones: [
    {
      id: "outer",
      vertices: [
        [2, 3],
        [25, 2],
        [27, 20],
        [19, 26],
        [3, 24],
        [1, 15],
      ],
    },
    {
      id: "bend",
      vertices: [
        [7, 9],
        [18, 5],
        [21, 7],
        [20, 20],
        [8, 19],
        [11, 16],
      ],
    },
    {
      id: "reed",
      vertices: [
        [2, 4],
        [7, 4],
        [7, 9],
        [2, 9],
      ],
    },
    {
      id: "glade",
      vertices: [
        [3, 5],
        [6, 5],
        [6, 8],
        [3, 8],
      ],
    },
  ],
  features: [
    { id: "brook", kind: "river", zones: ["outer", "bend"], crossing: true },
    {
      id: "pines",
      kind: "forest",
      area: 25,
      near: { feature: "brook", distance: 4 },
      zones: ["outer"],
    },
  ],
  items: [
    {
      id: "homes",
      form: "shelter",
      amount: [2, 3],
      zones: ["outer"],
      terrain: [
        { kind: "near", feature: "brook", distance: 6 },
        { kind: "near", feature: "pines", distance: 9 },
      ],
    },
    {
      id: "cave",
      form: "hollow:Subterranean",
      zones: ["outer"],
      terrain: [{ kind: "near", feature: "pines", distance: 1 }],
    },
  ],
  links: [{ from: "homes", to: "cave", kind: "connect", via: "brook", distance: 1 }],
  zoneFields: [
    { zone: "reed", layer: "forest", value: 0.37 },
    { zone: "glade", layer: "forest", value: 0 },
  ],
  samples: [{ at: [4, 6], layer: "forest", value: 0.57 }],
};
/** The near direct line and the longer bypass share both terminals. The
 * neighbouring pair must use the ordinary crossing of the same river. */
const byway: SiteSketch = {
  ...grove,
  features: [{ id: "kelp", kind: "river", zones: ["gap", "shelf"], crossing: true }],
  decks: [{ id: "fern", river: "kelp", zones: ["turn"] }],
  items: [
    ...grove.items,
    { id: "torch", form: "waterSource", pin: [2, 11] },
    { id: "shelter", form: "rest", pin: [14, 11] },
  ],
  courses: [
    {
      id: "straight",
      layer: "road",
      vertices: [
        [3, 6],
        [5, 6],
        [11, 6],
        [13, 6],
      ],
    },
    {
      id: "outerroad",
      layer: "road",
      vertices: [
        [3, 6],
        [3, 11],
        [13, 11],
        [13, 6],
      ],
    },
  ],
  links: [
    {
      from: "spring",
      to: "seat",
      kind: "connect",
      distance: 1,
      via: "fern",
      along: { course: "outerroad", first: 3, last: 0 },
    },
    { from: "torch", to: "shelter", kind: "connect", distance: 1, via: "kelp" },
  ],
};

it("projects live vegetation exceptions beside an unpinned bridge, homes and cave", async () => {
  await mixedSurvey(
    refuge,
    parseWorldSeed(19447339),
    "Нужна деревня рядом с рекой, лес и пещера через мост. На поляне оставь одну отметку.",
    async (request, plan, walk) => {
      const homes = request.populations?.find((p) => p.role === "homes");
      const span = observeRiverSpans(request, plan)?.get("brook");
      if (!homes || !span) throw Error("Lost home group or declared bridge");
      expect(homes.ids.length).toBeGreaterThanOrEqual(2);
      expect(homes.ids.length).toBeLessThanOrEqual(3);
      expect(span.routes).toBe(homes.ids.length);
      expect(plan.patches?.find((p) => p.id === "pines")?.cells).toHaveLength(25);
      expect(plan.tiles[4 * 29 + 2]?.vegetation).toBe(0.37);
      expect(plan.tiles[5 * 29 + 3]?.vegetation).toBe(0);
      expect(plan.tiles[6 * 29 + 4]?.vegetation).toBe(0.57);
      const home = plan.placed.find((p) => p.id === "homes"),
        cave = plan.placed.find((p) => p.id === "cave");
      if (!home || !cave) throw Error("Missing appointed roles");
      expect(cave.form).toBe("hollow:Cavern");
      const start = front(home);
      expect(await walk([start, ...route(plan, start, front(cave))], span.channel)).toBeGreaterThan(
        0,
      );
    },
  );
}, 30000);

const goal =
  "От родника к скамье по outerroad, от 4-й до 1-й вершины через дальний мост fern. Соседи идут через ближний.";
const flanks: readonly Cell[] = [
  [1, 6],
  [2, 5],
  [2, 7],
  [15, 6],
  [14, 5],
  [14, 7],
];
const reserved: SiteSketch = {
  ...byway,
  samples: [...byway.samples, ...flanks.map((at) => ({ at, layer: "road" as const, value: 0 }))],
};

/** @param plan - Actual worker assignment. @param id - Declared endpoint.
 * @returns The surveyed road contact, never the centre of the role. */
function terminal(plan: SitePlan, id: string) {
  const p = plan.placed.find((p) => p.id === id);
  if (!p) throw Error("Lost terminal role");
  return front(p);
}

it("records a first-solution limitation: both initial ports join the mandatory section too late", async () => {
  const attempts = await mixedSurvey(byway, seed, goal, "SearchExhausted");
  expect(attempts.length).toBeGreaterThan(0);
  for (const plan of attempts) {
    expect(terminal(plan, "spring")).toEqual([15, 6]);
    expect(terminal(plan, "seat")).toEqual([2, 7]);
    // Each dry approach reaches an interior point first, so using it would
    // require repeating part of the trip. No native authorization was minted.
    const neighbors = (x: number, z: number) => {
      const adjacent: Cell[] = [
        [x - 1, z],
        [x + 1, z],
        [x, z - 1],
        [x, z + 1],
      ];
      return adjacent.filter(([a, b]) => plan.tiles[a + b * plan.size]?.road);
    };
    expect(neighbors(2, 7)).toEqual([[3, 7]]);
    expect(neighbors(15, 6)).toEqual([[15, 7]]);
    expect(neighbors(15, 7)).toEqual([
      [14, 7],
      [15, 6],
    ]);
    expect(neighbors(14, 7)).toEqual([
      [13, 7],
      [15, 7],
    ]);
  }
}, 30000);

it("proves the very same longer trip under six additional road exclusions", async () => {
  await mixedSurvey(reserved, seed, goal, async (request, plan, walk) => {
    expect(terminal(plan, "spring")).toEqual([13, 6]);
    expect(terminal(plan, "seat")).toEqual([3, 6]);
    const spans = observeRiverSpans(request, plan);
    const near = spans?.get("kelp"),
      far = spans?.get("fern");
    if (!near || !far) throw Error("Lost one crossing");
    expect(near.routes).toBe(1);
    expect(far.routes).toBe(1);
    expect(near.channel).toEqual([8, 6]);
    expect(far.channel).toEqual([8, 11]);
    const straight = Array.from({ length: 11 }, (_, i) => [13 - i, 6] as const);
    const detour = [
      ...Array.from({ length: 5 }, (_, i) => [13, 6 + i] as const),
      ...Array.from({ length: 11 }, (_, i) => [13 - i, 11] as const),
      ...Array.from({ length: 5 }, (_, i) => [3, 10 - i] as const),
    ];
    const direct = await walk(straight, near.channel);
    expect(direct).toBeGreaterThan(0);
    expect(await walk(detour, far.channel)).toBe(2 * direct);
  });
}, 30000);

it("rejects changing just the section to the shorter real but unassigned bridge", async () => {
  const other: SiteSketch = {
    ...reserved,
    links: reserved.links.map((l) =>
      l.along ? { ...l, along: { ...l.along, course: "straight" } } : l,
    ),
  };
  expect(
    await mixedSurvey(other, seed, goal.replace("outerroad", "straight"), "RejectedAssignment"),
  ).toEqual([]);
}, 30000);
