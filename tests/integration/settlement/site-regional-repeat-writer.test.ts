import { assert, expect, it } from "vitest";
import { parseDurableId, parseWorldSeed, type ConstraintDraft } from "@scenurgy/contracts";
import { centeredSiteClaimChart } from "@scenurgy/settlement-pack/frontier";
import { discoverySide } from "@scenurgy/settlement-pack/regional-discovery";
import {
  restoreSite,
  siteDraft,
  siteFrame,
  siteGeneration,
} from "@scenurgy/settlement-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import { siteForLock } from "../../../apps/client/composition/site-installation";
import { readScopedRegionalLedger } from "../../../apps/client/composition/site/regional-release-ledger";
import { inspectScopedRegionalNativeCensus } from "../../../apps/client/composition/site/regional-native-census";
import { restoreRegionalRaisedPair } from "../../../apps/client/composition/site/regional-pair";
import {
  planPortableRegionalWindows,
  regionalWindowLimits,
  type RegionalWindow,
} from "../../../apps/client/composition/site/regional-window";
import { measureRegionalWindowCandidate } from "../../../apps/client/composition/site/regional-window-candidate";
import { createScopedWindowReleaseHost } from "../../../apps/client/composition/site/regional-window-write";
import {
  readScopedWindowHoldWitness,
  scopedRepeatWriteCatalog,
  scopedWindowReleaseEdition,
  windowWriteHead,
  type ScopedWindowReleaseIntent,
} from "../../../apps/client/composition/site/regional-window-write-contract";
import { readRegionalReservation } from "../../../apps/client/composition/regional-reservations";
import { openVerifiedCompanion } from "../../../apps/client/composition/site/companion-read";
import {
  regionalHomeCompanion,
  regionalRoadCompanions,
} from "../../../apps/client/composition/site/regional-companion-mesh";
import {
  authoringTools,
  resolvePlayerCatalog,
} from "../../../apps/client/player/capabilities/registry";
import { regionalFlightBookmark } from "../../../apps/client/rendering/site/frontier-range";
import { inspectRaisedCompanionWindow } from "./raised-companion-window";
import { companionWorkerTransport } from "./companion-worker-transport";

const id = (name: string) => parseDurableId("repeat-native-district:" + name, "");

/** Two explicit disjoint author operations in one timeline, no fixed
 * r3/r5 gate, source fallback or separate reserve/asset writer. */
it("uses a signed two-edge budget to publish and independently recover two real native pairs", async () => {
  const signal = new AbortController().signal;
  const kit = await siteForLock(scopedRepeatWriteCatalog);
  const root = {
    world: id("world"),
    timeline: id("director"),
    catalog: kit.metadata.lock,
    seed: parseWorldSeed(472913),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const world = new WorldJournal(root),
    size = 24,
    pitch = 4.5;
  const chart = centeredSiteClaimChart({ size, cellSize: pitch });
  assert(chart);
  const x = 64_100,
    z = -86_000;
  const metre = (n: number, axis: 0 | 1) =>
    (chart.originMm[axis] + n * chart.pitchMm * discoverySide) / 1000;
  const box = (r: RegionalWindow) => ({
    kind: "volume" as const,
    min: [metre(r.min[0], 0), -64, metre(r.min[1], 1)] as const,
    max: [metre(r.end[0], 0), 256, metre(r.end[1], 1)] as const,
  });
  const left = { min: [x, z], end: [x + 1, z + 2] } as const;
  const right = { min: [x + 8, z], end: [x + 9, z + 2] } as const;
  const scope = { min: [x - 2, z - 2], end: [x + 12, z + 4] } as const;
  const base = siteDraft(root, {
    size,
    cellSize: pitch,
    relief: 0.53,
    vegetation: 0,
    rivers: 0,
    lakes: 0,
    style: { hue: 48, period: 0.27, richness: 0.45 },
    items: [],
    links: [],
    samples: [],
  });
  const selectors: ConstraintDraft[] = [
    {
      id: "broad",
      op: "continuation:region",
      args: [{ shape: "territory" }, "built:Dwelling", 1, 2, 1, 1, 2500],
    },
    {
      id: "left",
      op: "continuation:override",
      args: [{ shape: "left" }, "built:Dwelling", 1, 2, 1, 1, 2500],
    },
    {
      id: "right",
      op: "continuation:override",
      args: [{ shape: "right" }, "built:Dwelling", 1, 2, 1, 1, 2500],
    },
    { id: "budget", op: "continuation:releaseBudget", args: [2] },
    { id: "retaining", op: "continuation:retaining", args: [750, 750, 750, 750, 150] },
  ];
  const host = await siteGeneration(world, undefined, { installation: kit });
  const genesis = await host.handle(
    {
      ...base,
      shapes: { ...base.shapes, territory: box(scope), left: box(left), right: box(right) },
      constraints: [...base.constraints, ...selectors],
    },
    signal,
  );
  assert(genesis.kind === "Committed", JSON.stringify(genesis));
  const telemetry = new Telemetry("test.native-repeat-writer", false),
    span = telemetry.start("retained.two-explicit-releases");
  const actual = companionWorkerTransport(1, () => {});
  const services = {
    pool: { prepareAfterAdmission: actual.pool },
    telemetry,
    trace: telemetry.inject(span),
  };
  async function choose(window: RegionalWindow, clause: "left" | "right") {
    // Proposals are recomputed at the current exact head; previous
    // preparation cannot cross an intervening ordinary publication.
    const plan = await planPortableRegionalWindows(
      world,
      kit,
      [window],
      regionalWindowLimits,
      services,
      signal,
    );
    assert(plan.kind === "PlanningOnly", JSON.stringify(plan));
    const row = plan.plan.find((v) => v.kind === "Opportunity" && v.clause === clause);
    assert(row, JSON.stringify(plan.plan));
    const observed =
      clause === "right"
        ? await inspectScopedRegionalNativeCensus(world, kit, services, signal)
        : undefined;
    const census = observed?.kind === "ScopedRegionalNativeCensus" ? observed : undefined;
    if (clause === "right") assert(census, JSON.stringify(observed));
    const measure = await measureRegionalWindowCandidate(
      world,
      kit,
      plan,
      row.id,
      services,
      signal,
      undefined,
      census,
    );
    assert(
      measure.kind === "NativeWindowCandidate" && measure.native.window,
      JSON.stringify(measure),
    );
    return {
      plan,
      measure,
      intent: {
        edition: scopedWindowReleaseEdition,
        source: windowWriteHead(world.head()),
        edge: row.id,
        provider: measure.native.venue.provider,
        transverseStation: measure.native.window.station,
        command: id("approve." + clause),
      } satisfies ScopedWindowReleaseIntent,
    };
  }
  try {
    const writer = createScopedWindowReleaseHost(world, kit, services, () => true);
    const original = world.captureRootCheckpoint(),
      first = await choose(left, "left");
    const approvedFirst = await writer.review(first.plan, first.intent, signal);
    assert(approvedFirst.kind === "ScopedWindowReleaseApproval", JSON.stringify(approvedFirst));
    expect(world.captureRootCheckpoint()).toEqual(original);
    const a = await writer.publish(approvedFirst, signal);
    assert(a.kind === "Built", JSON.stringify(a));
    const initialPair = world.captureRootCheckpoint();
    expect(initialPair.batches).toHaveLength(original.batches.length + 2);
    expect(await readScopedRegionalLedger(world, kit, signal)).toMatchObject({
      kind: "Counted",
      maxEdges: 2,
      remaining: 1,
    });
    world.acquireWriter();
    const unchanged = world.captureRootCheckpoint();
    const sameEdge = await planPortableRegionalWindows(
      world,
      kit,
      [left],
      regionalWindowLimits,
      services,
      signal,
    );
    assert(sameEdge.kind === "PlanningOnly");
    await expect(
      writer.review(
        sameEdge,
        {
          ...first.intent,
          source: windowWriteHead(world.head()),
          command: id("duplicate.held.edge"),
        },
        signal,
      ),
    ).resolves.toEqual({ kind: "Unresolved", reason: "IncompleteContext" });
    expect(world.captureRootCheckpoint()).toEqual(unchanged);

    const second = await choose(right, "right");
    expect(second.measure.native.retaining?.output).not.toBe(
      first.measure.native.retaining?.output,
    );
    const beforeSecond = world.captureRootCheckpoint();
    await expect(
      writer.review(second.plan, { ...second.intent, source: first.intent.source }, signal),
    ).resolves.toEqual({ kind: "Unresolved", reason: "Stale" });
    const approvedSecond = await writer.review(second.plan, second.intent, signal);
    assert(approvedSecond.kind === "ScopedWindowReleaseApproval", JSON.stringify(approvedSecond));
    expect(world.captureRootCheckpoint()).toEqual(beforeSecond);
    const b = await writer.publish(approvedSecond, signal);
    assert(b.kind === "Built", JSON.stringify(b));
    const end = world.captureRootCheckpoint();
    expect(end.batches).toHaveLength(initialPair.batches.length + 2);
    expect(end.batches.slice(0, initialPair.batches.length)).toEqual(initialPair.batches);
    const another = await planPortableRegionalWindows(
      world,
      kit,
      [{ min: [x + 10, z], end: [x + 11, z + 1] }],
      regionalWindowLimits,
      services,
      signal,
    );
    assert(another.kind === "PlanningOnly");
    const newEdge = another.plan.find(
      (e) => e.kind === "Opportunity" && ![first.intent.edge, second.intent.edge].includes(e.id),
    );
    assert(newEdge);
    const dispatched = actual.dispatched.length;
    await expect(
      writer.review(
        another,
        {
          ...second.intent,
          source: windowWriteHead(world.head()),
          edge: newEdge.id,
          command: id("third.fresh.edge"),
        },
        signal,
      ),
    ).resolves.toEqual({ kind: "Unresolved", reason: "ReleaseBudgetSpent" });
    expect(actual.dispatched).toHaveLength(dispatched);
    expect(new Set([a.road, a.dwelling, b.road, b.dwelling]).size).toBe(4);
    for (const item of [a, b]) {
      expect(world.birthBatch(item.road)).toBe(world.birthBatch(item.dwelling));
      expect(world.read().reservationUse(item.road)?.obligation).toBe(item.hold);
      expect(world.read().reservationUse(item.dwelling)?.obligation).toBe(item.hold);
    }
    const load = WorldJournal.recover(root, structuredClone(end));
    const signed = await readScopedRegionalLedger(load, kit, signal);
    expect(signed).toMatchObject({
      kind: "Counted",
      maxEdges: 2,
      remaining: 0,
      entries: [
        { kind: "Built", hold: a.hold, road: a.road, dwelling: a.dwelling },
        { kind: "Built", hold: b.hold, road: b.road, dwelling: b.dwelling },
      ],
    });
    const hold = await readRegionalReservation(load, b.hold, kit.metadata);
    expect(readScopedWindowHoldWitness(hold?.proof.scopedWindowRelease)?.repeat).toMatchObject({
      allowance: "budget",
      maxEdges: 2,
      prior: { hold: a.hold, road: a.road, dwelling: a.dwelling },
    });
    const firstBirth = load.birthBatch(a.road);
    assert(firstBirth);
    const historic = load.readPublicationBoundary(firstBirth, "after", 16);
    assert(historic);
    const r1 = await restoreRegionalRaisedPair(historic.source, kit, a.dwelling, services, signal);
    const r2 = await restoreRegionalRaisedPair(load, kit, b.dwelling, services, signal);
    assert(r1 && r2);
    expect(r1.asset).toEqual(load.read().asset(a.road));
    expect(r2.asset).toEqual(load.read().asset(b.road));
    const poisoned = WorldJournal.recover(root, {
      ...end,
      batches: end.batches.map((batch) =>
        batch.revision !== firstBirth.revision
          ? batch
          : {
              ...batch,
              events: batch.events.map((event) => {
                if (event.kind !== "Asset.Bind" || event.binding.owner !== a.road) return event;
                const [px, py, pz] = event.binding.pose.position;
                return {
                  ...event,
                  binding: {
                    ...event.binding,
                    pose: { ...event.binding.pose, position: [px, py + 0.25, pz] as const },
                  },
                };
              }),
            },
      ),
    });
    expect(poisoned.read().asset(a.road)?.pose.position[1]).toBe(r1.asset.pose.position[1] + 0.25);
    const beforePoisonedRead = actual.dispatched.length;
    expect(
      await restoreRegionalRaisedPair(poisoned, kit, b.dwelling, services, signal),
    ).toBeUndefined();
    expect(actual.dispatched).toHaveLength(beforePoisonedRead);

    // The new exact Player recipient is import/Continue only: no Tools/menu
    // entry can implicitly give a standard world a different writer.
    const { capability } = await resolvePlayerCatalog(root.catalog, {
      seed: root.seed,
      identity: { world: root.world, timeline: root.timeline },
    });
    expect(authoringTools(capability)).toBeUndefined();
    const site = await restoreSite(load, undefined, kit);
    const pairs = [r1, r2];
    const members = pairs.flatMap((pair) => {
      const { native, display } = pair;
      const lotPage = display.pages.find(({ cell }) =>
        cell.every((n, axis) => n === display.lotPage[axis]),
      );
      assert(
        native.retaining &&
          pair.levels &&
          lotPage &&
          lotPage.nativeMm.every((n, i) => n === display.lotPageMm[i]),
      );
      const road = regionalRoadCompanions(
        pair.asset,
        pair.levels,
        display.contacts,
        display.originMm,
        display.pitchMm,
        display.pages,
      );
      const home = regionalHomeCompanion(
        pair.dwelling.asset,
        native.near,
        native.far,
        native.originMm,
        native.turn,
        lotPage,
        native.retaining.plate,
      );
      assert(road && home);
      return [...road, home];
    });
    const snap = load.snapshot();
    // Test-only projection of already-verified rows through normal signed page
    // adoption. No game registration or renderer shortcut ships with this test.
    const projection = await openVerifiedCompanion(
      load,
      kit,
      () =>
        Promise.resolve({
          site,
          source: r1.witness.owner,
          members,
          holds: pairs.flatMap(({ display }) => display.claims),
          current: () => load.head() === snap.head && load.read() === snap.view,
        }),
      signal,
      { services },
    );
    assert(projection);
    for (const recovered of pairs) {
      const bookmark = await regionalFlightBookmark(
        root.catalog,
        root.seed,
        site.request,
        site.plan,
        recovered.display.lotPage,
        recovered.dwelling.asset.pose.position,
      );
      assert(bookmark);
      await inspectRaisedCompanionWindow(kit, projection, bookmark, root.seed, recovered);
    }
    expect(load.read().occupancy(siteFrame, 100).assets).toHaveLength(5);
    expect(load.captureRootCheckpoint()).toEqual(end);
    expect(world.captureRootCheckpoint()).toEqual(end);
    expect(actual.report().workers).toBe(1);
  } finally {
    actual.pool.dispose();
    telemetry.finish(span, "ok");
  }
}, 90_000);
