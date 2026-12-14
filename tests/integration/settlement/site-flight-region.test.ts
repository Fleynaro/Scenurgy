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
import { createFlightRegionalAuthor } from "../../../apps/client/composition/site/flight-region-author";
import { restoreRegionalRaisedPair } from "../../../apps/client/composition/site/regional-pair";
import { routeConnect } from "../../../apps/client/composition/transport/native-connect-contract";
import { transport } from "../assets/site-transport";
import { continueSaved } from "../spatial/signed-companion-continue";
import { readPlayerSiteCompanions } from "../../../apps/client/player/capabilities/site.player";
import { regionalFlightBookmark } from "../../../apps/client/rendering/site/frontier-range";
import {
  reviewRegionalFrontage,
  submitRegionalFrontage,
} from "../../../apps/client/composition/site/regional-frontage";
import { inspectRaisedCompanionWindow } from "./raised-companion-window";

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
function request(kit: SiteInstallation, name: string, continuation: boolean, playerId?: string) {
  const root = {
    world: playerId ? parseDurableId("player:world-" + playerId, "") : id(name),
    timeline: playerId ? parseDurableId("player:root-" + playerId, "") : id("director"),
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

it("authorizes one exact retained hold and separately publishes both verified owners from flight", async () => {
  const kit = await loadRegionalContinuationSite();
  const { root, draft } = request(kit, "warm", true);
  const journal = new WorldJournal(root);
  const entry = await siteGeneration(journal, undefined, { installation: kit });
  const opened = await entry.handle(draft, signal);
  assert(opened.kind === "Committed", JSON.stringify(opened));
  const rootSave = journal.captureRootCheckpoint();
  const telemetry = new Telemetry("test.player-flight-author", false);
  const span = telemetry.start("exact.two.stage.application");
  const lane = transport(telemetry, kit);
  const services = () => ({
    pool: { prepareAfterAdmission: lane.pool },
    telemetry,
    trace: telemetry.inject(span),
  });
  const point = () => camera(box.min);
  const author = createFlightRegionalAuthor(journal, kit, services);
  assert(author);
  try {
    const choice = await reviewSavedFlightRegion(journal, kit, point(), services, signal);
    assert(choice.kind === "Qualified", JSON.stringify(choice));
    expect(journal.captureRootCheckpoint()).toEqual(rootSave);
    expect(author.current(choice, point())).toBe(true);
    await expect(author.reserve({ ...choice }, point, signal)).resolves.toEqual({
      kind: "Unresolved",
      reason: "Stale",
    });
    const fork = WorldJournal.recover(root, structuredClone(rootSave)).fork(id("no-fork-writer"));
    expect(createFlightRegionalAuthor(fork, kit, services)).toBeUndefined();

    const held = await author.reserve(choice, point, signal);
    assert(held.kind === "Held", JSON.stringify(held));
    expect(held.revision).toBe(2);
    const preserved = journal.read().reservation(held.reservation);
    assert(preserved);
    const afterHold = journal.captureRootCheckpoint();
    const reserveEvents = afterHold.batches[1]?.events;
    assert(reserveEvents && reserveEvents.length > 1);
    expect(reserveEvents[0]?.kind).toBe("Constraint.Append");
    expect(reserveEvents.slice(1).every(({ kind }) => kind === "Reservation.Claim")).toBe(true);
    expect(journal.read().occupancy(siteAuthority(root, kit).scope.frame, 10).assets).toHaveLength(
      1,
    );
    await expect(author.build({ ...held }, point, signal)).resolves.toEqual({
      kind: "Unresolved",
      reason: "Stale",
    });
    await expect(author.reserve(choice, point, signal)).resolves.toEqual({
      kind: "Unresolved",
      reason: "Stale",
    });
    expect(journal.captureRootCheckpoint()).toEqual(afterHold);

    const published = await author.build(held, point, signal);
    assert(published.kind === "Built", JSON.stringify(published));
    expect(published.revision).toBe(3);
    expect(published.road).not.toBe(published.dwelling);
    expect(journal.read().reservation(held.reservation)).toBe(preserved);
    const complete = journal.captureRootCheckpoint();
    expect(complete.batches[2]?.events.map(({ kind }) => kind)).toEqual([
      "Reservation.Use",
      "Reservation.Use",
      "Entity.Genesis",
      "Entity.Genesis",
      "Asset.Bind",
      "Asset.Bind",
      "Constraint.Append",
    ]);
    const cold = WorldJournal.recover(root, structuredClone(complete));
    const restored = await restoreRegionalRaisedPair(cold, kit, published.road, services(), signal);
    assert(restored);
    expect(restored.asset).toEqual(journal.read().asset(published.road));
    expect(restored.dwelling.asset).toEqual(journal.read().asset(published.dwelling));
    expect(restored.native.near.target[1] - restored.native.from[1]).toBe(0.125);
    expect(restored.native.from[2] - restored.native.near.target[2]).toBe(1);
    expect(restored.native.near.contact.indices.length).toBeGreaterThan(100);
    expect(cold.captureRootCheckpoint()).toEqual(complete);
    await expect(author.build(held, point, signal)).resolves.toEqual({
      kind: "Unresolved",
      reason: "Stale",
    });
    expect(journal.captureRootCheckpoint()).toEqual(complete);
  } finally {
    lane.pool.dispose();
    telemetry.finish(span, "ok");
  }
}, 30_000);

it.each(["cancel", "move"] as const)(
  "refuses an explicit flight build after %s during independent F11 Worker verification",
  async (mode) => {
    const kit = await loadRegionalContinuationSite();
    const { root, draft } = request(kit, mode === "cancel" ? "warm" : "retire-move", true);
    const telemetry = new Telemetry("test.retired-flight-author", false);
    const span = telemetry.start("retire.measured.pair");
    let watch = false,
      enteredF11 = false,
      interrupted = false;
    const journal = new WorldJournal(root, {
      instrumentation: {
        start(phase) {
          // The pre-review builds both bodies without touching World. Only
          // the independently staged F11 candidate checks Asset.Bind here.
          if (watch && phase === "world.asset.check") enteredF11 = true;
          return telemetry.observe(phase);
        },
      },
    });
    const entry = await siteGeneration(journal, undefined, { installation: kit });
    assert((await entry.handle(draft, signal)).kind === "Committed");
    const action = new AbortController();
    const origin = camera(box.min);
    let eye = origin;
    const lane = transport(telemetry, kit, (reply) => {
      if (
        !watch ||
        !enteredF11 ||
        interrupted ||
        typeof reply !== "object" ||
        reply === null ||
        !("value" in reply)
      )
        return;
      const value = reply.value as { readonly geometry?: unknown } | undefined;
      if (!value?.geometry) return;
      interrupted = true;
      if (mode === "cancel") action.abort();
      // The adjacent signed region is inside the same charter but not the
      // exact region the user reviewed. It still must retire this approval.
      else eye = camera([box.min[0], box.min[1] + 1]);
    });
    const services = () => ({
      pool: { prepareAfterAdmission: lane.pool },
      telemetry,
      trace: telemetry.inject(span),
    });
    const author = createFlightRegionalAuthor(journal, kit, services);
    assert(author);
    try {
      const quiet = journal.captureRootCheckpoint();
      const selected = await reviewSavedFlightRegion(journal, kit, origin, services, signal);
      assert(selected.kind === "Qualified", JSON.stringify(selected));
      const outside = () => camera(box.end);
      await expect(author.reserve(selected, outside, signal)).resolves.toEqual({
        kind: "Unresolved",
        reason: "Stale",
      });
      await expect(author.reserve(selected, () => origin, signal)).resolves.toEqual({
        kind: "Unresolved",
        reason: "Stale",
      });
      expect(journal.captureRootCheckpoint()).toEqual(quiet);
      const refreshed = await reviewSavedFlightRegion(journal, kit, origin, services, signal);
      assert(refreshed.kind === "Qualified", JSON.stringify(refreshed));
      const hold = await author.reserve(refreshed, () => origin, signal);
      assert(hold.kind === "Held", JSON.stringify(hold));
      const before = journal.captureRootCheckpoint();
      const reservation = journal.read().reservation(hold.reservation);
      assert(reservation);
      watch = true;
      const build = author.build(hold, () => eye, action.signal);
      if (mode === "cancel") await expect(build).rejects.toMatchObject({ name: "AbortError" });
      else await expect(build).resolves.toEqual({ kind: "Unresolved", reason: "Stale" });
      expect({ enteredF11, interrupted }).toEqual({ enteredF11: true, interrupted: true });
      expect(journal.read().reservation(hold.reservation)).toBe(reservation);
      expect(journal.captureRootCheckpoint().batches).toEqual(before.batches);
      eye = origin;
      await expect(author.build(hold, () => eye, signal)).resolves.toEqual({
        kind: "Unresolved",
        reason: "Stale",
      });
      expect(
        journal.read().occupancy(siteAuthority(root, kit).scope.frame, 10).assets,
      ).toHaveLength(1);
      const prior = journal.captureRootCheckpoint();
      await expect(author.renew({ ...hold }, () => origin, signal)).resolves.toEqual({
        kind: "Unresolved",
        reason: "Stale",
      });
      await expect(author.renew(hold, outside, signal)).resolves.toEqual({
        kind: "Unresolved",
        reason: "Stale",
      });
      const renewed = await author.renew(hold, () => origin, signal);
      assert(renewed.kind === "Held", JSON.stringify(renewed));
      expect(renewed).not.toBe(hold);
      expect(renewed.reservation).toBe(hold.reservation);
      expect(journal.captureRootCheckpoint()).toEqual(prior);
      await expect(author.renew(hold, () => origin, signal)).resolves.toEqual({
        kind: "Unresolved",
        reason: "Stale",
      });
      if (mode === "move") {
        watch = false;
        const appliedAgain = await author.build(renewed, () => origin, signal);
        assert(appliedAgain.kind === "Built", JSON.stringify(appliedAgain));
        expect(journal.read().reservation(hold.reservation)).toBe(reservation);
      } else {
        // Writer replacement alone, without any domain edit, invalidates
        // both a new Build and a renewal of this old live view's approval.
        journal.acquireWriter();
        await expect(author.build(renewed, () => origin, signal)).resolves.toEqual({
          kind: "Unresolved",
          reason: "Stale",
        });
        await expect(author.renew(renewed, () => origin, signal)).resolves.toEqual({
          kind: "Unresolved",
          reason: "Stale",
        });
        expect(journal.captureRootCheckpoint().batches).toEqual(before.batches);
        expect(journal.read().reservation(hold.reservation)).toBe(reservation);
      }
    } finally {
      lane.pool.dispose();
      telemetry.finish(span, "ok");
    }
  },
  30_000,
);

it("reopens a legally authored raised flight pair from the ordinary saved Player", async () => {
  const kit = await siteForLock(regionalContinuationCatalog);
  const { root, draft } = request(
    kit,
    "ordinary-continue",
    true,
    "06cbb94c-094a-4c46-99b1-325f528af387",
  );
  const world = new WorldJournal(root);
  const host = await siteGeneration(world, undefined, { installation: kit });
  assert((await host.handle(draft, signal)).kind === "Committed");
  const source = await restoreSite(world, undefined, kit);
  const telemetry = new Telemetry("test.raised-continue", false),
    span = telemetry.start("ordinary.archive");
  const services = () => ({
    pool: transportLane.pool,
    telemetry,
    trace: telemetry.inject(span),
  });
  const transportLane = transport(telemetry, kit);
  try {
    const current = () => camera(box.min);
    const review = await reviewSavedFlightRegion(
      world,
      kit,
      current(),
      () => ({ ...services(), pool: { prepareAfterAdmission: services().pool } }),
      signal,
    );
    assert(review.kind === "Qualified", JSON.stringify(review));
    const author = createFlightRegionalAuthor(world, kit, () => ({
      ...services(),
      pool: { prepareAfterAdmission: services().pool },
    }));
    assert(author);
    const hold = await author.reserve(review, current, signal);
    assert(hold.kind === "Held", JSON.stringify(hold));
    const held = world.captureRootCheckpoint();
    const built = await author.build(hold, current, signal);
    assert(built.kind === "Built", JSON.stringify(built));
    const saved = world.captureRootCheckpoint();
    const house = world.read().asset(built.dwelling);
    assert(house);
    const bookmark = await regionalFlightBookmark(
      kit.metadata.lock,
      root.seed,
      source.request,
      source.plan,
      built.focus,
      house.pose.position,
    );
    assert(bookmark);
    expect(Math.hypot(bookmark.centre[0], bookmark.centre[2])).toBeGreaterThan(7_700_000);
    const resumed = await continueSaved(saved, bookmark);
    expect(resumed.viewpoint).toEqual(bookmark);
    assert(resumed.viewpoint);
    const inert = resumed.journal.snapshot();
    const projection = await readPlayerSiteCompanions(resumed.capability, resumed.journal, signal, {
      services: services(),
    });
    assert(projection);
    expect(resumed.journal.head().parent?.revision).toBe(3);
    expect(projection.members).toHaveLength(3);
    expect(new Set(projection.members.map(({ asset }) => asset.owner))).toEqual(
      new Set([built.road, built.dwelling]),
    );
    const checked = await restoreRegionalRaisedPair(
      WorldJournal.recover(root, saved),
      kit,
      built.dwelling,
      services(),
      signal,
    );
    assert(checked);
    await inspectRaisedCompanionWindow(kit, projection, resumed.viewpoint, root.seed, checked);
    expect(resumed.journal.snapshot()).toStrictEqual(inert);
    expect(world.captureRootCheckpoint()).toStrictEqual(saved);

    // Real negative journal states, not a fabricated invalid checkpoint:
    // a reserved program has no native residents, and a lawful standalone
    // road on the same edition must not be offered as half a reviewed pair.
    const beforeMaterialization = await continueSaved(held, bookmark);
    await expect(
      readPlayerSiteCompanions(
        beforeMaterialization.capability,
        beforeMaterialization.journal,
        signal,
        { services: services() },
      ),
    ).resolves.toBeUndefined();
    const single = WorldJournal.recover(root, held);
    const standAlone = await reviewRegionalFrontage(
      single,
      kit,
      hold.reservation,
      2500,
      id("saved-standalone-road"),
      services(),
      signal,
      { maxExposedMm: 750, maxBuriedMm: 750 },
    );
    assert(standAlone.kind === "Review", JSON.stringify(standAlone));
    assert((await submitRegionalFrontage(single, standAlone, signal)).kind === "Committed");
    const partial = await continueSaved(single.captureRootCheckpoint(), bookmark);
    const before = partial.journal.snapshot();
    await expect(
      readPlayerSiteCompanions(partial.capability, partial.journal, signal, {
        services: services(),
      }),
    ).resolves.toBeUndefined();
    expect((await restoreSite(partial.journal, undefined, kit)).plan).toEqual(source.plan);
    expect(partial.journal.snapshot()).toStrictEqual(before);
  } finally {
    transportLane.pool.dispose();
    telemetry.finish(span, "ok");
  }
}, 30_000);
