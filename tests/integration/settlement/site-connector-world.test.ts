import { expect, it } from "vitest";
import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import { solveSite, type SitePlan, type SiteSketch } from "@scenurgy/settlement-pack";
import {
  regionalSitePack,
  feederSitePack,
  avenueSitePack,
  connectorSitePack,
  installSiteProviders,
  siteDraft,
  siteGeneration,
  restoreSite,
  type SiteInstallation,
} from "@scenurgy/settlement-pack/specialists";
import {
  avenueId,
  checkDistricts,
  planSiteFrontier,
  populateDistricts,
} from "@scenurgy/settlement-pack/frontier";
import { siteReply } from "../../../apps/client/compute/site/packet";
import { connectorGoal } from "./connector-goal";
import { signedJob } from "./tributary-worker";

const separate = [regionalSitePack, feederSitePack, avenueSitePack];
const linked = [...separate, connectorSitePack];
const signal = new AbortController().signal;

/** Create a new recipient even for deliberately refused transactions.
 * @param kit - Independently installed execution policy.
 * @param seed - World seed, not the surface generator's derived word. */
function blank(kit: SiteInstallation, seed: number) {
  const root = {
    world: parseDurableId("town:avenues", ""),
    timeline: parseDurableId("branch:isolated", ""),
    seed: parseWorldSeed(seed),
    catalog: kit.metadata.lock,
    writerEpoch: 1,
    nextSequence: 1,
    revision: 0,
  };
  return { root, journal: new WorldJournal(root) };
}

async function committed(south: boolean) {
  const { seed, sketch } = connectorGoal(south, south);
  const kit = await installSiteProviders(linked);
  const { root, journal } = blank(kit, seed);
  const command = canonicalJson(siteDraft(root, sketch));
  // Production coordinator and placement operation. No worker, browser,
  // prepared path or substitute region reader is involved in this test.
  const host = await siteGeneration(journal, undefined, { installation: kit });
  const outcome = await host.handle(command, signal);
  if (outcome.kind !== "Committed") throw Error(canonicalJson(outcome).slice(0, 600));
  const live = await restoreSite(journal, undefined, kit);
  const cold = WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint()));
  const reader = await installSiteProviders([...linked].reverse());
  const { request, plan } = await restoreSite(cold, undefined, reader);
  expect(reader.metadata.lock).toBe(root.catalog);
  expect(canonicalJson([request, plan])).toBe(canonicalJson([live.request, live.plan]));
  const feeder = plan.feeders?.[0],
    { avenue, districts } = plan;
  if (!feeder || !avenue || !districts) throw Error("No joint signed assignment");
  return { seed, sketch, command, cold, reader, request, plan, feeder, avenue, districts };
}

it.each([false, true])(
  "binds actual commissioned signed circulation and cold-reconstructs it (south=%s)",
  async (south) => {
    const { seed, sketch, cold, reader, request, plan, feeder, avenue, districts } =
      await committed(south);
    expect(request.seed).not.toBe(seed);
    expect(request.frontages).toEqual(sketch.frontages);
    expect(plan.feeders).toHaveLength(1);
    expect(avenue.port).toBe(feeder.port);
    expect(districts.length).toBeGreaterThanOrEqual(9);
    const secondary = avenueId(avenue.zone);
    for (const port of [feeder.port, secondary])
      expect(districts.some((d) => d.port === port)).toBe(true);
    // Independent fresh assignment proves the exact local difference set.
    // The recovered World itself never invokes solveSite on replay.
    const prior = solveSite(request, { stock: reader.stock });
    if (prior.kind !== "Witness") throw Error(prior.detail);
    const added = new Set(feeder.cells.slice(1));
    const expected = {
      ...prior.plan,
      tiles: prior.plan.tiles.map((t, i) =>
        added.has(i) ? { ...t, road: true, vegetation: 0, rock: 0 } : t,
      ),
    };
    expect(plan).toEqual({ ...expected, feeders: [feeder], avenue, districts });
    const { frontages, ...local } = request;
    expect(frontages).toHaveLength(1);
    const initial = planSiteFrontier(local, prior.plan, reader.stock, reader);
    const landed = planSiteFrontier(local, expected, reader.stock, reader);
    const projected = planSiteFrontier(request, plan, reader.stock, reader);
    if (initial.kind !== "Planned" || landed.kind !== "Planned" || projected.kind !== "Planned")
      throw Error("Missing independently measured boundary");
    expect(initial.ports).toEqual([]);
    expect(landed.ports.map((p) => p.id)).toEqual([feeder.port]);
    for (const [i, at] of avenue.cells.entries()) {
      const junction = i === 0 || i === avenue.cells.length - 1;
      expect(landed.sample(...at).road).toBe(junction);
      expect(projected.sample(...at)).toMatchObject({
        water: false,
        road: true,
        port: junction ? feeder.port : secondary,
      });
      if (junction) expect(projected.sample(...at)).toEqual(landed.sample(...at));
    }
    for (const plot of districts) expect(projected.sample(...plot.front).port).toBe(plot.port);
    expect(populateDistricts(request, prior, reader, { signal, retained: true }).kind).toBe(
      "Unresolved",
    );
    const old = await installSiteProviders(separate);
    expect(checkDistricts(request, plan, old)).toBe(false);
    await expect(restoreSite(cold, undefined, old)).rejects.toThrow();
    // A provider-only success is not permission to advertise this on
    // an older transport or to charge a ready collision lease.
    expect(() => siteReply({ kind: "Witness", plan, work: 1 }, request)).toThrow(
      "Unclassified site solve reply",
    );
  },
);

it.each([
  { seed: 20, south: false },
  { seed: 19, south: true },
] as const)(
  "worker search reopens locally valid footprints when a signed frontage lacks an outlet: $seed",
  async ({ seed, south }) => {
    const kit = await installSiteProviders([regionalSitePack]);
    const { root, journal } = blank(kit, seed);
    const size = 15;
    const sketch: SiteSketch = {
      size,
      cellSize: south ? 4 : 4.5,
      style: { period: 0.24, richness: 0.7, hue: 57 },
      relief: 0,
      vegetation: 0,
      rivers: 0,
      lakes: 0,
      samples: [],
      items: south
        ? [
            { id: "trade", form: "stall", pin: [5, 13] },
            { id: "lookout", form: "house", pin: [10, 12] },
          ]
        : [
            { id: "northward", form: "house", pin: [2, 4] },
            { id: "southward", form: "house", pin: [2, 10] },
          ],
      links: [
        {
          from: south ? "lookout" : "northward",
          to: south ? "trade" : "southward",
          kind: "connect",
          distance: 1,
        },
      ],
      frontages: [
        {
          id: "market-plot",
          type: "site:Shelter",
          min: south ? [-1, 17] : [-17, -1],
          end: south ? [16, 36] : [-2, 16],
          count: south ? [2, 2] : [1, 1],
        },
      ],
    };
    // Use the detached worker protocol with a separately linked provider kit.
    const workerKit = await installSiteProviders([regionalSitePack]);
    const run = async (target: WorldJournal, input: SiteSketch) => {
      const host = await siteGeneration(
        target,
        async (request, stop, observation) => {
          const job = {
            op: "plan",
            catalog: target.head().catalog,
            request,
            ...(observation && { observation }),
          };
          return siteReply(await signedJob(workerKit, job, stop), request, workerKit, job.catalog);
        },
        { installation: kit },
      );
      return host.handle(canonicalJson(siteDraft(root, input)), signal);
    };

    expect(await run(journal, sketch)).toMatchObject({ kind: "Committed" });
    expect(journal.batches(undefined, 2)).toHaveLength(1);
    const cold = WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint()));
    const { request, plan } = await restoreSite(cold, undefined, workerKit);
    const first = solveSite(request, { stock: kit.stock });
    if (first.kind !== "Witness") throw Error(first.detail);
    expect(populateDistricts(request, first, kit, { signal, retained: false })).toMatchObject({
      kind: "Unresolved",
      detail: "Signed district: NoFrontage",
    });
    expect(plan.placed.map(({ id, turn }) => [id, turn])).not.toEqual(
      first.plan.placed.map(({ id, turn }) => [id, turn]),
    );
    for (const item of sketch.items)
      expect(plan.placed.find((p) => p.id === item.id)?.at).toEqual(item.pin);
    expect(plan.districts).toHaveLength(south ? 2 : 1);
    expect(checkDistricts(request, plan, workerKit)).toBe(true);
    const field = planSiteFrontier(request, plan, workerKit.stock, workerKit);
    if (field.kind !== "Planned") throw Error(field.detail);
    for (const plot of plan.districts ?? []) {
      const outlet = field.ports.find((p) => p.id === plot.port);
      expect(outlet?.out).toEqual(south ? [0, 1] : [-1, 0]);
      expect(field.sample(...plot.front)).toMatchObject({
        road: true,
        water: false,
        port: plot.port,
      });
    }

    const protectedRim: SiteSketch["samples"] = Array.from(
      { length: size * size },
      (_, address) => {
        const x = address % size,
          z = Math.floor(address / size);
        return x === 0 || z === 0 || x === size - 1 || z === size - 1
          ? [{ at: [x, z] as const, layer: "road" as const, value: 0 }]
          : [];
      },
    ).flat();
    const { journal: refused } = blank(kit, seed);
    const outcome = await run(refused, { ...sketch, samples: protectedRim });
    // With every outward station forbidden, no alternate orientation can
    // produce even the road prerequisite. This is a known refusal, not a cut-off search.
    expect(outcome).toMatchObject({ kind: "Unresolved", reason: "RejectedAssignment" });
    expect(refused.batches(undefined, 2)).toEqual([]);
    expect(refused.commandReceipts(undefined, 2)).toEqual([]);
  },
);

it("separates direct frontage, an ordinary dry feeder and an already served avenue", async () => {
  const { seed, sketch, zone } = connectorGoal();
  const kit = await installSiteProviders(linked);
  const onRim = { at: [0, 7] as const, layer: "road" as const, value: 1 };
  for (const { low, rim } of [
    { low: true, rim: true },
    { low: true, rim: false },
    { low: false, rim: true },
  ]) {
    const { root, journal } = blank(kit, seed);
    const input: SiteSketch = {
      ...sketch,
      ...(rim && { samples: [onRim, ...sketch.samples] }),
      frontages: [low ? { ...zone, count: [1, 2] } : zone],
    };
    const host = await siteGeneration(journal, undefined, { installation: kit });
    const outcome = await host.handle(canonicalJson(siteDraft(root, input)), signal);
    expect(outcome.kind, canonicalJson(outcome).slice(0, 420)).toBe("Committed");
    const { plan } = await restoreSite(journal, undefined, kit);
    expect(!!plan.avenue).toBe(!low);
    expect(!!plan.feeders).toBe(!rim);
  }
});

it("rejects edits to either arm and refuses a forged joint layout before any publication", async () => {
  const { seed, sketch, reader, request, plan, feeder, avenue } = await committed(false);
  const edits: SitePlan[] = [
    { ...plan, feeders: [] },
    { ...plan, feeders: [feeder, feeder] },
    { ...plan, feeders: [{ ...feeder, cells: [...feeder.cells].reverse() }] },
    { ...plan, avenue: { ...avenue, cells: avenue.cells.slice(1) } },
    { ...plan, avenue: { ...avenue, port: "foreign" } },
  ];
  for (const altered of edits) {
    expect(checkDistricts(request, altered, reader)).toBe(false);
    expect(planSiteFrontier(request, altered, reader.stock, reader).kind).toBe("Unresolved");
  }
  const counterfeit = { ...feeder, cover: [[0, 0]] };
  const edited = { ...plan, feeders: [counterfeit] };
  const before = canonicalJson(edited);
  let called = 0;
  const { root, journal } = blank(reader, seed);
  const untouched = journal.captureRootCheckpoint();
  const priorView = journal.read();
  const command = canonicalJson(siteDraft(root, sketch));
  const host = await siteGeneration(
    journal,
    () => {
      called++;
      return Promise.resolve({ kind: "Witness", plan: structuredClone(edited), work: 1 });
    },
    { installation: reader },
  );
  const result = await host.handle(command, signal);
  expect(called).toBeGreaterThan(0);
  expect(result.kind).toBe("Unresolved");
  expect(journal.head().revision).toBe(0);
  expect(journal.head()).toEqual(untouched.head);
  expect(journal.read()).toBe(priorView);
  expect(journal.batchAtRevision(1)).toBeUndefined();
  expect(journal.batches(undefined, 1)).toEqual(untouched.batches);
  expect(journal.commandReceipts(0, 1)).toEqual(untouched.receipts);
  expect(canonicalJson(edited)).toBe(before);
  // The identity is retryable, not discarded or silently finalized.
  // A checkpoint here would erase that fact. Deliver the identical
  // command on this same writer with a real planner instead.
  expect(() => journal.captureRootCheckpoint()).toThrow("unresolved command claims");
  const retry = await siteGeneration(journal, undefined, { installation: reader });
  expect((await retry.handle(command, signal)).kind).toBe("Committed");
  const only = journal.captureRootCheckpoint();
  expect(only.batches).toHaveLength(1);
  expect(only.receipts).toHaveLength(1);
  const cold = WorldJournal.recover(root, structuredClone(only));
  expect((await restoreSite(cold, undefined, reader)).plan).toEqual(plan);
});
