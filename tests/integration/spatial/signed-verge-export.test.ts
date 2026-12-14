import { assert, expect, it } from "vitest";
import {
  author,
  canonicalJson,
  GenerationGateway,
  parseDurableId,
  parseWorldSeed,
  type GenerationDraft,
} from "@scenurgy/contracts";
import type { SiteSketch } from "@scenurgy/settlement-pack";
import {
  restoreSite,
  siteAuthority,
  siteContext,
  siteDraft,
  siteFrame,
} from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import {
  sidewalkStyledVergeCatalog,
  sidewalkVergeGroupCatalog,
} from "../../../apps/client/composition/site/sidewalk-fixtures.edition";
import { siteForLock } from "../../../apps/client/composition/site-installation";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import {
  exportSidewalkVergeProposal,
  restoreSidewalkFixtures,
  reviewSidewalkFixtures,
  sidewalkFixtureGeneration,
} from "../../../apps/client/composition/transport/sidewalk-fixtures";
import { continueSaved } from "./signed-companion-continue";

const signal = new AbortController().signal;
async function twoPromenades(catalog = sidewalkVergeGroupCatalog) {
  const genesis = {
    catalog,
    world: parseDurableId("player:world-74b83cb5-0c00-4350-a441-c012b3f082aa", ""),
    timeline: parseDurableId("player:root-74b83cb5-0c00-4350-a441-c012b3f082aa", ""),
    seed: parseWorldSeed(238),
    writerEpoch: 1,
    nextSequence: 1,
    revision: 0,
  };
  const world = new WorldJournal(genesis);
  const input: SiteSketch = {
    size: 23,
    cellSize: 7.5,
    relief: 0,
    vegetation: 0,
    lakes: 0,
    rivers: 0,
    items: [{ id: "wayfinding", form: "lamp", pin: [6, 2] }],
    links: [],
    samples: [],
    style: { period: 0.79, hue: 152, richness: 0.43 },
    courses: [
      {
        id: "retained-public",
        layer: "road",
        vertices: [
          [11, 0],
          [11, 22],
        ],
      },
    ],
    frontages: [
      {
        id: "gallery-cut",
        type: "built:Dwelling",
        floors: [1, 2],
        count: [2, 2],
        min: [-34, -88],
        end: [47, -45],
        promenade: [
          [32, -85],
          [26, -49],
        ],
        walkWidth: 1.2,
        subdivide: true,
      },
      {
        id: "north-homes",
        type: "built:MultiFamily",
        floors: [3, 5],
        count: [2, 2],
        min: [-34, -43],
        end: [47, -3],
        promenade: [
          [24, -41],
          [30, -5],
        ],
        walkWidth: 1.2,
        subdivide: true,
      },
    ],
  };
  const host = await sidewalkFixtureGeneration();
  const created = await host.handle(world, siteDraft(genesis, input), signal);
  assert(created.kind === "Committed", canonicalJson(created));
  const kit = await siteForLock(genesis.catalog);
  const { plan } = await restoreSite(world, undefined, kit);
  expect(plan.blockStreets?.map((street) => street.zone)).toEqual(["gallery-cut", "north-homes"]);
  return { world, genesis, kit, host };
}
it("asks which genuine signed street, then exports separate exact Director and explicit V3 drafts", async () => {
  const { world, genesis, kit, host } = await twoPromenades();
  const before = world.captureRootCheckpoint();
  const draft: GenerationDraft = {
    schemaVersion: 1,
    op: "World.Generate",
    commandId: "verge-export:mixed",
    world: genesis.world,
    timeline: genesis.timeline,
    catalog: genesis.catalog,
    seed: genesis.seed,
    context: siteContext,
    expectedRevision: 1,
    scope: { frame: siteFrame, unit: "m", min: [50, -5, -535], max: [205, 12, -305] },
    commit: { extent: "declaredRoles", evidence: "staticGeometry", allowPartial: false },
    entities: [
      { id: "time", type: "civic-fixtures:PublicClock", reuse: "new" },
      { id: "borders", type: "street-fixtures:Barrier", reuse: "new" },
      { id: "screen", type: "street-fixtures:Fence", reuse: "new" },
    ],
    constraints: [
      author.require("quantity", "site:count", author.ref("borders"), 2, 3),
      author.require("named-screen", "site:include", author.ref("borders"), author.ref("screen")),
    ],
  };
  const profile = { headroomMm: 2200, edgeInsetMm: 18, verge: { widthMm: 670, gapMm: 35 } };
  const ambiguous = {
    kind: "NeedsInput",
    reason: "AmbiguousStreet",
    streets: [
      { zone: "gallery-cut", clearWidthMm: 1200 },
      { zone: "north-homes", clearWidthMm: 1200 },
    ],
  };
  expect(await exportSidewalkVergeProposal(world, canonicalJson(draft), profile, signal)).toEqual(
    ambiguous,
  );
  const archive = WorldJournal.recover(genesis, structuredClone(before));
  expect(await exportSidewalkVergeProposal(archive, canonicalJson(draft), profile, signal)).toEqual(
    ambiguous,
  );
  expect(world.captureRootCheckpoint()).toStrictEqual(before);

  const outside = canonicalJson({
    ...draft,
    scope: { ...draft.scope, min: [-122, -5, -535], max: [-58, 12, -305] },
  });
  expect(await exportSidewalkVergeProposal(world, outside, profile, signal)).toEqual({
    kind: "Unresolved",
    reason: "IncompleteContext",
  });

  // Narrow only the ordinary metric scope. No station, side, port or named
  // builder enters the Director's wire representation.
  const later: GenerationDraft = {
    ...draft,
    scope: { ...draft.scope, min: [50, -5, -440], max: [205, 12, -245] },
  };
  const raw = JSON.stringify(later, null, 2);
  const result = await exportSidewalkVergeProposal(world, raw, profile, signal);
  assert(result.kind === "Proposal", canonicalJson(result));
  expect(result.catalog).toBe(genesis.catalog);
  expect(result.selected.window.zone).toBe("north-homes");
  expect(result.director.command).toBe(raw);
  expect(structuredClone(result)).toStrictEqual(result);
  expect(result.director.hash).toBe(result.selected.intent);
  expect(result.explicit.hash).not.toBe(result.director.hash);
  expect(result.selected.bodies.find(({ role }) => role === "screen")?.type).toBe(
    "street-fixtures:Fence",
  );
  expect(result.selected.bodies.find(({ role }) => role === "time")?.type).toBe(
    "civic-fixtures:Clock",
  );
  expect(new Set(result.selected.bodies.map(({ source }) => source.zone))).toEqual(
    new Set(["north-homes"]),
  );
  const gateway = new GenerationGateway(kit.metadata, siteAuthority(world.head(), kit));
  for (const source of [result.director, result.explicit]) {
    const admitted = await gateway.admit(source.command);
    assert(admitted.kind === "Admitted");
    expect(admitted.hash).toBe(source.hash);
  }
  expect(world.captureRootCheckpoint()).toStrictEqual(before);

  // The portable export is not a review grant or an aggregate deployment.
  const ordinary = await installedWorldGeneration();
  expect(await ordinary.handle(world, result.explicit.command, signal)).toEqual({
    kind: "Unresolved",
    reason: "Unsupported",
  });
  await expect(host.handle(world, result.explicit.command, signal)).rejects.toMatchObject({
    code: "Unauthorized",
  });
  expect(world.captureRootCheckpoint()).toStrictEqual(before);

  // The user may review the explicit draft in the existing opt-in writer.
  // The external Director provenance is not smuggled into the durable receipt.
  const reviewed = await reviewSidewalkFixtures(world, result.explicit.command, signal);
  assert(reviewed);
  const applied = await host.handle(world, result.explicit.command, signal, reviewed);
  assert(applied.kind === "Committed", canonicalJson(applied));
  expect(applied.outcome.hash).toBe(result.explicit.hash);
  expect(applied.outcome.hash).not.toBe(result.director.hash);
  const cold = await continueSaved(world.captureRootCheckpoint());
  const bodies = await restoreSidewalkFixtures(cold.journal, signal);
  assert(bodies);
  expect(bodies).toHaveLength(result.selected.bodies.length);
  for (const selected of result.selected.bodies) {
    const reopened = bodies.find(
      ({ asset }) => asset.owner === applied.outcome.bindings[selected.role],
    );
    assert(reopened);
    expect(reopened.asset.recipe.provider).toBe(selected.provider);
    expect(reopened.asset.pose).toEqual(selected.pose);
    expect(reopened.measured.native.near.geometry.length).toBeGreaterThan(0);
    expect(reopened.measured.native.far.geometry.length).toBeGreaterThan(0);
  }
}, 70_000);

it("requires one measured street for a V4 palette even when the exact owner already has a station", async () => {
  const { world, genesis } = await twoPromenades(sidewalkStyledVergeCatalog);
  const before = world.captureRootCheckpoint();
  const profile = { headroomMm: 2200, edgeInsetMm: 18, verge: { widthMm: 670, gapMm: 35 } };
  const draft: GenerationDraft = {
    schemaVersion: 1,
    op: "World.Generate",
    commandId: "verge-style:two-corridors",
    world: genesis.world,
    timeline: genesis.timeline,
    catalog: genesis.catalog,
    seed: genesis.seed,
    context: siteContext,
    expectedRevision: 1,
    scope: { frame: siteFrame, unit: "m", min: [50, -5, -535], max: [205, 12, -305] },
    commit: { extent: "declaredRoles", evidence: "staticGeometry", allowPartial: false },
    entities: [{ id: "public-time", type: "civic-fixtures:PublicClock", reuse: "new" }],
    constraints: [author.require("colour", "site:palette", 0.79, 0.43, 24)],
  };
  expect(await exportSidewalkVergeProposal(world, canonicalJson(draft), profile, signal)).toEqual({
    kind: "NeedsInput",
    reason: "AmbiguousStreet",
    streets: [
      { zone: "gallery-cut", clearWidthMm: 1200 },
      { zone: "north-homes", clearWidthMm: 1200 },
    ],
  });
  const single: GenerationDraft = {
    ...draft,
    scope: { ...draft.scope, min: [50, -5, -440], max: [205, 12, -245] },
  };
  const ready = await exportSidewalkVergeProposal(world, canonicalJson(single), profile, signal);
  assert(ready.kind === "Proposal", canonicalJson(ready));
  expect(ready.selected.window.zone).toBe("north-homes");
  const exact = JSON.parse(ready.explicit.command) as GenerationDraft;
  expect(await reviewSidewalkFixtures(world, ready.explicit.command, signal)).toBeDefined();
  const widened = canonicalJson({ ...exact, scope: draft.scope });
  expect(await reviewSidewalkFixtures(world, widened, signal)).toBeUndefined();
  expect(world.captureRootCheckpoint()).toStrictEqual(before);
}, 65_000);
