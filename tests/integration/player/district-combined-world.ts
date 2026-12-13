import { expect } from "vitest";
import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import type { Cell, SiteSketch } from "@scenurgy/settlement-pack";
import {
  foothillSitePack,
  regionalSitePack,
  installSiteProviders,
  siteDraft,
  siteGeneration,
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
 * @param rooms - Independent exact room provider selected by this test installation.
 * @param stock - Optional district provider, linked exactly in each realm.
 * @returns Independent trusted Terrain, regional road, Levels, Furniture and Buildings. */
export function districtWorldPacks(
  calls: number[],
  rooms: SiteProviderPack = levels,
  stock = supplier,
) {
  return [foothillSitePack, regionalSitePack, rooms, furniture, props, stock(calls)];
}

/** @param seed - Stable combined survey seed.
 * @param floors - The author's exact district interval within one real landing.
 * @param options - Independent rooms, explicit placements/paving and optional real Worker telemetry.
 * @returns Ordinary worker and terminal World evidence under separately linked editions. */
export async function runDistrictWorld(
  seed: number,
  floors: Cell,
  options: {
    readonly rooms?: SiteProviderPack;
    readonly stock?: (calls: number[]) => SiteProviderPack;
    readonly joinExit?: true;
    readonly hallPin?: Cell;
    readonly samples?: SiteSketch["samples"];
    readonly courses?: SiteSketch["courses"];
    readonly telemetry?: Telemetry;
  } = {},
) {
  const trials: number[] = [];
  const kit = await installSiteProviders(districtWorldPacks([], options.rooms, options.stock));
  const kernel = await installSiteProviders(
    districtWorldPacks(trials, options.rooms, options.stock).reverse(),
  );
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
    samples: options.samples ?? [],
    style: { period: 0.36, richness: 0.63, hue: 118 },
    items: [
      {
        id: "hall",
        form: "rooms:Interior",
        floors: 2,
        region: [3, 4, 16, 27],
        ...(options.hallPin && { pin: options.hallPin }),
      },
      { id: "desk", form: "furnish:WritingDesk" },
      { id: "seat", form: "furnish:SpindleChair" },
      { id: "case", form: "props:TravelChest" },
      ...(options.joinExit ? [{ id: "well", form: "well" as const, pin: [22, 26] as const }] : []),
    ],
    links: [
      { from: "hall", to: "desk", kind: "servedBy" },
      { from: "desk", to: "seat", kind: "servedBy" },
      { from: "hall", to: "case", kind: "servedBy" },
      ...(options.joinExit
        ? [{ from: "hall", to: "well", kind: "connect" as const, distance: 1 }]
        : []),
    ],
    courses: options.courses ?? [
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
  const telemetry = options.telemetry ?? new Telemetry("test.signed-height", false);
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
