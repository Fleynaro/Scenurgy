import { assert, expect, it } from "vitest";
import { parseDurableId, parseWorldSeed, type ConstraintDraft } from "@scenurgy/contracts";
import { centeredSiteClaimChart } from "@scenurgy/settlement-pack/frontier";
import { discoverySide } from "@scenurgy/settlement-pack/regional-discovery";
import {
  restoreSite,
  selectSiteRegionalContinuation,
  siteDraft,
  siteFrame,
  siteGeneration,
} from "@scenurgy/settlement-pack/specialists";
import { record } from "../../../apps/client/compute/site/wire";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldFault, WorldJournal } from "@scenurgy/world";
import { siteForLock } from "../../../apps/client/composition/site-installation";
import { reviewRegionalFrontage } from "../../../apps/client/composition/site/regional-frontage";
import { reviewRegionalLot } from "../../../apps/client/composition/site/regional-lot";
import {
  reviewSelectedSettlementHold,
  reviewSettlementHold,
  reviewScopedWindowHold,
  readRegionalSettlementSource,
} from "../../../apps/client/composition/settlement-hold";
import { readRegionalReservation } from "../../../apps/client/composition/regional-reservations";
import { readScopedRegionalLedger } from "../../../apps/client/composition/site/regional-release-ledger";
import {
  reviewRegionalRaisedPair,
  restoreRegionalRaisedPair,
} from "../../../apps/client/composition/site/regional-pair";
import {
  planPortableRegionalWindows,
  regionalWindowLimits,
  type RegionalWindow,
} from "../../../apps/client/composition/site/regional-window";
import { measureRegionalWindowCandidate } from "../../../apps/client/composition/site/regional-window-candidate";
import { createScopedWindowReleaseHost } from "../../../apps/client/composition/site/regional-window-write";
import { exactNativeWindowPolicy } from "../../../apps/client/composition/site/regional-window-hold";
import {
  scopedWindowWriteCatalog,
  scopedWindowReleaseEdition,
  windowWriteHead,
  readScopedWindowHoldWitness,
  type ScopedWindowReleaseIntent,
} from "../../../apps/client/composition/site/regional-window-write-contract";
import { companionWorkerTransport } from "./companion-worker-transport";
import { transport } from "../assets/site-transport";

const id = (suffix: string) => parseDurableId("scoped-window-write:" + suffix, "");

it.each(["build", "cancel"] as const)(
  "authorizes only one exact scoped sparse pair through one real retained hold: %s",
  async (operation) => {
    const kit = await siteForLock(scopedWindowWriteCatalog),
      signal = new AbortController().signal;
    const root = {
      world: id("world"),
      timeline: id("director"),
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
    // Writer-epoch changes and retained source facts are independently fenced;
    // the lawfully current author does not rely on the initial epoch.
    world.acquireWriter();
    const original = world.captureRootCheckpoint();
    expect(await readScopedRegionalLedger(world, kit, signal)).toMatchObject({
      kind: "Counted",
      maxEdges: 1,
      remaining: 1,
      entries: [],
    });
    const telemetry = new Telemetry("test.scoped-window-write", false),
      span = telemetry.start("single-live-author");
    // The build path feeds a real worker result to native planning and F11,
    // not the caller's in-process evaluator or a fake response object.
    const real = operation === "build" ? companionWorkerTransport(1, () => {}) : undefined;
    const local = operation === "cancel" ? transport(telemetry, kit) : undefined;
    const pool = real?.pool ?? local?.pool;
    assert(pool);
    const services = {
      pool: { prepareAfterAdmission: pool },
      telemetry,
      trace: telemetry.inject(span),
    };
    try {
      const report = await planPortableRegionalWindows(
        world,
        kit,
        [zone],
        regionalWindowLimits,
        services,
        signal,
      );
      assert(report.kind === "PlanningOnly", JSON.stringify(report));
      if (real) expect(real.dispatched.map(({ op }) => op)).toEqual(["frontier.regional-window"]);
      const choices = [];
      let found;
      for (const row of report.plan) {
        if (row.kind !== "Opportunity" || row.clause !== narrow.id) continue;
        const native = await measureRegionalWindowCandidate(
          world,
          kit,
          report,
          row.id,
          services,
          signal,
        );
        if (native.kind === "NativeWindowCandidate") {
          found = { row, native };
          break;
        }
        choices.push({
          row: row.edge,
          reason: native.reason,
          ...("attempted" in native && { attempted: native.attempted }),
        });
      }
      assert(found, JSON.stringify(choices));
      const { row, native } = found;
      const station = native.native.window?.station;
      assert(station !== undefined);
      const intent: ScopedWindowReleaseIntent = {
        edition: scopedWindowReleaseEdition,
        source: windowWriteHead(world.head()),
        edge: row.id,
        provider: native.native.venue.provider,
        transverseStation: station,
        command: id("approved-plot"),
      };
      const controller = new AbortController();
      let owns = operation === "cancel";
      const host = createScopedWindowReleaseHost(world, kit, services, () => {
        if (operation === "cancel" && world.read().occupancy(siteFrame, 100).reservations.length)
          controller.abort();
        return owns;
      });
      if (operation === "build") {
        await expect(host.review(report, intent, signal)).resolves.toEqual({
          kind: "Unresolved",
          reason: "Stale",
        });
        owns = true;
        await expect(
          host.review(
            report,
            { ...intent, source: { ...intent.source, writerEpoch: intent.source.writerEpoch - 1 } },
            signal,
          ),
        ).resolves.toEqual({ kind: "Unresolved", reason: "Stale" });
        await expect(host.review({ ...report }, intent, signal)).resolves.toEqual({
          kind: "Unresolved",
          reason: "Stale",
        });
        await expect(
          host.review(report, { ...intent, provider: "built:build.NotThisProvider" }, signal),
        ).resolves.toMatchObject({ kind: "Refused", reason: "HardProviderPin" });
        await expect(
          reviewSelectedSettlementHold(world, native.native, id("legacy-read"), signal),
        ).resolves.toEqual({ kind: "Unresolved", reason: "Stale" });
        const { continuationPolicies: originalPolicy, plan: field } = await restoreSite(
          world,
          undefined,
          kit,
        );
        assert(originalPolicy);
        const endpoints = [row.edge.lower, row.edge.upper] as const;
        const exact = selectSiteRegionalContinuation(originalPolicy, endpoints);
        assert(exact.kind === "Selected");
        const old = exactNativeWindowPolicy(exact, field.style);
        await expect(
          reviewSettlementHold(
            world,
            kit,
            old.discovery,
            endpoints,
            old.demand,
            id("legacy-scope"),
            signal,
          ),
        ).resolves.toEqual({ kind: "Unresolved", reason: "Unsupported" });
        expect(world.captureRootCheckpoint()).toEqual(original);
      }
      const approved = await host.review(report, intent, signal);
      assert(approved.kind === "ScopedWindowReleaseApproval", JSON.stringify(approved));
      expect(approved.transverseStation).toBe(station);
      await expect(
        reviewScopedWindowHold(world, kit, { ...approved }, id("retyped"), signal),
      ).resolves.toEqual({ kind: "Unresolved", reason: "Stale" });
      await expect(
        reviewScopedWindowHold(
          world,
          kit,
          approved,
          parseDurableId(intent.command + ":reserve", ""),
          signal,
        ),
      ).resolves.toEqual({ kind: "Unresolved", reason: "Stale" });
      await expect(host.publish({ ...approved }, signal)).resolves.toEqual({
        kind: "Unresolved",
        reason: "Stale",
      });
      expect(world.captureRootCheckpoint()).toEqual(original);
      const outcome = await host.publish(approved, controller.signal);
      if (operation === "build") {
        assert(outcome.kind === "Built", JSON.stringify(outcome));
        expect(outcome.revision).toBe(original.head.revision + 2);
        expect(world.read().reservationUse(outcome.road)?.obligation).toBe(outcome.hold);
        expect(world.read().reservationUse(outcome.dwelling)?.obligation).toBe(outcome.hold);
        expect(world.birthBatch(outcome.road)).toBe(world.birthBatch(outcome.dwelling));
        expect(world.read().asset(outcome.dwelling)?.recipe.provider).toBe(intent.provider);
        await expect(
          reviewRegionalLot(
            world,
            kit,
            outcome.road,
            id("unapproved-second-lot"),
            services,
            signal,
          ),
        ).resolves.toEqual({ kind: "Unresolved", reason: "Unsupported" });
        const end = world.captureRootCheckpoint();
        expect(end.batches.slice(0, original.batches.length)).toEqual(original.batches);
        const cold = WorldJournal.recover(root, structuredClone(end));
        const recovered = await restoreRegionalRaisedPair(
          cold,
          kit,
          outcome.dwelling,
          services,
          signal,
        );
        assert(recovered);
        expect(recovered.asset.owner).toBe(outcome.road);
        expect(recovered.dwelling.asset.owner).toBe(outcome.dwelling);
        const exactDebit = await readScopedRegionalLedger(cold, kit, signal);
        expect(exactDebit).toMatchObject({
          kind: "Counted",
          maxEdges: 1,
          remaining: 0,
          entries: [
            {
              kind: "Built",
              edge: row.id,
              endpoints: [row.edge.lower, row.edge.upper],
              hold: outcome.hold,
              road: outcome.road,
              dwelling: outcome.dwelling,
            },
          ],
        });
        const fork = cold.fork(id("read-only"));
        expect(await readScopedRegionalLedger(fork, kit, signal)).toEqual(exactDebit);
        const unsigned = WorldJournal.replay(root, end.batches, end.head.writerEpoch);
        expect(await readScopedRegionalLedger(unsigned, kit, signal)).toEqual({
          kind: "Unresolved",
          reason: "IncompleteContext",
        });
        // A later sparse plan can still observe another uncommitted edge.
        // Its existing native census cannot classify old owned geometry;
        // a new allowance by itself cannot authorize or prepare this write.
        const next = await planPortableRegionalWindows(
          world,
          kit,
          [zone],
          regionalWindowLimits,
          services,
          signal,
        );
        assert(next.kind === "PlanningOnly");
        const other = next.plan.find(({ id, kind }) => id !== row.id && kind === "Opportunity");
        assert(other && real);
        const beforeNative = real.dispatched.length;
        expect(
          await measureRegionalWindowCandidate(world, kit, next, other.id, services, signal),
        ).toMatchObject({
          kind: "Unresolved",
          reason: "IncompleteContext",
        });
        expect(real.dispatched).toHaveLength(beforeNative);
        const later = WorldJournal.recover(root, structuredClone(end));
        const retired = readScopedRegionalLedger(later, kit, signal);
        later.acquireWriter();
        await expect(retired).resolves.toEqual({ kind: "Unresolved", reason: "Stale" });
        expect(await readRegionalSettlementSource(world, kit, world.snapshot(), signal)).toEqual({
          kind: "Unresolved",
          reason: "IncompleteContext",
        });
        expect(cold.captureRootCheckpoint()).toEqual(end);
        expect(world.captureRootCheckpoint()).toEqual(end);
        expect(real.dispatched.some(({ op }) => op === "frontier")).toBe(true);
        expect(real.report().workers).toBe(1);
        const broken = structuredClone(end);
        const heldBatch = broken.batches[original.head.revision];
        const retainedWitness = heldBatch?.events.find(
          (event) => event.kind === "Constraint.Append",
        );
        assert(retainedWitness?.kind === "Constraint.Append");
        const evidence = retainedWitness.constraint.data.evidence;
        assert(record(evidence) && record(evidence.scopedWindowRelease));
        evidence.scopedWindowRelease.transverseStation = station + 1;
        let invalid: WorldJournal | undefined;
        try {
          invalid = WorldJournal.recover(root, broken);
        } catch (error) {
          if (!(error instanceof WorldFault)) throw error;
        }
        if (invalid)
          await expect(
            restoreRegionalRaisedPair(invalid, kit, outcome.dwelling, services, signal),
          ).resolves.toBeUndefined();
        await expect(host.publish(approved, signal)).resolves.toEqual({
          kind: "Unresolved",
          reason: "Stale",
        });
      } else {
        assert(outcome.kind === "Reserved", JSON.stringify(outcome));
        expect(outcome).toMatchObject({
          revision: original.head.revision + 1,
          reason: "Cancelled",
        });
        expect(controller.signal.aborted).toBe(true);
        await expect(
          reviewRegionalFrontage(
            world,
            kit,
            outcome.hold,
            2500,
            id("unapproved-road-alone"),
            services,
            signal,
          ),
        ).resolves.toEqual({ kind: "Unresolved", reason: "Unsupported" });
        expect(world.read().occupancy(siteFrame, 100).assets).toHaveLength(1);
        const recovered = WorldJournal.recover(root, world.captureRootCheckpoint());
        const retained = await readRegionalReservation(recovered, outcome.hold, kit.metadata);
        assert(retained);
        const debit = await readScopedRegionalLedger(recovered, kit, signal);
        expect(debit).toMatchObject({
          kind: "Counted",
          maxEdges: 1,
          remaining: 0,
          entries: [{ kind: "Held", edge: row.id, hold: outcome.hold }],
        });
        expect(
          await readScopedRegionalLedger(recovered.fork(id("held-cold")), kit, signal),
        ).toEqual(debit);
        const proof = retained.proof;
        const exact = readScopedWindowHoldWitness(proof.scopedWindowRelease);
        assert(exact);
        expect(exact).toMatchObject({
          clause: narrow.id,
          edge: row.id,
          transverseStation: station,
          provider: intent.provider,
        });
        // Even an exact saved ID and physical qualification cannot revive an
        // effect-time permit once the original author cancelled after Reserve.
        await expect(
          reviewRegionalRaisedPair(
            world,
            kit,
            outcome.hold,
            approved.qualification,
            parseDurableId(intent.command + ":pair", ""),
            services,
            signal,
          ),
        ).resolves.not.toMatchObject({ kind: "Review" });
      }
    } finally {
      pool.dispose();
      telemetry.finish(span, "ok");
      await telemetry.shutdown();
    }
  },
  90_000,
);
