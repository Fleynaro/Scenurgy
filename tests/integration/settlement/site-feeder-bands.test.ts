import { canonicalHash, canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { InstalledLayoutRegistry } from "@scenurgy/generation";
import type { Cell, SiteSketch } from "@scenurgy/settlement-pack";
import type { FrontageZone } from "@scenurgy/settlement-pack/frontier";
import {
  buildFrontierBlock,
  checkDistricts,
  frontierSide,
  planSiteFrontier,
  verifyFrontierStock,
} from "@scenurgy/settlement-pack/frontier";
import {
  feederSitePack,
  installSiteProviders,
  regionalSitePack,
  restoreSite,
  siteDraft,
  siteLayoutCapability,
} from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { expect, it } from "vitest";

const id = (value: string) => parseDurableId(value, "");
const stop = new AbortController().signal;
const samples = [
  { axis: "east", seed: 4137, cellSize: 3.8 },
  { axis: "south", seed: 9208, cellSize: 5.25 },
] as const;
type Survey = (typeof samples)[number];
interface Controls {
  readonly reverse?: boolean;
  readonly blocked?: boolean;
  readonly excess?: boolean;
  readonly overlap?: boolean;
}

/** The Director marks an interior public spine and scopes two remote
 * districts. It does not draw either approach, choose a signed port,
 * or list exterior recipes. Rotating the coordinate basis preserves the
 * separation requirement and leaves the physical choice to the host. */
function draftOn(sample: Survey, { reverse, blocked, excess, overlap }: Controls) {
  const size = excess ? 31 : 19;
  const turn = ([x, z]: Cell): Cell => (sample.axis === "east" ? [x, z] : [z, x]);
  const bands = excess
    ? ([
        [2, 5],
        [7, 10],
        [12, 15],
        [17, 20],
        [22, 25],
      ] as const)
    : overlap
      ? ([
          [2, 10],
          [5, 14],
        ] as const)
      : ([
          [2, 8],
          [12, 18],
        ] as const);
  const frontages: FrontageZone[] = bands.map(([first, end], i) => ({
    id: "sector" + String(i),
    type: "site:Tent",
    min: turn([size + (overlap && i ? 32 : 1), first]),
    end: turn([size + (overlap && i ? 57 : 26), end]),
    count: [2, 2],
  }));
  const [low, high] = bands[0];
  const sketch: SiteSketch = {
    size,
    cellSize: sample.cellSize,
    lakes: 0,
    rivers: 0,
    relief: 0,
    vegetation: 0,
    style: { period: 0.24, richness: 0.51, hue: sample.seed % 360 },
    items: [],
    links: [],
    courses: [
      {
        id: "spine",
        layer: "road",
        vertices: [turn([size - 3, 1]), turn([size - 3, size - 2])],
      },
    ],
    samples: blocked
      ? Array.from({ length: high - low }, (_, i) => ({
          at: turn([size - 1, low + i]),
          layer: "road",
          value: 0,
        }))
      : [],
    frontages: reverse ? [...frontages].reverse() : frontages,
  };
  return { sketch, frontages, size };
}

async function generate(sample: Survey, controls: Controls = {}) {
  const packs = [regionalSitePack, feederSitePack];
  const kit = await installSiteProviders(controls.reverse ? [...packs].reverse() : packs);
  const genesis = {
    world: id("districts:separate"),
    timeline: id("districts:root"),
    revision: 0,
    writerEpoch: 1,
    nextSequence: 1,
    seed: parseWorldSeed(sample.seed),
    catalog: kit.metadata.lock,
  };
  const { sketch, frontages, size } = draftOn(sample, controls);
  const writer = new InstalledLayoutRegistry([siteLayoutCapability(kit)]);
  const journal = new WorldJournal(genesis);
  const before = journal.snapshot();
  const result = await writer.handle(journal, canonicalJson(siteDraft(genesis, sketch)), stop);
  return { journal, genesis, kit, before, result, frontages, size };
}

it.each(samples)(
  "derives disjoint same-side $axis approaches in one ordinary World command",
  async (sample) => {
    const { journal, genesis, kit, result, frontages, size } = await generate(sample);
    expect(result, canonicalJson(result)).toMatchObject({
      kind: "Committed",
      outcome: { revision: 1 },
    });
    const checkpoint = journal.captureRootCheckpoint();
    const restored = WorldJournal.recover(genesis, structuredClone(checkpoint));
    const { request, plan } = await restoreSite(restored, undefined, kit);
    const { feeders, districts } = plan;
    expect(checkpoint.batches).toHaveLength(1);
    expect(feeders).toHaveLength(2);
    expect(districts).toHaveLength(4);
    if (!feeders || !districts) throw Error("Missing separate signed constructions");
    const field = planSiteFrontier(request, plan, kit.stock, kit);
    if (field.kind !== "Planned") throw Error(field.detail);
    expect(new Set(feeders.map((p) => p.port)).size).toBe(2);
    const claimed = new Set<number>();
    for (const zone of frontages) {
      const plots = districts.filter((plot) => plot.zone === zone.id);
      expect(plots).toHaveLength(2);
      const ports = new Set(plots.map((plot) => plot.port));
      expect(ports.size).toBe(1);
      const feeder = feeders.find(({ port }) => ports.has(port));
      if (!feeder) throw Error("No feeder from zone to the old road");
      const port = field.ports.find(({ id: key }) => key === feeder.port);
      if (!port) throw Error("No verified outlet for the feeder");
      const axial = sample.axis === "east" ? 0 : 1,
        transverse = sample.axis === "east" ? 1 : 0;
      expect(port.at[axial]).toBe(size - 1);
      expect(port.at[transverse]).toBeGreaterThanOrEqual(zone.min[transverse]);
      expect(port.at[transverse]).toBeLessThan(zone.end[transverse]);
      for (const i of feeder.cells.slice(1)) {
        expect(claimed.has(i)).toBe(false);
        claimed.add(i);
        expect(plan.tiles[i]).toMatchObject({ road: true, water: false, bridge: false });
      }
      const [origin] = feeder.cells;
      if (origin === undefined) throw Error("Missing old root of the arm");
      expect(plan.tiles[origin]?.road).toBe(true);
      for (const { item, front, port: lane } of plots) {
        expect(field.sample(...front)).toMatchObject({ road: true, water: false, port: lane });
        const page: Cell = [
          Math.floor(item.at[0] / frontierSide),
          Math.floor(item.at[1] / frontierSide),
        ];
        const { geometry } = buildFrontierBlock(field, page);
        if (!geometry) throw Error("Missing indexed signed plot");
        expect(geometry.owners.map(({ id: who }) => who)).toContain(item.id);
        expect(verifyFrontierStock(field, page, geometry)).toBe(true);
      }
    }
    expect(checkDistricts(request, { ...plan, feeders: feeders.slice(1) }, kit)).toBe(false);
    expect(checkDistricts(request, plan, kit)).toBe(true);
    const reversed = await generate(sample, { reverse: true });
    expect(reversed.result.kind).toBe("Committed");
    expect((await restoreSite(reversed.journal, undefined, reversed.kit)).plan).toEqual(plan);
  },
);

it("does not silently omit the district with its complete local rim prohibited", async () => {
  const { journal, before, result } = await generate(samples[1], { blocked: true });
  expect(result.kind).toBe("Unresolved");
  expect(journal.head()).toBe(before.head);
  expect(journal.read()).toBe(before.view);
  expect(journal.batches(undefined, 1)).toEqual([]);
  expect(journal.receipt(id("site:generate"))).toBeUndefined();
});

it("reports the existing four-arm limit before publishing any of five disjoint zones", async () => {
  const { journal, before, result } = await generate(samples[0], { excess: true });
  expect(result).toEqual({ kind: "Unresolved", reason: "BudgetExceeded" });
  expect(journal.head()).toBe(before.head);
  expect(journal.read()).toBe(before.view);
  expect(journal.batches(undefined, 1)).toEqual([]);
});

it("preserves the baseline complete checkpoint for compatible same-side bands", async () => {
  const { journal, kit, result } = await generate(samples[0], { overlap: true });
  expect(result, canonicalJson(result)).toMatchObject({ kind: "Committed" });
  const { plan } = await restoreSite(journal, undefined, kit);
  expect(plan.feeders).toHaveLength(1);
  expect(plan.districts).toHaveLength(4);
  // Captured through the unchanged public writer at 3cc61bf. Neither the
  // one-mouth ordering nor any persisted recipe or receipt should change.
  expect(await canonicalHash(journal.captureRootCheckpoint())).toBe(
    "a5e6ffbf46d705d5e0f7d1d56a62229ce49c722b3f183afa9a60c06588d527c0",
  );
});
