import { assert, expect, it } from "vitest";
import {
  canonicalHash,
  canonicalJson,
  parseDurableId,
  parseWorldSeed,
  type ConstraintDraft,
} from "@scenurgy/contracts";
import type { Cell } from "@scenurgy/settlement-pack";
import { centeredSiteClaimChart, planSiteFrontier } from "@scenurgy/settlement-pack/frontier";
import { discoverySide } from "@scenurgy/settlement-pack/regional-discovery";
import {
  restoreSite,
  siteDraft,
  siteFrame,
  siteGeneration,
} from "@scenurgy/settlement-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import { reviewRegionalRaisedPair } from "../../../apps/client/composition/site/regional-pair";
import {
  createRegionalPublicationHost,
  regionalPublicationEdition,
} from "../../../apps/client/composition/site/regional-publication";
import {
  planSignedRegionalWindows,
  regionalWindowLimits,
  type RegionalWindow,
} from "../../../apps/client/composition/site/regional-window";
import { scopedContinuationPreviewCatalog } from "../../../apps/client/composition/site/scoped-continuation.edition";
import { siteForLock } from "../../../apps/client/composition/site-installation";
import { transport } from "../assets/site-transport";

const signal = new AbortController().signal;
const id = (role: string) => parseDurableId("coarse-window:" + role, "");
const unit = ([x, z]: Cell): RegionalWindow => ({ min: [x, z], end: [x + 1, z + 1] });

it.each([
  { seed: 604797, pitch: 4.125, origin: [61_412, -81_175] as const },
  { seed: 918241, pitch: 4.75, origin: [-73_214, 42_209] as const },
])(
  "enumerates identical authored and physical windows without scanning the gap, seed $seed",
  async ({ seed, pitch, origin: [x, z] }) => {
    const size = 24,
      charter = { min: [x, z], end: [x + 1536, z + 2] } as const;
    const local = { min: [x, z], end: [x + 2, z + 2] } as const;
    const sibling = { min: [x + 2, z], end: [x + 3, z + 2] } as const;
    const left = unit([x, z]),
      right = unit([x + 1, z]),
      far = unit([x + 1530, z]);
    const overlap = { min: [x, z], end: [x + 2, z + 1] } as const;
    const kit = await siteForLock(scopedContinuationPreviewCatalog);
    const scale = centeredSiteClaimChart({ size, cellSize: pitch });
    assert(scale);
    const axis = (n: number, i: 0 | 1) =>
      (scale.originMm[i] + n * discoverySide * scale.pitchMm) / 1000;
    const volume = (b: RegionalWindow) => ({
      kind: "volume" as const,
      min: [axis(b.min[0], 0), -64, axis(b.min[1], 1)] as const,
      max: [axis(b.end[0], 0), 256, axis(b.end[1], 1)] as const,
    });
    const root = {
      world: id("original"),
      timeline: id("author"),
      catalog: kit.metadata.lock,
      seed: parseWorldSeed(seed),
      revision: 0,
      nextSequence: 1,
      writerEpoch: 1,
    };
    const initial = siteDraft(root, {
      size,
      cellSize: pitch,
      relief: 0.44,
      vegetation: 0.06,
      style: { hue: 56, period: 0.3, richness: 0.4 },
      rivers: 0,
      lakes: 0,
      samples: [],
      items: [],
      links: [],
    });
    const broad: ConstraintDraft = {
      id: "director.charter",
      op: "continuation:region",
      args: [{ shape: "country" }, "built:Housing", 1, 3, 1, 3, 2500],
    };
    const narrow: ConstraintDraft = {
      id: "director.local",
      op: "continuation:override",
      args: [{ shape: "local" }, "built:Dwelling", 1, 2, 1, 2, 2500],
    };
    const neighbor: ConstraintDraft = {
      id: "director.sibling",
      op: "continuation:override",
      args: [{ shape: "sibling" }, "built:Dwelling", 1, 1, 1, 1, 2500],
    };
    const retaining: ConstraintDraft = {
      id: "director.grade",
      op: "continuation:retaining",
      args: [750, 750, 750, 750, 150],
    };
    async function open(clauses: readonly ConstraintDraft[]) {
      // Independent authoring history: alternative declared inputs, never a
      // rewrite of the chart, held regions or authority in the active World.
      const world = new WorldJournal(root);
      const host = await siteGeneration(world, undefined, { installation: kit });
      const result = await host.handle(
        {
          ...initial,
          shapes: {
            ...initial.shapes,
            country: volume(charter),
            local: volume(local),
            sibling: volume(sibling),
          },
          constraints: [...initial.constraints, ...clauses],
        },
        signal,
      );
      assert(result.kind === "Committed", JSON.stringify(result));
      return world;
    }
    const world = await open([broad, narrow, neighbor, retaining]);
    const before = world.captureRootCheckpoint();
    const cold = WorldJournal.recover(root, structuredClone(before));
    const read = (w: WorldJournal, windows: readonly RegionalWindow[]) =>
      planSignedRegionalWindows(w, kit, windows, regionalWindowLimits, signal);
    const [a, b, joined] = await Promise.all([
      read(world, [left]),
      read(world, [right]),
      read(world, [overlap, far, left]),
    ]);
    assert(
      a.kind === "PlanningOnly" && b.kind === "PlanningOnly" && joined.kind === "PlanningOnly",
      JSON.stringify([a, b, joined]),
    );
    const reversed = await read(cold, [left, far, overlap]);
    expect(reversed).toEqual(joined);
    expect(await read(cold, [right])).toEqual(b);
    expect(await read(cold, [left])).toEqual(a);
    for (const row of [...a.plan, ...b.plan])
      expect(joined.plan.find(({ id }) => id === row.id)).toEqual(row);
    const pinned = joined.plan.find(
      ({ edge }) => edge.axis === 0 && edge.lower[0] === x && edge.lower[1] === z,
    );
    assert(pinned && pinned.kind !== "OutsideCharter");
    expect(pinned).toMatchObject({
      clause: narrow.id,
      requirement: { demand: { type: "built:Dwelling", count: [1, 2] }, pavementWidthMm: 2500 },
      cutMm: scale.originMm[0] + (x + 1) * discoverySide * scale.pitchMm,
    });
    expect(joined.plan).toContainEqual(
      expect.objectContaining({ kind: "OutsideCharter", reason: "SplitScope" }),
    );
    expect(joined.plan).toContainEqual(
      expect.objectContaining({ kind: "OutsideCharter", reason: "Scope" }),
    );
    expect(joined.usage).toMatchObject({
      cells: 3,
      edges: 11,
      samples: 12,
      reservedSamples: 22,
      reservedBytes: 17920,
    });
    expect(joined.usage.samples).toBe(
      2 * joined.plan.filter(({ kind }) => kind !== "OutsideCharter").length,
    );
    expect(joined.usage.bytes).toBe(
      new TextEncoder().encode(canonicalJson({ source: joined.source, plan: joined.plan }))
        .byteLength,
    );
    const ground = await restoreSite(cold, undefined, kit);
    const field = planSiteFrontier(ground.request, ground.plan, kit.stock, kit);
    assert(field.kind === "Planned");
    const seen = new Set<string>();
    expect(new Set(joined.plan.map(({ edge }) => edge.axis))).toEqual(new Set([0, 1]));
    for (const { digest, ...row } of joined.plan) {
      expect(await canonicalHash(row)).toBe(digest);
      if (row.kind === "OutsideCharter") continue;
      for (const s of row.stations) {
        const station = field.sample(...s.at);
        expect(s.yMm).toBe(Math.round(station.y * 1000) || 0);
        const here = Math.floor(s.at[0] / discoverySide);
        expect(here <= x + 2 || here >= x + 1529).toBe(true);
        seen.add(here.toString());
      }
    }
    expect(seen.size).toBeGreaterThan(2);

    // A real alternate hard declaration changes only the decisions incident
    // to that scope. Its stable world/seed edge address and terrain stay fixed.
    const reordered = await read(await open([neighbor, retaining, narrow, broad]), [
      far,
      overlap,
      left,
    ]);
    assert(reordered.kind === "PlanningOnly");
    expect(reordered.plan).toEqual(joined.plan);
    const changed = await read(
      await open([
        broad,
        retaining,
        { ...narrow, args: [{ shape: "local" }, "built:Dwelling", 2, 2, 1, 2, 2500] },
        neighbor,
      ]),
      [far, overlap, left],
    );
    assert(changed.kind === "PlanningOnly");
    expect(changed.plan.map(({ id }) => id)).toEqual(joined.plan.map(({ id }) => id));
    for (const row of joined.plan) {
      const other = changed.plan.find(({ id }) => id === row.id);
      assert(other);
      if (row.kind === "OutsideCharter" || row.clause !== narrow.id) expect(other).toEqual(row);
      else {
        assert(other.kind !== "OutsideCharter");
        expect(other.stations).toEqual(row.stations);
        expect(other.digest).not.toBe(row.digest);
        expect(other.requirement.demand.count).toEqual([2, 2]);
      }
    }

    for (const budget of [{ edges: 10 }, { samples: 10 }, { bytes: 64 }, { cells: 2 }]) {
      await expect(
        planSignedRegionalWindows(
          world,
          kit,
          [overlap, far],
          { ...regionalWindowLimits, ...budget },
          signal,
        ),
      ).resolves.toEqual({ kind: "Refused", reason: "BudgetExceeded" });
    }
    await expect(read(world, [unit([x + 1536, z])])).resolves.toEqual({
      kind: "Refused",
      reason: "Scope",
    });
    const noCharter = await open([]);
    const unasked = noCharter.captureRootCheckpoint();
    await expect(read(noCharter, [left])).resolves.toEqual({
      kind: "Refused",
      reason: "NeedsInput",
    });
    expect(noCharter.captureRootCheckpoint()).toEqual(unasked);
    const stop = new AbortController();
    const active = planSignedRegionalWindows(
      world,
      kit,
      [far, overlap],
      regionalWindowLimits,
      stop.signal,
    );
    stop.abort();
    await expect(active).rejects.toMatchObject({ name: "AbortError" });

    const t = new Telemetry("test.sparse-regional-window", false),
      span = t.start("no-authority");
    const lane = transport(t, kit);
    try {
      const opportunity = joined.plan.find(({ kind }) => kind === "Opportunity");
      assert(opportunity && opportunity.kind === "Opportunity");
      const services = {
        pool: { prepareAfterAdmission: lane.pool },
        telemetry: t,
        trace: t.inject(span),
      };
      const publish = createRegionalPublicationHost(world, kit, services, () => true);
      await expect(
        publish.review(
          {
            edition: regionalPublicationEdition,
            source: before.head,
            edge: [opportunity.edge.lower, opportunity.edge.upper],
            command: id("unauthorized"),
            type: opportunity.requirement.demand.type,
            pavementWidthMm: 2500,
          },
          signal,
        ),
      ).resolves.toEqual({ kind: "Unresolved", reason: "Unsupported" });
      await expect(
        reviewRegionalRaisedPair(
          world,
          kit,
          id("no-retained-hold"),
          opportunity.digest,
          id("not-a-qualification"),
          services,
          signal,
        ),
      ).resolves.toEqual({ kind: "Unresolved", reason: "Unsupported" });
      expect(lane.sent).toHaveLength(0);
      expect(world.read().occupancy(siteFrame, 100).reservations).toEqual([]);
    } finally {
      lane.pool.dispose();
      span.end();
    }
    expect(world.captureRootCheckpoint()).toEqual(before);
    expect(cold.captureRootCheckpoint()).toEqual(before);
  },
  60_000,
);
