import { expect, it } from "vitest";
import { canonicalHash, canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { buildSiteGeometry, type Cell, type SiteSketch } from "@scenurgy/settlement-pack";
import { planSiteFrontier } from "@scenurgy/settlement-pack/frontier";
import {
  foothillSitePack,
  regionalSitePack,
  installSiteProviders,
  siteDraft,
  siteGeneration,
  restoreSite,
} from "@scenurgy/settlement-pack/specialists";
import type { SiteProviderPack } from "@scenurgy/settlement-pack/specialists";
import levels from "@scenurgy/levels-pack/site-stock";
import furniture from "@scenurgy/furniture-pack/site-stock";
import props from "@scenurgy/indoor-props-pack/site-stock";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import { planSite } from "../../../apps/client/compute/site";
import { transport } from "../assets/site-transport";

/** @param trials - Observed actual fabrication calls in this local realm.
 * @returns One independent native provider. Heights share the same plan dimensions,
 * but the third-storey loading hoist adds a physically wider bearing. */
function supplier(trials: number[]): SiteProviderPack {
  return {
    namespace: "cooperage",
    version: "1.0.0",
    symbols: [
      { id: "cooperage:Works", kind: "type", label: "Cooperage", parents: ["site:Shelter"] },
      {
        id: "cooperage:building",
        kind: "provider",
        label: "Timber cooperage",
        outputs: ["cooperage:Works"],
      },
    ],
    recipes: [
      {
        provider: "cooperage:building",
        type: "cooperage:Works",
        form: "cooperage:workshop",
        version: "1.0.0",
        width: 1,
        depth: 1,
        floors: 3,
        maxFloors: 3,
        water: false,
        entrance: true,
        useApproach: true,
        services: ["site:Shelter"],
        build(frame, item, width, depth) {
          trials.push(item.floors);
          const x = width / 2 - 0.16,
            z = depth / 2 - 0.14;
          const h = 2.65 * item.floors;
          for (let story = 0; story < item.floors; story++) {
            const y = story * 2.65;
            frame.face(
              "floor." + String(story),
              "wood",
              0x7a5530,
              [-x, y, -z],
              [-x, y, z],
              [x, y, z],
              [x, y, -z],
            );
          }
          frame.face("roof", "wood", 0x8a5542, [-x, h, -z], [-x, h, z], [x, h, z], [x, h, -z]);
          frame.face("rear", "wood", 0x91694a, [-x, 0, -z], [-x, h, -z], [x, h, -z], [x, 0, -z]);
          if (item.floors > 2) {
            // This design's third storey uses an outside loading stair. Its
            // structural bearing is too wide for this pad, including clearance.
            const edge = width / 2 + 1.1;
            frame.face(
              "hoist.support",
              "wood",
              0x875b32,
              [edge, 0, 0],
              [edge, h, 0],
              [edge, h, 0.25],
              [edge, 0, 0.25],
            );
          }
        },
        verify(_item, mesh) {
          return mesh.batches.some((b) => b.parts.some(({ part }) => part === "roof"));
        },
      },
    ],
  };
}

/** @param calls - Actual native construction observations for this installation.
 * @returns Independent trusted Terrain, regional road, Levels, Furniture and Buildings. */
function suppliers(calls: number[]) {
  return [foothillSitePack, regionalSitePack, levels, furniture, props, supplier(calls)];
}

/** @param seed - Stable combined survey seed.
 * @param floors - The author's exact district interval within one real landing.
 * @returns Ordinary worker and terminal World evidence under separately linked editions. */
async function run(seed: number, floors: Cell) {
  const trials: number[] = [];
  const kit = await installSiteProviders(suppliers([]));
  const kernel = await installSiteProviders(suppliers(trials).reverse());
  const genesis = {
    world: parseDurableId("test:combined-height", ""),
    timeline: parseDurableId("test:origin", ""),
    seed: parseWorldSeed(seed),
    catalog: kit.metadata.lock,
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const journal = new WorldJournal(genesis);
  const before = journal.snapshot();
  const sketch: SiteSketch = {
    size: 37,
    cellSize: 4,
    relief: 4.6,
    vegetation: 0.29,
    rivers: 0,
    lakes: 0,
    samples: [],
    style: { period: 0.36, richness: 0.63, hue: 118 },
    items: [
      { id: "hall", form: "rooms:Interior", floors: 2, region: [3, 4, 16, 27] },
      { id: "desk", form: "furnish:WritingDesk" },
      { id: "seat", form: "furnish:SpindleChair" },
      { id: "case", form: "props:TravelChest" },
    ],
    links: [
      { from: "hall", to: "desk", kind: "servedBy" },
      { from: "desk", to: "seat", kind: "servedBy" },
      { from: "hall", to: "case", kind: "servedBy" },
    ],
    courses: [
      {
        id: "spine",
        layer: "road",
        vertices: [
          [2, 29],
          [36, 29],
        ],
      },
    ],
    frontages: [
      {
        id: "yard",
        type: "cooperage:Works",
        min: [38, 27],
        end: [41, 30],
        count: [1, 1],
        floors,
      },
    ],
  };
  const telemetry = new Telemetry("test.signed-height", false);
  const parent = telemetry.start("test.signed-height");
  const trace = telemetry.inject(parent);
  const worker = transport(telemetry, kernel);
  try {
    const host = await siteGeneration(
      journal,
      (request, signal, prior) =>
        planSite(worker.pool, request, telemetry, trace, signal, prior, genesis.catalog),
      { installation: kit },
    );
    const result = await host.handle(
      canonicalJson(siteDraft(genesis, sketch)),
      new AbortController().signal,
    );
    expect(worker.sent.length).toBeGreaterThan(0);
    expect(worker.detached()).toBe(true);
    return { result, genesis, before, journal, kit, trials };
  } finally {
    worker.pool.dispose();
    telemetry.finish(parent, "ok");
    await telemetry.shutdown();
  }
}

it("reopens a measured storey refusal inside the combined World without changing the signed lot", async () => {
  const active = await run(88032, [2, 3]);
  expect(active.result, canonicalJson(active.result)).toMatchObject({
    kind: "Committed",
    outcome: { revision: 1 },
  });
  expect([...new Set(active.trials)]).toEqual([3, 2]);
  const control = await run(88032, [2, 2]);
  expect(control.result, canonicalJson(control.result)).toMatchObject({ kind: "Committed" });
  const original = await restoreSite(control.journal, undefined, control.kit);
  const snapshot = active.journal.captureRootCheckpoint();
  expect(snapshot.batches).toHaveLength(1);
  expect(snapshot.receipts).toHaveLength(1);
  const cold = WorldJournal.recover(active.genesis, structuredClone(snapshot));
  const independent = await installSiteProviders(suppliers([]).reverse());
  const published = await restoreSite(cold, undefined, independent);
  expect(independent.metadata.lock).toBe(active.kit.metadata.lock);
  expect(published.request.frontages?.[0]?.floors).toEqual([2, 3]);
  expect(published.plan.districts).toEqual(original.plan.districts);
  expect(published.plan.districts).toMatchObject([
    {
      item: { at: [39, 28], turn: 0, floors: 2, form: "cooperage:workshop" },
      front: [39, 29],
      port: "road:36:29:1:0",
    },
  ]);
  const terrain = published.plan.tiles.map(({ y }) => y);
  expect(Math.max(...terrain) - Math.min(...terrain)).toBeGreaterThan(0.5);
  const field = planSiteFrontier(published.request, published.plan, independent.stock, independent);
  if (field.kind !== "Planned") throw Error(field.detail);
  expect(field.sample(39, 29)).toMatchObject({ road: true, port: "road:36:29:1:0" });
  expect(published.plan.placed.filter((p) => p.bay?.owner === "hall")).toHaveLength(3);
  for (const detail of ["near", "far"] as const) {
    const mesh = buildSiteGeometry(
      published.plan,
      detail,
      0,
      published.plan.size,
      undefined,
      independent.stock,
    );
    const parts = mesh.batches.flatMap(({ parts }) => parts);
    for (const owner of ["hall", "desk", "seat", "case"])
      expect(parts.some((span) => span.owner === owner && span.faceCount > 0)).toBe(true);
  }
  expect(cold.captureRootCheckpoint()).toEqual(snapshot);
}, 20000);

it("keeps the previous successful draw byte-exact after cold replay", async () => {
  const original = await run(88031, [2, 3]);
  expect(original.result, canonicalJson(original.result)).toMatchObject({ kind: "Committed" });
  expect([...new Set(original.trials)]).toEqual([2]);
  const accepted = await restoreSite(original.journal, undefined, original.kit);
  expect(accepted.plan.districts).toMatchObject([
    { item: { at: [39, 28], turn: 1, floors: 2, form: "cooperage:workshop" }, front: [40, 28] },
  ]);
  const archive = original.journal.captureRootCheckpoint();
  expect(await canonicalHash(archive)).toBe(
    "d088699802d011c1b00a2de21355123afe2c582b4c42d74a40bf0dbdba42270e",
  );
  const reader = WorldJournal.recover(original.genesis, structuredClone(archive));
  expect(reader.captureRootCheckpoint()).toEqual(archive);
  expect((await restoreSite(reader, undefined, original.kit)).plan).toEqual(accepted.plan);
}, 15000);

it("never relaxes an exact tall building pin or publishes a prefix", async () => {
  const pinned = await run(88032, [3, 3]);
  expect(pinned.result).toMatchObject({ kind: "Unresolved" });
  expect([...new Set(pinned.trials)]).toEqual([3]);
  expect(pinned.journal.head()).toBe(pinned.before.head);
  expect(pinned.journal.read()).toBe(pinned.before.view);
  expect(pinned.journal.batches(undefined, 2)).toEqual([]);
  expect(pinned.journal.commandReceipts(undefined, 2)).toEqual([]);
}, 25000);
