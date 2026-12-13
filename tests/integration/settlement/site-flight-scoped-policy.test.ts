import { assert, expect, it } from "vitest";
import {
  parseDurableId,
  parseWorldSeed,
  type ConstraintDraft,
  type Vec3,
} from "@scenurgy/contracts";
import type { Cell } from "@scenurgy/settlement-pack";
import { centeredSiteClaimChart } from "@scenurgy/settlement-pack/frontier";
import { discoverySide } from "@scenurgy/settlement-pack/regional-discovery";
import { siteDraft, siteFrame, siteGeneration } from "@scenurgy/settlement-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import {
  loadScopedContinuationSite,
  loadScopedContinuationPreviewSite,
  scopedContinuationPreviewCatalog,
} from "../../../apps/client/composition/site/scoped-continuation.edition";
import {
  readFlightRegionalChoice,
  reviewSavedFlightRegion,
  supportsSavedFlightRegionReview,
} from "../../../apps/client/composition/site/flight-region-review";
import { siteForLock } from "../../../apps/client/composition/site-installation";
import { settlementHoldSitePack } from "../../../apps/client/composition/settlement-hold";
import { transport } from "../assets/site-transport";

const geometry = { size: 24, cellSize: 4.5 };
const chart = centeredSiteClaimChart(geometry);
assert(chart);
const size = chart.pitchMm * discoverySide;
const metres = (value: number, axis: 0 | 1) => (value * size + chart.originMm[axis]) / 1000;
const eye = ([x, z]: Cell): Vec3 => [metres(x + 0.5, 0), 80, metres(z + 0.5, 1)];

/** @param min - First signed coarse cell. @param end - Exclusive opposite edge.
 * @returns An exact typed whole-region shape in the original survey, not a camera mask. */
function volume([x, z]: Cell, [u, v]: Cell) {
  return {
    kind: "volume",
    min: [metres(x, 0), -64, metres(z, 1)],
    max: [metres(u, 0), 256, metres(v, 1)],
  } as const;
}

it("reviews the exact saved v2 window through the same native flight reader, also on Continue", async () => {
  const probe = process.env.SCENURGY_REPORT_SCOPED_FLIGHT === "1";
  const [kit, authorOnly] = await Promise.all([
    loadScopedContinuationPreviewSite(),
    loadScopedContinuationSite(),
  ]);
  if (probe) console.log("Scoped flight edition " + kit.metadata.lock);
  else expect(kit.metadata.lock).toBe(scopedContinuationPreviewCatalog);
  expect(supportsSavedFlightRegionReview(kit)).toBe(true);
  expect(supportsSavedFlightRegionReview(authorOnly)).toBe(false);
  expect(kit.metadata.packPin(settlementHoldSitePack.namespace)).toBeUndefined();
  const id = (suffix: string) => parseDurableId("flight-scoped:" + suffix, "");
  const signal = new AbortController().signal;
  const root = {
    world: id("world"),
    timeline: id("original"),
    seed: parseWorldSeed(472913),
    catalog: kit.metadata.lock,
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const original = siteDraft(root, {
    ...geometry,
    relief: 0.53,
    vegetation: 0,
    style: { hue: 48, period: 0.27, richness: 0.45 },
    rivers: 0,
    lakes: 0,
    samples: [],
    items: [],
    links: [],
  });
  const scoped: readonly ConstraintDraft[] = [
    {
      id: "charter.country",
      op: "continuation:region",
      args: [{ shape: "country" }, "built:Housing", 1, 3, 1, 3, 2500],
    },
    {
      id: "charter.small",
      op: "continuation:override",
      args: [{ shape: "small" }, "built:Dwelling", 2, 2, 1, 1, 2500],
    },
    {
      id: "charter.taller",
      op: "continuation:override",
      args: [{ shape: "taller" }, "built:Dwelling", 1, 1, 2, 2, 2500],
    },
    {
      id: "charter.cut",
      op: "continuation:override",
      args: [{ shape: "cut" }, "built:Dwelling", 1, 1, 1, 1, 2500],
    },
    { id: "charter.retaining", op: "continuation:retaining", args: [750, 750, 750, 750, 150] },
  ];
  const world = new WorldJournal(root);
  const generation = await siteGeneration(world, undefined, { installation: kit });
  const applied = await generation.handle(
    {
      ...original,
      shapes: {
        ...original.shapes,
        country: volume([64_098, -86_002], [64_102, -85_998]),
        small: volume([64_100, -86_000], [64_102, -85_998]),
        taller: volume([64_098, -86_002], [64_100, -86_000]),
        cut: volume([64_098, -86_000], [64_099, -85_998]),
      },
      constraints: [...original.constraints, ...scoped],
    },
    signal,
  );
  assert(applied.kind === "Committed", JSON.stringify(applied));
  const originalSave = world.captureRootCheckpoint();
  const recovered = WorldJournal.recover(root, structuredClone(originalSave));
  const continued = recovered.fork(id("continue"));
  const before = continued.snapshot();
  const afterSaveKit = await siteForLock(originalSave.head.catalog);
  const telemetry = new Telemetry("test.flight-scoped-policy", false);
  const traceRoot = telemetry.start("scoped.owner");
  const active = transport(telemetry, kit);
  const cold = transport(telemetry, afterSaveKit);
  const read = (lane: typeof active) => () => ({
    pool: { prepareAfterAdmission: lane.pool },
    telemetry,
    trace: telemetry.inject(traceRoot),
  });
  try {
    const noWorker = () => {
      throw Error("An unapproved pair cannot borrow a Worker");
    };
    const cut: Cell = [64_098, -86_000],
      over: Cell = [64_099, -86_000],
      outside: Cell = [64_102, -86_000];
    for (const region of [cut, over])
      await expect(
        reviewSavedFlightRegion(continued, afterSaveKit, eye(region), noWorker, signal),
      ).resolves.toEqual({ kind: "Refused", reason: "SplitScope", region });
    await expect(
      reviewSavedFlightRegion(continued, afterSaveKit, eye(outside), noWorker, signal),
    ).resolves.toEqual({ kind: "Refused", reason: "Scope", region: outside });
    await expect(
      reviewSavedFlightRegion(continued, authorOnly, eye(cut), noWorker, signal),
    ).resolves.toEqual({ kind: "Refused", reason: "InvalidSource" });
    expect(active.sent).toEqual([]);
    expect(cold.sent).toEqual([]);

    const observations = [];
    for (const [pair, clause, type, demand] of [
      [
        [
          [64_100, -86_000],
          [64_101, -86_000],
        ],
        "charter.small",
        "built:Dwelling",
        2,
      ],
      [
        [
          [64_099, -86_002],
          [64_099, -86_001],
        ],
        "charter.taller",
        "built:Dwelling",
        1,
      ],
      [
        [
          [64_100, -86_002],
          [64_101, -86_002],
        ],
        "charter.country",
        "built:Housing",
        undefined,
      ],
    ] as const) {
      const done = await reviewSavedFlightRegion(world, kit, eye(pair[0]), read(active), signal);
      const restored = await reviewSavedFlightRegion(
        continued,
        afterSaveKit,
        eye(pair[1]),
        read(cold),
        signal,
      );
      observations.push({ pair, clause, type, demand, done, restored });
    }
    for (const { pair, clause, type, demand, done, restored } of observations) {
      if (clause === "charter.taller") {
        // This actual native platform and two-storey lot exceed the current
        // allowance. Neither traversal can silently substitute the lighter
        // neighboring one-storey choice or fall back to the broad charter.
        expect(done).toEqual({
          kind: "Refused",
          reason: "BudgetExceeded",
          region: pair[0],
          scope: { clause, edge: pair },
        });
        expect(restored).toEqual({ ...done, region: pair[1] });
        continue;
      }
      assert(
        done.kind === "Qualified" && restored.kind === "Qualified",
        JSON.stringify({ clause, done, restored }),
      );
      expect(done).toMatchObject({
        region: pair[0],
        type,
        provider: "built:build.Dwelling",
        measured: 1,
        scope: { clause, edge: pair },
        ...(demand !== undefined && { planned: demand }),
      });
      expect(restored).toEqual({ ...done, region: pair[1] });
      expect(readFlightRegionalChoice(world, kit, done)).toBeUndefined();
      expect(readFlightRegionalChoice(continued, afterSaveKit, restored)).toBeUndefined();
    }
    expect(active.packets.filter((bytes) => bytes > 0).length).toBeGreaterThanOrEqual(6);
    expect(cold.packets.filter((bytes) => bytes > 0).length).toBeGreaterThanOrEqual(6);
    expect(active.detached() && cold.detached()).toBe(true);
    expect(world.captureRootCheckpoint()).toEqual(originalSave);
    expect(recovered.captureRootCheckpoint()).toEqual(originalSave);
    expect(continued.head()).toBe(before.head);
    expect(continued.read()).toBe(before.view);
    expect(world.read().occupancy(siteFrame, 10).reservations).toEqual([]);
  } finally {
    active.pool.dispose();
    cold.pool.dispose();
    telemetry.finish(traceRoot, "ok");
    await telemetry.shutdown();
  }
}, 30_000);
