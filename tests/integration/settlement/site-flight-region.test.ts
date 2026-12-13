import { assert, expect, it } from "vitest";
import {
  GenerationGateway,
  parseDurableId,
  parseWorldSeed,
  type ConstraintDraft,
  type GenerationDraft,
  type Vec3,
} from "@scenurgy/contracts";
import { centeredSiteClaimChart } from "@scenurgy/settlement-pack/frontier";
import { discoverySide } from "@scenurgy/settlement-pack/regional-discovery";
import {
  regionAtSiteCamera,
  restoreSite,
  siteAuthority,
  siteDraft,
  siteGeneration,
  type SiteInstallation,
} from "@scenurgy/settlement-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import { stockSite, siteForLock } from "../../../apps/client/composition/site-installation";
import {
  loadRegionalContinuationSite,
  regionalContinuationCatalog,
} from "../../../apps/client/composition/site/regional-continuation.edition";
import { reviewSavedFlightRegion } from "../../../apps/client/composition/site/flight-region-review";
import { routeConnect } from "../../../apps/client/composition/transport/native-connect-contract";
import { transport } from "../assets/site-transport";

const id = (name: string) => parseDurableId("flight-region:" + name, "");
const signal = new AbortController().signal;
const box = { min: [64_100, -86_000], end: [64_102, -85_998] } as const;
const plan = { size: 24, cellSize: 4.5 };
const chart = centeredSiteClaimChart(plan);
assert(chart);
const worldEdge = (address: number) =>
  (address * discoverySide * chart.pitchMm + chart.originMm[0]) / 1000;
const camera = ([x, z]: readonly [number, number]): Vec3 => [
  worldEdge(x + 0.5),
  86,
  worldEdge(z + 0.5),
];
const role = "built:Housing";

/** Authored original seed/terrain requirements, tightened by a distinct
 * deferred clause; no exact lot, path, provider or region order in the draft. */
function request(kit: SiteInstallation, name: string, continuation: boolean) {
  const root = {
    world: id(name),
    timeline: id("director"),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
    seed: parseWorldSeed(472913),
    catalog: kit.metadata.lock,
  };
  const base = siteDraft(root, {
    ...plan,
    relief: 0.53,
    vegetation: 0,
    style: { hue: 48, period: 0.27, richness: 0.45 },
    rivers: 0,
    lakes: 0,
    samples: [],
    items: [],
    links: [],
  });
  const rule: ConstraintDraft = {
    id: "continue.housing",
    op: "continuation:region",
    args: [{ shape: "country" }, role, 2, 2, 1, 2, 2500],
  };
  const draft: GenerationDraft = continuation
    ? {
        ...base,
        shapes: {
          ...base.shapes,
          country: {
            kind: "volume",
            min: [worldEdge(box.min[0]), -64, worldEdge(box.min[1])],
            max: [worldEdge(box.end[0]), 256, worldEdge(box.end[1])],
          },
        },
        constraints: [
          ...base.constraints,
          rule,
          {
            id: "continue.retaining",
            op: "continuation:retaining",
            args: [750, 750, 750, 750, 150],
          },
        ],
      }
    : base;
  return { root, draft, rule };
}

it("reviews exactly one saved scoped region through the native Worker, including cold Continue", async () => {
  const kit = await loadRegionalContinuationSite();
  expect(kit.metadata.lock).toBe(regionalContinuationCatalog);
  await expect(siteForLock(regionalContinuationCatalog)).resolves.toMatchObject({
    metadata: { lock: regionalContinuationCatalog },
  });
  const { root, draft } = request(kit, "warm", true);
  const journal = new WorldJournal(root);
  const gateway = new GenerationGateway(kit.metadata, siteAuthority(root, kit));
  const accepted = await gateway.admit(draft);
  assert(accepted.kind === "Admitted", JSON.stringify(accepted));
  // The initial write is still a 108 m square while the saved proposal
  // charter is more than 7,700 km away.
  expect(accepted.ir.scope.max).toEqual([108, 256, 108]);
  const entry = await siteGeneration(journal, undefined, { installation: kit });
  const opened = await entry.handle(draft, signal);
  assert(opened.kind === "Committed", JSON.stringify(opened));
  const snapshot = journal.captureRootCheckpoint();
  const source = await restoreSite(journal, undefined, kit);
  expect(source.request.items).toEqual([]);
  expect(source.continuation).toMatchObject({
    regions: box,
    demand: { type: role, count: [2, 2], floors: [1, 2] },
    pavementWidthMm: 2500,
    retaining: { lot: { gradePermille: 150 } },
  });
  const telemetry = new Telemetry("test.player-flight-region", false);
  const span = telemetry.start("exact.regional.review");
  const channel = transport(telemetry, kit);
  const worker = () => ({
    pool: { prepareAfterAdmission: channel.pool },
    telemetry,
    trace: telemetry.inject(span),
  });
  try {
    // Capture before the first await. Moving the physical camera during
    // review must neither change the pair nor issue another scoped demand.
    const eye = [...camera(box.min)] as [number, number, number];
    const result = reviewSavedFlightRegion(journal, kit, eye, worker, signal);
    eye[0] = eye[2] = 0;
    const settled = await result;
    assert(settled.kind === "Qualified", JSON.stringify(settled));
    expect(settled).toMatchObject({
      region: box.min,
      type: role,
      provider: "built:build.Dwelling",
      planned: 2,
      measured: 1,
    });
    expect(channel.packets.filter((bytes) => bytes > 0).length).toBeLessThanOrEqual(4);
    expect(channel.packets.filter((bytes) => bytes > 0).length).toBeGreaterThan(0);
    expect(journal.captureRootCheckpoint()).toEqual(snapshot);
    const cold = WorldJournal.recover(root, structuredClone(snapshot)).fork(id("continue"));
    const before = cold.snapshot();
    const last = channel.packets.length;
    await expect(
      reviewSavedFlightRegion(cold, kit, camera(box.min), worker, signal),
    ).resolves.toEqual(settled);
    expect(channel.packets.length).toBeGreaterThan(last);
    expect(cold.read()).toBe(before.view);
    expect(cold.head()).toBe(before.head);
    assert(chart);
    expect(regionAtSiteCamera(chart, [worldEdge(box.end[0]), 0, worldEdge(box.min[1])])).toEqual([
      box.end[0],
      box.min[1],
    ]);
    expect(
      regionAtSiteCamera(chart, [worldEdge(box.min[0]) - 0.01, 0, worldEdge(box.min[1]) - 0.01]),
    ).toEqual([box.min[0] - 1, box.min[1] - 1]);
    const noWorker = () => {
      throw Error("Out-of-scope flight tried to borrow compute");
    };
    await expect(
      reviewSavedFlightRegion(cold, kit, camera(box.end), noWorker, signal),
    ).resolves.toMatchObject({
      kind: "Refused",
      reason: "Scope",
    });
    const aborted = new AbortController();
    aborted.abort();
    await expect(
      reviewSavedFlightRegion(cold, kit, camera(box.min), noWorker, aborted.signal),
    ).rejects.toMatchObject({
      name: "AbortError",
    });
    // Cancellation after a real typed reply has left the worker exercises
    // the receiver/guard, not just a signal precondition before work.
    const marching = new AbortController();
    let interrupted = false;
    const interrupt = transport(telemetry, kit, (reply) => {
      if (interrupted || typeof reply !== "object" || reply === null || !("value" in reply)) return;
      const value = reply.value as { readonly geometry?: unknown } | undefined;
      if (!value?.geometry) return;
      interrupted = true;
      marching.abort();
    });
    try {
      const readInterrupted = () => ({
        pool: { prepareAfterAdmission: interrupt.pool },
        telemetry,
        trace: telemetry.inject(span),
      });
      await expect(
        reviewSavedFlightRegion(journal, kit, camera(box.min), readInterrupted, marching.signal),
      ).rejects.toMatchObject({ name: "AbortError" });
      expect(interrupted).toBe(true);
      expect(journal.captureRootCheckpoint()).toEqual(snapshot);
    } finally {
      interrupt.pool.dispose();
    }
  } finally {
    channel.pool.dispose();
    telemetry.finish(span, "ok");
  }
}, 30_000);

it("does not fabricate a draft on old or unmarked surveys and rejects an inadmissible role or region", async () => {
  const [old, kit] = await Promise.all([stockSite(), loadRegionalContinuationSite()]);
  const noWorker = () => {
    throw Error("Unmarked authority tried to borrow compute");
  };
  for (const installation of [old, kit]) {
    const { root, draft } = request(installation, "no-mark", false);
    const world = new WorldJournal(root);
    const entry = await siteGeneration(world, undefined, { installation });
    const created = await entry.handle(draft, signal);
    assert(created.kind === "Committed", JSON.stringify(created));
    const saved = world.captureRootCheckpoint();
    expect((await restoreSite(world, undefined, installation)).continuation).toBeUndefined();
    await expect(
      reviewSavedFlightRegion(world, installation, camera(box.min), noWorker, signal),
    ).resolves.toEqual({ kind: "NeedsInput" });
    expect(world.captureRootCheckpoint()).toEqual(saved);
  }
  const { root, draft, rule } = request(kit, "bad", true);
  const wrongRole = { ...rule, args: [{ shape: "country" }, routeConnect.type, 2, 2, 1, 2, 2500] };
  const shiftedCountry = {
    kind: "volume",
    min: [worldEdge(box.min[0]) + 0.001, -64, worldEdge(box.min[1])],
    max: [worldEdge(box.end[0]), 256, worldEdge(box.end[1])],
  } as const;
  for (const invalid of [
    { ...draft, constraints: draft.constraints.map((c) => (c.id === rule.id ? wrongRole : c)) },
    { ...draft, shapes: { ...draft.shapes, country: shiftedCountry } },
    {
      ...draft,
      constraints: draft.constraints.map((c) =>
        c.id === rule.id ? { ...rule, strength: "default" as const } : c,
      ),
    },
  ]) {
    const world = new WorldJournal(root);
    const before = world.snapshot();
    const entry = await siteGeneration(world, undefined, {
      installation: kit,
    });
    await expect(entry.handle(invalid, signal)).resolves.toMatchObject({ kind: "Unresolved" });
    expect(world.head()).toBe(before.head);
    expect(world.read()).toBe(before.view);
  }
}, 30_000);
