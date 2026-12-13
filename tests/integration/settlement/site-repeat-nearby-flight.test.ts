import { assert, expect, it } from "vitest";
import type { Vec3 } from "@scenurgy/contracts";
import { InstalledLayoutRegistry } from "@scenurgy/generation";
import { centeredSiteClaimChart } from "@scenurgy/settlement-pack/frontier";
import { siteFrame, siteLayoutCapability } from "@scenurgy/settlement-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import { exportGenerationPreset } from "@scenurgy/world-host/generation-presets";
import { siteForLock } from "../../../apps/client/composition/site-installation";
import { createScopedFlightWindowAuthor } from "../../../apps/client/composition/site/flight-window-release";
import { restoreRegionalRaisedPair } from "../../../apps/client/composition/site/regional-pair";
import { readScopedRegionalLedger } from "../../../apps/client/composition/site/regional-release-ledger";
import { scopedRepeatWriteCatalog } from "../../../apps/client/composition/site/regional-window-write-contract";
import { planSite } from "../../../apps/client/compute/site";
import { authoringTools } from "../../../apps/client/player/capabilities/registry";
import { readPlayerSiteCompanions } from "../../../apps/client/player/capabilities/site.player";
import source from "../../../apps/client/player/examples/two-near-regions.json?raw";
import { rebindPlayerPreset } from "../../../apps/client/player/preset-files";
import { regionalFlightBookmark } from "../../../apps/client/rendering/site/frontier-range";
import { transport } from "../assets/site-transport";
import { continueSaved } from "../spatial/signed-companion-continue";
import { companionWorkerTransport } from "./companion-worker-transport";
import { inspectRaisedCompanionWindow } from "./raised-companion-window";

// Ordinary reachable logical eye positions, in metres. The fixture does not
// supply either actual crossing or any lot/road pose. Each click addresses
// the interior of a 72 m coarse region in a saved 108 m survey's chart.
const withinSouth: Vec3 = [198, 24, -18];
const withinNorth: Vec3 = [198, 24, 198];
const between: Vec3 = [198, 24, 126];

async function openLocal(physicalWorker: boolean) {
  const { capability, request } = await rebindPlayerPreset(source);
  expect(authoringTools(capability)).toBeUndefined();
  const root = await capability.genesis(request);
  expect(root.catalog).toBe(scopedRepeatWriteCatalog);
  const kit = await siteForLock(root.catalog);
  const { metadata, authority } = await capability.admission(request);
  expect(JSON.parse(await exportGenerationPreset(request.command, metadata, authority))).toEqual(
    JSON.parse(source),
  );
  const signal = new AbortController().signal;
  const journal = new WorldJournal(root);
  const telemetry = new Telemetry("test.nearby-regional-flight", false),
    span = telemetry.start("regional.flight.stages");
  const actual = physicalWorker ? companionWorkerTransport(1, () => {}) : undefined;
  const local = actual ?? transport(telemetry, kit);
  const services = {
    pool: { prepareAfterAdmission: local.pool },
    telemetry,
    trace: telemetry.inject(span),
  };
  try {
    // Same application link and real bounded Worker planning op as Site
    // open. No aggregate deployment or additional writable World is needed.
    const writer = new InstalledLayoutRegistry([
      siteLayoutCapability(kit, (draft, lifetime, observation) =>
        planSite(
          services.pool,
          draft,
          telemetry,
          services.trace,
          lifetime,
          observation,
          root.catalog,
        ),
      ),
    ]);
    const original = await writer.handle(journal, request.command, signal);
    assert(original.kind === "Committed", JSON.stringify(original));
    expect(original.outcome.hash).toBe(request.hash);
    const chart = centeredSiteClaimChart({ size: 24, cellSize: 4.5 });
    assert(chart);
    const editor = createScopedFlightWindowAuthor(
      journal,
      kit,
      chart,
      () => services,
      () => true,
    );
    assert(editor?.author);
    return {
      capability,
      root,
      journal,
      kit,
      chart,
      services,
      signal,
      editor,
      author: editor.author,
      actual,
      close() {
        local.pool.dispose();
        telemetry.finish(span, "ok");
      },
    };
  } catch (error) {
    local.pool.dispose();
    telemetry.finish(span, "error");
    throw error;
  }
}

it("imports an editable exact charter, separately reserves and builds both nearby pairs, and displays them after ordinary Continue", async () => {
  const replay = await openLocal(true);
  const { journal, root, kit, services, signal, editor, author, actual } = replay;
  const start = journal.captureRootCheckpoint();
  try {
    await expect(editor.review(between, signal)).resolves.toMatchObject({ kind: "Refused" });
    expect(journal.captureRootCheckpoint()).toEqual(start);
    expect(author.renew).toBeUndefined();
    const cuts = [
      {
        clause: "south",
        eye: withinSouth,
        cross: [173250, 375, 18000],
        expected: "review-another",
      },
      { clause: "north", eye: withinNorth, cross: [182250, 375, 234000], expected: "reopen" },
    ] as const;
    const finished = [];
    for (const { clause, eye, cross, expected } of cuts) {
      const before = journal.captureRootCheckpoint();
      const offer = await editor.review(eye, signal);
      assert(offer.kind === "Qualified" && offer.window, JSON.stringify(offer));
      expect(offer.scope?.clause).toBe(clause);
      expect(offer.window.crossingMm).toEqual(cross);
      await expect(editor.approve(offer, () => eye, signal)).resolves.toMatchObject({
        kind: "Unresolved",
      });
      await expect(author.reserve({ ...offer }, () => eye, signal)).resolves.toMatchObject({
        kind: "Unresolved",
      });
      expect(journal.captureRootCheckpoint()).toEqual(before);
      const reserveLife = new AbortController();
      const hold = await author.reserve(offer, () => eye, reserveLife.signal);
      assert(hold.kind === "Held", JSON.stringify(hold));
      const held = journal.captureRootCheckpoint();
      expect(held.batches.length).toBe(before.batches.length + 1);
      expect(held.batches.at(-1)?.events.some((event) => event.kind === "Asset.Bind")).toBe(false);
      expect(journal.read().occupancy(siteFrame, 64).assets).toHaveLength(
        clause === "south" ? 1 : 3,
      );
      // Build has its own fresh approval lifetime and will reject a clone.
      reserveLife.abort();
      await expect(author.build({ ...hold }, () => eye, signal)).resolves.toMatchObject({
        kind: "Unresolved",
      });
      expect(journal.captureRootCheckpoint()).toEqual(held);
      const built = await author.build(hold, () => eye, new AbortController().signal);
      assert(built.kind === "Built", JSON.stringify(built));
      expect(built.sequence).toBe(expected);
      expect(journal.birthBatch(built.road)).toBe(journal.birthBatch(built.dwelling));
      expect(journal.read().reservationUse(built.road)?.obligation).toBe(hold.reservation);
      expect(journal.read().reservationUse(built.dwelling)?.obligation).toBe(hold.reservation);
      await expect(author.build(hold, () => eye, signal)).resolves.toMatchObject({
        kind: "Unresolved",
      });
      finished.push(built);
    }
    const saved = journal.captureRootCheckpoint();
    const [a, b] = finished;
    assert(a && b);
    expect(saved.batches).toHaveLength(start.batches.length + 4);
    await expect(editor.review(withinSouth, signal)).resolves.toMatchObject({
      kind: "Refused",
      reason: "ReleaseBudgetSpent",
    });
    const recovery = WorldJournal.recover(root, structuredClone(saved));
    const firstBirth = recovery.birthBatch(a.road);
    assert(firstBirth);
    const prefix = recovery.readPublicationBoundary(firstBirth, "after", 16);
    assert(prefix);
    const first = await restoreRegionalRaisedPair(prefix.source, kit, a.dwelling, services, signal);
    const second = await restoreRegionalRaisedPair(recovery, kit, b.dwelling, services, signal);
    assert(first && second);
    const bookmarks = [];
    const { site } = await import("../../../apps/client/player/capabilities/site.player");
    // The exact new cold adapter may not decorate the live writer or Standard.
    await expect(
      readPlayerSiteCompanions(replay.capability, journal, signal, { services }),
    ).resolves.toBeUndefined();
    const noBookmark = await continueSaved(saved);
    await expect(
      readPlayerSiteCompanions(site, noBookmark.journal, signal, { services }),
    ).resolves.toBeUndefined();
    const projection = await readPlayerSiteCompanions(
      noBookmark.capability,
      noBookmark.journal,
      signal,
      { services },
    );
    assert(projection);
    expect(projection.members).toHaveLength(6);
    expect(new Set(projection.members.map(({ asset }) => asset.owner))).toEqual(
      new Set([a.road, a.dwelling, b.road, b.dwelling]),
    );
    for (const pair of [first, second]) {
      const bookmark = await regionalFlightBookmark(
        root.catalog,
        root.seed,
        projection.site.request,
        projection.site.plan,
        pair.display.lotPage,
        pair.dwelling.asset.pose.position,
      );
      assert(bookmark);
      bookmarks.push(bookmark);
      await inspectRaisedCompanionWindow(kit, projection, bookmark, root.seed, pair);
    }
    const last = bookmarks.at(-1);
    assert(last);
    const resumed = await continueSaved(saved, last);
    expect(resumed.viewpoint).toEqual(last);
    expect(resumed.capability).toBe(replay.capability);
    expect(resumed.journal.head().parent?.revision).toBe(b.revision);
    expect(
      createScopedFlightWindowAuthor(
        resumed.journal,
        kit,
        replay.chart,
        () => services,
        () => true,
      ),
    ).toBeUndefined();
    expect(journal.captureRootCheckpoint()).toEqual(saved);
    expect(actual?.report().workers).toBe(1);
    expect(actual?.dispatched.filter(({ op }) => op === "frontier.regional-window")).toHaveLength(
      3,
    );
  } finally {
    replay.close();
  }
}, 120_000);

it("retires a panned-away North hold without writing the pair or resuming authority on Continue", async () => {
  const replay = await openLocal(false);
  const { journal, kit, services, signal, editor, author } = replay;
  const before = journal.captureRootCheckpoint();
  try {
    const offer = await editor.review(withinNorth, signal);
    assert(offer.kind === "Qualified");
    const held = await author.reserve(offer, () => withinNorth, signal);
    assert(held.kind === "Held");
    const saved = journal.captureRootCheckpoint();
    expect(saved.batches).toHaveLength(before.batches.length + 1);
    expect(author.current(held, withinSouth)).toBe(false);
    expect(author.current(held, withinNorth)).toBe(false);
    await expect(author.build(held, () => withinNorth, signal)).resolves.toMatchObject({
      kind: "Unresolved",
      reason: "Stale",
    });
    const cold = await continueSaved(saved);
    expect(cold.journal.read().occupancy(siteFrame, 64).assets).toHaveLength(1);
    await expect(readScopedRegionalLedger(cold.journal, kit, signal)).resolves.toMatchObject({
      kind: "Counted",
      remaining: 1,
      entries: [{ kind: "Held", hold: held.reservation }],
    });
    await expect(
      readPlayerSiteCompanions(cold.capability, cold.journal, signal, { services }),
    ).resolves.toBeUndefined();
    expect(journal.captureRootCheckpoint()).toEqual(saved);
  } finally {
    replay.close();
  }
}, 60_000);
