import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import type { Cell, SiteSketch } from "@scenurgy/settlement-pack";
import {
  buildFrontierBlock,
  checkDistricts,
  frontierSide,
  planDistricts,
  planSiteFrontier,
  regionalVersion,
  verifyFrontierStock,
} from "@scenurgy/settlement-pack/frontier";
import { restoreSite, siteDraft } from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { expect, it } from "vitest";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { bundledSite, siteForLock } from "../../../apps/client/composition/site-installation";

const size = 27,
  signal = new AbortController().signal,
  id = (value: string) => parseDurableId(value, "");
const examples = [
  { seed: 612915, station: 3, pitch: 5.85, transpose: false },
  { seed: 778963, station: 3, pitch: 6.1, transpose: true },
] as const;
type Survey = (typeof examples)[number];

/** Independent original street is intentionally kept in both requests.
 * The Director changes only a cardinality; no new approach is drawn. */
function sketch(sample: Survey, count: number, sealed: boolean): SiteSketch {
  const { station, pitch, transpose } = sample;
  const at = (x: number, z: number): Cell => (transpose ? [z, x] : [x, z]);
  return {
    size,
    cellSize: pitch,
    relief: 0,
    vegetation: 0,
    rivers: 0,
    lakes: 0,
    style: { period: 0.65, richness: 0.35, hue: 192 },
    items: [],
    links: [],
    courses: [
      { id: "spine", layer: "road", vertices: [at(size - 3, 1), at(size - 3, size - 2)] },
      { id: "original", layer: "road", vertices: [at(size - 3, station), at(size - 1, station)] },
    ],
    samples: sealed
      ? Array.from({ length: size }, (_, index) => index)
          .filter((i) => i !== station)
          .map((i) => ({
            at: at(size - 1, i),
            layer: "road" as const,
            value: 0,
          }))
      : [],
    frontages: [
      {
        id: "homes",
        type: "built:MultiFamily",
        min: at(34, 1),
        end: at(51, 16),
        count: [count, count],
        floors: [3, 5],
      },
    ],
  };
}

async function generate(survey: Survey, count: number, sealed = false) {
  const kit = await bundledSite();
  const root = {
    world: id("partial:districts"),
    timeline: id("partial:survey"),
    catalog: kit.metadata.lock,
    writerEpoch: 1,
    revision: 0,
    nextSequence: 1,
    seed: parseWorldSeed(survey.seed),
  };
  const host = await installedWorldGeneration();
  const journal = new WorldJournal(root);
  const before = journal.snapshot();
  const input = sketch(survey, count, sealed);
  const result = await host.handle(journal, canonicalJson(siteDraft(root, input)), signal);
  return { result, root, journal, before, input };
}

async function read(data: Awaited<ReturnType<typeof generate>>) {
  expect(data.result, canonicalJson(data.result)).toMatchObject({
    kind: "Committed",
    outcome: { revision: 1 },
  });
  const { root, journal } = data;
  const archive = journal.captureRootCheckpoint();
  expect(archive.batches).toHaveLength(1);
  const kit = await siteForLock(root.catalog);
  const cold = WorldJournal.recover(root, structuredClone(archive));
  const { request, plan } = await restoreSite(cold, undefined, kit);
  const field = planSiteFrontier(request, plan, kit.stock, kit);
  if (field.kind !== "Planned" || !plan.districts) throw Error("Missing verified signed plots");
  return { field, request, plan, kit, plots: plan.districts };
}

it("extends a partly served Standard district without changing or discarding its original road", async () => {
  const one = await read(await generate(examples[0], 1));
  expect(one.plots).toHaveLength(1);
  expect(one.plan.feeders).toBeUndefined();
  const prior = one.field.ports.find((p) => p.id === one.plots[0]?.port);
  const zone = one.request.frontages?.[0];
  if (!prior || !zone) throw Error("Missing already supported street");
  const two = await read(await generate(examples[0], 2));
  const observed = new Map<string, number>();
  expect(
    planDistricts(
      {
        ...one,
        grant: {
          min: [-100, -100],
          end: [100, 100],
          catalog: one.kit.metadata.lock,
          generation: regionalVersion,
          excluded: [],
        },
      },
      [{ ...zone, count: [2, 2] }],
      (id, n) => observed.set(id, n),
    ),
  ).toEqual({ kind: "Unresolved", reason: "NoFrontage" });
  expect([...observed]).toEqual([[zone.id, 1]]);

  expect(two.plots).toHaveLength(2);
  expect(two.plan.feeders).toHaveLength(1);
  const inferred = two.plan.feeders?.[0];
  if (!inferred) throw Error("Missing derived approach");
  expect(two.field.ports.filter((p) => p.id !== inferred.port)).toEqual(one.field.ports);
  expect(new Set(two.plots.map((p) => p.port))).toEqual(new Set([prior.id, inferred.port]));
  expect(checkDistricts(two.request, { ...two.plan, feeders: [] }, two.kit)).toBe(false);
  const owners = new Set<string>();
  for (const { front, port, item } of two.plots) {
    expect(item.form).toBe("built:Apartments");
    expect(two.field.sample(...front)).toMatchObject({ road: true, water: false, port });
    const page: Cell = [
      Math.floor(item.at[0] / frontierSide),
      Math.floor(item.at[1] / frontierSide),
    ];
    owners.add(page.join(":"));
    const { geometry } = buildFrontierBlock(two.field, page);
    if (!geometry) throw Error("Missing measured apartment mesh");
    expect(geometry.owners.some((o) => o.id === item.id)).toBe(true);
    expect(verifyFrontierStock(two.field, page, geometry)).toBe(true);
  }
  expect(owners.size).toBe(2);
}, 25_000);

it("does not infer new pavement when a different installed street already has enough capacity", async () => {
  const old = await read(await generate(examples[1], 2));
  expect(old.plan.feeders).toBeUndefined();
  expect(old.plots).toHaveLength(2);
  expect(new Set(old.plots.map((p) => p.port)).size).toBe(1);
}, 25_000);

it("keeps the usable old mouth without publishing an unserviceable second plot", async () => {
  const one = await read(await generate(examples[0], 1, true));
  expect(one.plots).toHaveLength(1);
  expect(one.plan.feeders).toBeUndefined();
  const blocked = await generate(examples[0], 2, true);
  expect(blocked.result.kind).toBe("Unresolved");
  expect(blocked.journal.head()).toBe(blocked.before.head);
  expect(blocked.journal.read()).toBe(blocked.before.view);
  expect(blocked.journal.batches(undefined, 1)).toEqual([]);
  expect(blocked.journal.receipt(id("site:generate"))).toBeUndefined();
}, 25_000);
