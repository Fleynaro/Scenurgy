import { expect, it } from "vitest";
import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { allocatePlayerDraft } from "@scenurgy/player-sdk";
import {
  buildSiteGeometry,
  projectRoadside,
  type SiteGeometry,
  type SiteSketch,
} from "@scenurgy/settlement-pack";
import { restoreSite } from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { bundledSite } from "../../../apps/client/composition/site-installation";
import { resolvePlayerCatalog } from "../../../apps/client/player/capabilities/registry";
import { readSiteSketch } from "../../../apps/client/player/site-editor/read";
import { sketchVocabulary } from "../../../apps/client/player/site-editor/vocabulary";

const session = "fc95fc91-4fae-4597-a1dc-949317d1c4ef";
const signal = new AbortController().signal;
const first: SiteSketch = {
  size: 20,
  cellSize: 4.5,
  relief: 1.2,
  vegetation: 0.52,
  rivers: 0,
  lakes: 0,
  style: { period: 0.65, richness: 0.55, hue: 191 },
  samples: [],
  links: [],
  courses: [
    {
      id: "marketFootway",
      layer: "road",
      vertices: [
        [2, 7],
        [16, 7],
      ],
    },
  ],
  items: [
    { id: "shiny", form: "light", amount: [2, 2] },
    { id: "petals", form: "street-fixtures:PlantingBed" },
    { id: "shortDivider", form: "street-fixtures:Barrier" },
  ],
  roadside: [
    {
      course: "marketFootway",
      segment: 0,
      side: "south",
      gap: [2, 18],
      roles: ["shiny", "petals", "shortDivider"],
    },
  ],
};
const second: SiteSketch = {
  ...first,
  size: 24,
  cellSize: 2.25,
  relief: 1.05,
  style: { period: 0.26, richness: 0.44, hue: 43 },
  courses: [
    {
      id: "towpath",
      layer: "road",
      vertices: [
        [14, 20],
        [14, 3],
        [16, 3],
      ],
    },
  ],
  items: [
    { id: "tap", form: "utility-fixtures:WaterFixture" },
    { id: "bar", form: "street-fixtures:Barrier" },
    { id: "pots", form: "street-fixtures:PlantingBed", amount: [2, 2] },
  ],
  roadside: [
    { course: "towpath", segment: 0, side: "west", gap: [0.8, 13], roles: ["bar", "pots", "tap"] },
  ],
};

/** Compare actual path triangles, not just their nominal station centres.
 * @param mesh - Retained output received by the renderer.
 * @param axis - 0 for X or 2 for Z. @param sign - Across direction from the road.
 * @param centre - Actual road-centre ordinate. @param interval - Longitudinal interior only.
 * @returns Furthest actual road-side path vertex, in travel-perpendicular metres. */
function pathEdge(
  mesh: SiteGeometry,
  axis: 0 | 2,
  sign: -1 | 1,
  centre: number,
  interval: readonly [number, number],
): number {
  let edge = -Infinity;
  for (const batch of mesh.batches)
    for (const part of batch.parts)
      if (part.owner === null && part.part === "path")
        for (let i = part.firstFace * 3; i < (part.firstFace + part.faceCount) * 3; ++i) {
          const vertex = (batch.indices[i] ?? -1) * 3;
          const along = batch.positions[vertex + (axis === 0 ? 2 : 0)];
          const across = batch.positions[vertex + axis];
          if (
            along !== undefined &&
            across !== undefined &&
            along >= interval[0] &&
            along <= interval[1]
          )
            edge = Math.max(edge, sign * (across - centre));
        }
  return edge;
}

it("commits native furnished setbacks with ordinary World owners on two unknown road scales and sides", async () => {
  const current = await bundledSite(),
    host = await installedWorldGeneration();
  for (const [i, sketch] of [first, second].entries()) {
    const context = allocatePlayerDraft(parseWorldSeed(80039 + i * 623), session),
      { capability, genesis } = await resolvePlayerCatalog(current.metadata.lock, context),
      authored = await capability.author(
        context.seed,
        session,
        new Map([["sketch", canonicalJson(sketch)]]),
      ),
      writer = new WorldJournal(genesis);
    const result = await host.handle(writer, authored.command, signal);
    expect(result, canonicalJson(result)).toMatchObject({
      kind: "Committed",
      outcome: { revision: 1 },
    });
    const cold = WorldJournal.recover(genesis, structuredClone(writer.captureRootCheckpoint())),
      { plan } = await restoreSite(cold, undefined, current);
    expect(plan.placed).toHaveLength(4);
    expect(plan.placed.every((p) => p.pin === undefined && p.support === "land")).toBe(true);
    for (const p of plan.placed) {
      const actual = current.stock.form(p.form);
      expect(actual?.verify).toBeTypeOf("function");
      expect(p.form).toMatch(/^(street-fixtures|utility-fixtures):/);
      expect(cold.read().asset(parseDurableId("site:" + p.id, ""))?.recipe.provider).toEqual(
        actual?.provider,
      );
    }

    const projected = projectRoadside(sketch);
    for (const sample of projected.samples) {
      const [x, z] = sample.at;
      const tile = plan.tiles[plan.size * z + x];
      if (!tile) throw Error("Missing retained setback land");
      if (sample.layer === "water") expect(tile.water).toBe(false);
      if (sample.layer === "road") expect(tile.road).toBe(false);
      if (sample.layer === "clear") expect(tile.vegetation + tile.rock).toBe(0);
      if (sample.layer === "exclude") expect(tile.excluded).toBe(true);
    }

    const pitch = plan.cellSize,
      axis = i === 0 ? 2 : 0,
      sign = i === 0 ? 1 : -1,
      // Path batches and stock bounds share the centred resident frame.
      metres = (cell: number) => (cell - plan.size / 2) * pitch,
      centre = metres(i === 0 ? 7.5 : 14.5),
      interval = i === 0 ? ([metres(3), metres(16)] as const) : ([metres(4), metres(20)] as const),
      gap = sketch.roadside?.[0]?.gap;
    if (!gap) throw Error("No bound physical strip in test");
    for (const detail of ["near", "far"] as const) {
      const mesh = buildSiteGeometry(plan, detail, 0, plan.size, undefined, current.stock);
      const edge = pathEdge(mesh, axis, sign, centre, interval);
      expect(edge).toBeGreaterThan(0.2);
      expect(mesh.owners).toHaveLength(4);
      for (const { bounds } of mesh.owners) {
        const near = sign * ((sign > 0 ? bounds.min[axis] : bounds.max[axis]) - centre) - edge;
        const far = sign * ((sign > 0 ? bounds.max[axis] : bounds.min[axis]) - centre) - edge;
        // Entire native footprint, not only its centre, remains off the walk.
        expect(near).toBeGreaterThanOrEqual(gap[0]);
        expect(far).toBeLessThanOrEqual(gap[1]);
      }
    }
  }
}, 20_000);

it("preserves author-owned fields, rejects unsupported geometry, and does not publish an impossible pin", async () => {
  const current = await bundledSite(),
    vocabulary = sketchVocabulary(current),
    context = allocatePlayerDraft(parseWorldSeed(12904), session),
    { capability, genesis } = await resolvePlayerCatalog(current.metadata.lock, context);
  const original = canonicalJson(first);
  expect(readSiteSketch(original, vocabulary).roadside).toEqual(first.roadside);
  expect(projectRoadside(first).roadside).toBeUndefined();
  expect(canonicalJson(first)).toBe(original);
  expect(() =>
    readSiteSketch(
      canonicalJson({ ...first, samples: [{ at: [7, 8], layer: "road", value: 1 }] }),
      vocabulary,
    ),
  ).toThrow(/conflicts with authored paint/);
  expect(() =>
    readSiteSketch(
      canonicalJson({
        ...first,
        courses: [
          {
            id: "marketFootway",
            layer: "road",
            vertices: [
              [2, 7],
              [16, 6],
            ],
          },
        ],
      }),
      vocabulary,
    ),
  ).toThrow(/axis-aligned/);
  expect(() =>
    projectRoadside({
      ...first,
      roadside: [
        { course: "marketFootway", segment: 0, side: "south", gap: [0.1, 1], roles: ["petals"] },
      ],
    }),
  ).toThrow(/No complete roadside band/);
  const impossible: SiteSketch = {
    ...first,
    items: first.items.map((item) => (item.id === "petals" ? { ...item, pin: [8, 8] } : item)),
  };
  const draft = await capability.author(
    context.seed,
    session,
    new Map([["sketch", canonicalJson(impossible)]]),
  );
  const journal = new WorldJournal(genesis),
    receipt = await (await installedWorldGeneration()).handle(journal, draft.command, signal);
  expect(receipt.kind).not.toBe("Committed");
  expect(journal.head().revision).toBe(0);
}, 20_000);

const rangedBand = {
  course: "viaductWalk",
  segment: 0,
  side: "north",
  gap: [0.6, 9.5],
  roles: ["clockFaces", "waterPoints"],
} as const;
const clockGroup = {
  id: "clockFaces",
  form: "civic-fixtures:PublicClock",
  amount: [2, 4],
} as const;
const waterGroup = {
  id: "waterPoints",
  form: "utility-fixtures:WaterFixture",
  amount: [2, 4],
} as const;
const namedFixture = { id: "retainedDesign", form: "utility-fixtures:WaterStand" } as const;
const rangedSketch: SiteSketch = {
  size: 24,
  cellSize: 1.5,
  relief: 0.8,
  vegetation: 0.58,
  rivers: 0,
  lakes: 0,
  style: { period: 0.82, richness: 0.37, hue: 302 },
  samples: [],
  links: [],
  courses: [
    {
      id: rangedBand.course,
      layer: "road",
      vertices: [
        [21, 11],
        [2, 11],
      ],
    },
  ],
  items: [clockGroup, { ...waterGroup, include: [namedFixture.id] }, namedFixture],
  roadside: [rangedBand],
};

it("binds two independent ranged fixture populations and their named exception without listing positions", async () => {
  const current = await bundledSite(),
    host = await installedWorldGeneration(),
    context = allocatePlayerDraft(parseWorldSeed(19343), session),
    { capability, genesis } = await resolvePlayerCatalog(current.metadata.lock, context),
    draft = await capability.author(
      context.seed,
      session,
      new Map([["sketch", canonicalJson(rangedSketch)]]),
    ),
    journal = new WorldJournal(genesis),
    receipt = await host.handle(journal, draft.command, signal);
  expect(receipt, canonicalJson(receipt)).toMatchObject({
    kind: "Committed",
    outcome: { revision: 1 },
  });
  const cold = WorldJournal.recover(genesis, structuredClone(journal.captureRootCheckpoint())),
    { request, plan } = await restoreSite(cold, undefined, current);
  const groups = request.populations ?? [],
    clocks = groups.find((g) => g.role === "clockFaces"),
    services = groups.find((g) => g.role === "waterPoints");
  expect(clocks).toMatchObject({ min: 2, max: 4 });
  expect(services).toMatchObject({ min: 2, max: 4, members: ["retainedDesign"] });
  expect(services?.ids).toContain("retainedDesign");
  for (const group of [clocks, services]) {
    expect(group?.ids.length).toBeGreaterThanOrEqual(2);
    expect(group?.ids.length).toBeLessThanOrEqual(4);
  }
  const members = new Map([
    ...(clocks?.ids.map((id) => [id, "civic-fixtures:PublicClock"] as const) ?? []),
    ...(services?.ids.map((id) => [id, "utility-fixtures:WaterFixture"] as const) ?? []),
  ]);
  expect(members.size).toBe(plan.placed.length);
  expect(plan.placed.find((p) => p.id === "retainedDesign")?.form).toBe(
    "utility-fixtures:WaterStand",
  );
  for (const p of plan.placed) {
    expect(p.pin).toBeUndefined();
    expect(p.support).toBe("land");
    expect(current.metadata.isSubtype(p.form, members.get(p.id) ?? "")).toBe(true);
    expect(cold.read().asset(parseDurableId("site:" + p.id, ""))?.recipe.outputType).toBe(p.form);
  }

  const metres = (cell: number) => (cell - plan.size / 2) * plan.cellSize,
    centre = metres(11.5),
    [min, max] = rangedBand.gap;
  for (const detail of ["near", "far"] as const) {
    const geometry = buildSiteGeometry(plan, detail, 0, plan.size, undefined, current.stock);
    const pavement = pathEdge(geometry, 2, -1, centre, [metres(3), metres(21)]);
    expect(pavement).toBeGreaterThan(0.2);
    expect(new Set(geometry.owners.map(({ id }) => id))).toEqual(new Set(members.keys()));
    for (const { bounds } of geometry.owners) {
      expect(centre - pavement - bounds.max[2]).toBeGreaterThanOrEqual(min);
      expect(centre - pavement - bounds.min[2]).toBeLessThanOrEqual(max);
    }
  }
}, 20_000);

it("fits compact providers in a one-row band and cannot exempt a named member from a population offset", async () => {
  const current = await bundledSite(),
    host = await installedWorldGeneration(),
    context = allocatePlayerDraft(parseWorldSeed(19343), session),
    { capability, genesis } = await resolvePlayerCatalog(current.metadata.lock, context);
  const run = async (sketch: SiteSketch) => {
    const authored = await capability.author(
        context.seed,
        session,
        new Map([["sketch", canonicalJson(sketch)]]),
      ),
      journal = new WorldJournal(genesis);
    return { journal, result: await host.handle(journal, authored.command, signal) };
  };
  const narrow = { ...rangedBand, gap: [0.6, 3.42] } as const;
  const correct = await run({
    ...rangedSketch,
    items: [waterGroup],
    roadside: [{ ...narrow, roles: ["waterPoints"] }],
  });
  expect(correct.result, canonicalJson(correct.result)).toMatchObject({ kind: "Committed" });
  const { plan } = await restoreSite(correct.journal, undefined, current);
  expect(plan.placed.length).toBeGreaterThanOrEqual(2);
  expect(plan.placed.every((p) => p.at[1] === 9 && p.width === 1 && p.depth === 1)).toBe(true);

  // The identical nonempty strip did fit a range of compact native stock. It
  // cannot fit the clock population, and the gateway may not commit just water.
  const tooNarrow = await run({
    ...rangedSketch,
    items: [clockGroup, waterGroup],
    roadside: [narrow],
  });
  expect(tooNarrow.result.kind).not.toBe("Committed");
  expect(tooNarrow.journal.head().revision).toBe(0);

  // This exact pin is outside the far edge, beyond all generated paint.
  // It is valid for an independent fixture, but not for the same fixture
  // explicitly counted within the bounded compatible population.
  const outside = { ...namedFixture, pin: [10, 3] } as const;
  const distinct = await run({ ...rangedSketch, items: [clockGroup, waterGroup, outside] });
  expect(distinct.result, canonicalJson(distinct.result)).toMatchObject({ kind: "Committed" });
  expect(
    (await restoreSite(distinct.journal, undefined, current)).plan.placed.find(
      (p) => p.id === namedFixture.id,
    )?.at,
  ).toEqual(outside.pin);

  const escaped = await run({
    ...rangedSketch,
    items: [clockGroup, { ...waterGroup, include: [namedFixture.id] }, outside],
  });
  expect(escaped.result.kind).not.toBe("Committed");
  expect(escaped.journal.head().revision).toBe(0);
}, 20_000);
