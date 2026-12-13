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
