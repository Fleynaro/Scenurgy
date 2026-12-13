import { assert, expect, it } from "vitest";
import { parseDurableId, parseWorldSeed, type ConstraintDraft } from "@scenurgy/contracts";
import type { Cell } from "@scenurgy/settlement-pack";
import { centeredSiteClaimChart, frontierSide } from "@scenurgy/settlement-pack/frontier";
import {
  discoverySide,
  regionalSettlementCapability,
  siteDiscoveryPartition,
} from "@scenurgy/settlement-pack/regional-discovery";
import { siteDraft, siteFrame, siteGeneration } from "@scenurgy/settlement-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import {
  readCurrentRegionalSelection,
  pairedRegionalScope,
} from "../../../apps/client/composition/site/regional-selection";
import { measureRegionalWindowCandidate } from "../../../apps/client/composition/site/regional-window-candidate";
import {
  planSignedRegionalWindows,
  regionalWindowLimits,
  type RegionalWindow,
} from "../../../apps/client/composition/site/regional-window";
import { scopedContinuationPreviewCatalog } from "../../../apps/client/composition/site/scoped-continuation.edition";
import { siteForLock } from "../../../apps/client/composition/site-installation";
import {
  reviewSelectedSettlementHold,
  settlementHoldSitePack,
} from "../../../apps/client/composition/settlement-hold";
import { transport } from "../assets/site-transport";

const id = (p: string) => parseDurableId("native-window:" + p, "");
const unit = ([x, z]: Cell): RegionalWindow => ({ min: [x, z], end: [x + 1, z + 1] });

it("authenticates an independently measured native road and apron from opposite sparse edge endpoints, with no hold", async () => {
  const kit = await siteForLock(scopedContinuationPreviewCatalog),
    signal = new AbortController().signal;
  expect(kit.metadata.packPin(settlementHoldSitePack.namespace)).toBeUndefined();
  const root = {
    world: id("world"),
    timeline: id("author"),
    catalog: kit.metadata.lock,
    seed: parseWorldSeed(472913),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const size = 24,
    cellSize = 4.5,
    chart = centeredSiteClaimChart({ size, cellSize });
  assert(chart);
  const x = 64_100,
    z = -86_000;
  const charter = { min: [x - 2, z - 2], end: [x + 5, z + 5] } as const;
  const zone = { min: [x, z], end: [x + 4, z + 3] } as const;
  const metre = (n: number, axis: 0 | 1) =>
    (chart.originMm[axis] + n * chart.pitchMm * discoverySide) / 1000;
  const volume = ({ min, end }: RegionalWindow) => ({
    kind: "volume" as const,
    min: [metre(min[0], 0), -64, metre(min[1], 1)] as const,
    max: [metre(end[0], 0), 256, metre(end[1], 1)] as const,
  });
  const broad: ConstraintDraft = {
    id: "director.broad",
    op: "continuation:region",
    args: [{ shape: "charter" }, "built:Housing", 1, 3, 1, 3, 2500],
  };
  const narrow: ConstraintDraft = {
    id: "director.neighborhood",
    op: "continuation:override",
    args: [{ shape: "zone" }, "built:Dwelling", 1, 2, 1, 1, 2500],
  };
  const grade: ConstraintDraft = {
    id: "director.footing",
    op: "continuation:retaining",
    args: [750, 750, 750, 750, 150],
  };
  const world = new WorldJournal(root);
  const draft = siteDraft(root, {
    size,
    cellSize,
    relief: 0.53,
    vegetation: 0,
    style: { hue: 48, period: 0.27, richness: 0.45 },
    rivers: 0,
    lakes: 0,
    items: [],
    links: [],
    samples: [],
  });
  const generation = await siteGeneration(world, undefined, { installation: kit });
  const genesis = await generation.handle(
    {
      ...draft,
      shapes: { ...draft.shapes, charter: volume(charter), zone: volume(zone) },
      constraints: [...draft.constraints, broad, narrow, grade],
    },
    signal,
  );
  assert(genesis.kind === "Committed", JSON.stringify(genesis));
  const original = world.captureRootCheckpoint();
  const report = await planSignedRegionalWindows(world, kit, [zone], regionalWindowLimits, signal);
  assert(report.kind === "PlanningOnly", JSON.stringify(report));
  const telemetry = new Telemetry("test.regional-window-native", false),
    span = telemetry.start("native-window");
  const lane = transport(telemetry, kit),
    replay = transport(telemetry, kit);
  const services = (t: typeof lane) => ({
    pool: { prepareAfterAdmission: t.pool },
    telemetry,
    trace: telemetry.inject(span),
  });
  const legacyPolicy = {
    ...report.source,
    partition: siteDiscoveryPartition,
    capability: regionalSettlementCapability,
    mode: "discover",
    regions: zone,
    blocked: [],
    maxSamples: 1024,
    maxPages: 4,
    maxBytes: 3 * 1024 * 1024,
  } as const;
  try {
    // Do not fall back to any usual address's fixed 2×2 pairing. Select an
    // actual held-out candidate from within this small authored scope only.
    const considered = [];
    let measured;
    for (const row of report.plan) {
      if (row.kind !== "Opportunity" || row.clause !== narrow.id) continue;
      const old = await pairedRegionalScope(legacyPolicy, legacyPolicy, row.edge.lower, signal);
      if (old.kind === "Scoped" && old.edge.axis === row.edge.axis && old.edge.cut === row.edge.cut)
        continue;
      const candidate = await measureRegionalWindowCandidate(
        world,
        kit,
        report,
        row.id,
        services(lane),
        signal,
      );
      if (candidate.kind === "NativeWindowCandidate") {
        measured = { row, candidate };
        break;
      }
      considered.push({
        edge: row.edge,
        reason: candidate.reason,
        ...("attempted" in candidate && { attempted: candidate.attempted }),
      });
    }
    assert(measured, JSON.stringify(considered));
    const { row, candidate } = measured;
    const native = candidate.native;
    assert(native.window);
    const cut = candidate.crossing.worldMm[row.edge.axis === 0 ? 0 : 2];
    expect(cut).toBe(row.cutMm);
    expect(candidate.crossing.endsMm[0][row.edge.axis]).toBeLessThan(cut);
    expect(candidate.crossing.endsMm[1][row.edge.axis]).toBeGreaterThan(cut);
    expect(candidate.crossing).toMatchObject({ witnessWidthMm: 1000, witnessCollarMm: 125 });
    expect(candidate.crossing.examined).toBeGreaterThan(0);
    expect(native.window.apron).toEqual({ widthMm: 1000, headroomMm: 2000 });
    expect(native.venue.provider).toBe("built:build.Dwelling");
    expect(native.venue.tiers).toHaveLength(2);
    expect(native.road.map(({ level }) => level)).toEqual([0, 2]);
    expect(
      native.pages.every(({ cell }) =>
        [row.edge.lower, row.edge.upper].some((owner) =>
          cell.every(
            (n, i) => Math.floor((n * frontierSide) / discoverySide) === owner[i as 0 | 1],
          ),
        ),
      ),
    ).toBe(true);
    expect(native.budget.stationReads).toBeLessThanOrEqual(1024);
    expect(native.budget.candidatePages).toBeLessThanOrEqual(4);
    expect(native.budget.qualifiedCharge).toBeLessThanOrEqual(3 * 1024 * 1024);
    expect(candidate.observation).toEqual(row.stations);
    const { from, to } = native.venue;
    expect(Math.hypot(from[0] - to[0], from[2] - to[2])).toBe(1);
    expect(Math.abs(from[1] - to[1]) * 1000).toBeLessThanOrEqual(150);
    const cold = WorldJournal.recover(root, structuredClone(original));
    const fromLower = await planSignedRegionalWindows(
      cold,
      kit,
      [unit(row.edge.lower)],
      regionalWindowLimits,
      signal,
    );
    const fromUpper = await planSignedRegionalWindows(
      cold,
      kit,
      [unit(row.edge.upper)],
      regionalWindowLimits,
      signal,
    );
    assert(fromLower.kind === "PlanningOnly" && fromUpper.kind === "PlanningOnly");
    for (const seen of [fromUpper, fromLower]) {
      expect(seen.plan.find(({ id }) => id === row.id)).toEqual(row);
      await expect(
        measureRegionalWindowCandidate(cold, kit, seen, row.id, services(replay), signal),
      ).resolves.toEqual(candidate);
    }
    const pinned = await measureRegionalWindowCandidate(
      cold,
      kit,
      fromUpper,
      row.id,
      services(replay),
      signal,
      native.window.station,
    );
    assert(pinned.kind === "NativeWindowCandidate");
    expect(pinned.crossing).toEqual(candidate.crossing);
    expect(pinned.native.window?.station).toBe(native.window.station);
    expect(pinned.native.window?.requestedStation).toBe(native.window.station);
    expect(pinned.native.digest).not.toBe(native.digest);
    const across = row.edge.axis === 0 ? 1 : 0;
    const sampled = row.stations[0].at[across];
    expect(sampled).not.toBe(native.window.station);
    await expect(
      measureRegionalWindowCandidate(world, kit, report, row.id, services(lane), signal, sampled),
    ).resolves.toMatchObject({ kind: "Unresolved", reason: "NoCheckedAlternative" });
    await expect(
      measureRegionalWindowCandidate(
        world,
        kit,
        report,
        row.id,
        services(lane),
        signal,
        row.edge.lower[across] * discoverySide,
      ),
    ).resolves.toMatchObject({ kind: "Refused", reason: "Scope" });
    const sent = lane.sent.length;
    await expect(
      measureRegionalWindowCandidate(world, kit, { ...report }, row.id, services(lane), signal),
    ).resolves.toEqual({ kind: "Refused", reason: "Stale" });
    await expect(
      measureRegionalWindowCandidate(cold, kit, report, row.id, services(lane), signal),
    ).resolves.toEqual({ kind: "Refused", reason: "Stale" });
    await expect(
      measureRegionalWindowCandidate(world, kit, report, "unknown", services(lane), signal),
    ).resolves.toEqual({ kind: "Refused", reason: "NoOpportunity" });
    expect(lane.sent).toHaveLength(sent);
    expect(readCurrentRegionalSelection(world, native)).toBeUndefined();
    await expect(
      reviewSelectedSettlementHold(world, native, id("not-a-hold"), signal),
    ).resolves.toEqual({ kind: "Unresolved", reason: "Stale" });
    expect(world.read().occupancy(siteFrame, 100).reservations).toEqual([]);
    expect(world.captureRootCheckpoint()).toEqual(original);
    expect(cold.captureRootCheckpoint()).toEqual(original);
    expect(lane.sent.length).toBeGreaterThan(0);
    expect(replay.sent.length).toBeGreaterThan(0);
    world.acquireWriter();
    await expect(
      measureRegionalWindowCandidate(world, kit, report, row.id, services(lane), signal),
    ).resolves.toEqual({ kind: "Refused", reason: "Stale" });
    expect(lane.sent).toHaveLength(sent);
    expect(world.captureRootCheckpoint().batches).toEqual(original.batches);
    expect(world.captureRootCheckpoint().receipts).toEqual(original.receipts);
  } finally {
    lane.pool.dispose();
    replay.pool.dispose();
    telemetry.finish(span, "ok");
    await telemetry.shutdown();
  }
}, 60_000);
