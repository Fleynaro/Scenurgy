import { assert, expect, it } from "vitest";
import { parseDurableId, parseWorldSeed, type ConstraintDraft } from "@scenurgy/contracts";
import { centeredSiteClaimChart } from "@scenurgy/settlement-pack/frontier";
import { discoverySide } from "@scenurgy/settlement-pack/regional-discovery";
import {
  restoreSite,
  selectSiteRegionalContinuation,
  siteDraft,
  siteGeneration,
} from "@scenurgy/settlement-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import { siteForLock } from "../../../apps/client/composition/site-installation";
import { reviewSettlementHold } from "../../../apps/client/composition/settlement-hold";
import { readScopedRegionalLedger } from "../../../apps/client/composition/site/regional-release-ledger";
import { exactNativeWindowPolicy } from "../../../apps/client/composition/site/regional-window-hold";
import {
  planPortableRegionalWindows,
  regionalWindowLimits,
} from "../../../apps/client/composition/site/regional-window";
import { createScopedWindowReleaseHost } from "../../../apps/client/composition/site/regional-window-write";
import {
  scopedWindowReleaseEdition,
  windowWriteHead,
} from "../../../apps/client/composition/site/regional-window-write-contract";
import { scopedContinuationBudgetCatalog } from "../../../apps/client/composition/site/scoped-continuation.edition";
import { transport } from "../assets/site-transport";

const id = (name: string) => parseDurableId("budgeted-policy:" + name, "");
const signal = new AbortController().signal;

/** Independent Director roots before any native reservation or candidate. */
async function charter(extra: readonly ConstraintDraft[], retain = true) {
  const kit = await siteForLock(scopedContinuationBudgetCatalog);
  const root = {
    world: id("world"),
    timeline: id("director"),
    catalog: kit.metadata.lock,
    seed: parseWorldSeed(878219),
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
  const metres = (n: number, axis: 0 | 1) =>
    (chart.originMm[axis] + n * chart.pitchMm * discoverySide) / 1000;
  const draft = siteDraft(root, {
    size,
    cellSize: pitch,
    relief: 0.38,
    vegetation: 0,
    rivers: 0,
    lakes: 0,
    style: { hue: 48, period: 0.27, richness: 0.45 },
    items: [],
    links: [],
    samples: [],
  });
  const host = await siteGeneration(world, undefined, { installation: kit });
  const terrain = await host.handle(
    {
      ...draft,
      shapes: {
        ...draft.shapes,
        territory: {
          kind: "volume",
          min: [metres(x, 0), -64, metres(z, 1)],
          max: [metres(x + 12, 0), 256, metres(z + 4, 1)],
        },
      },
      constraints: [
        ...draft.constraints,
        {
          id: "scope",
          op: "continuation:region",
          args: [{ shape: "territory" }, "built:Dwelling", 1, 2, 1, 1, 2500],
        },
        ...(retain
          ? [{ id: "bearing", op: "continuation:retaining", args: [750, 750, 750, 750, 150] }]
          : []),
        ...extra,
      ],
    },
    signal,
  );
  return { x, z, kit, root, world, terrain };
}
const limit = (amount: number): ConstraintDraft => ({
  id: "approved-quota",
  op: "continuation:releaseBudget",
  args: [amount],
});

it("compiles one explicit durable edge budget in the actual signed reviewer, never a writer", async () => {
  const { kit, world, root, x, z, terrain } = await charter([limit(2)]);
  assert(terrain.kind === "Committed", JSON.stringify(terrain));
  const before = world.captureRootCheckpoint();
  const counted = {
    kind: "Counted",
    author: "approved-quota",
    maxEdges: 2,
    remaining: 2,
    extent: { min: [x, z], end: [x + 12, z + 4] },
    entries: [],
  };
  expect(await readScopedRegionalLedger(world, kit, signal)).toEqual(counted);
  const cold = WorldJournal.recover(root, structuredClone(before)).fork(id("continue"));
  expect(await readScopedRegionalLedger(cold, kit, signal)).toEqual(counted);
  const windows = [
    { min: [x + 1, z + 1], end: [x + 2, z + 2] } as const,
    { min: [x + 9, z + 1], end: [x + 10, z + 2] } as const,
  ];
  const telemetry = new Telemetry("test.scoped-region-budget", false);
  const span = telemetry.start("two-unbuilt-scopes");
  const lane = transport(telemetry, kit);
  const services = {
    pool: { prepareAfterAdmission: lane.pool },
    telemetry,
    trace: telemetry.inject(span),
  };
  try {
    const report = await planPortableRegionalWindows(
      world,
      kit,
      windows,
      regionalWindowLimits,
      services,
      signal,
    );
    assert(report.kind === "PlanningOnly", JSON.stringify(report));
    expect(report.usage).toMatchObject({ cells: 2, edges: 8, samples: 16 });
    expect(
      await planPortableRegionalWindows(
        world,
        kit,
        [...windows].reverse(),
        regionalWindowLimits,
        services,
        signal,
      ),
    ).toEqual(report);
    const choose = report.plan.find((row) => row.kind === "Opportunity");
    assert(choose?.kind === "Opportunity");
    const original = await restoreSite(world, undefined, kit);
    assert(original.continuationPolicies);
    const edge = [choose.edge.lower, choose.edge.upper] as const;
    const policy = selectSiteRegionalContinuation(original.continuationPolicies, edge);
    assert(policy.kind === "Selected");
    const checked = exactNativeWindowPolicy(policy, original.plan.style);
    await expect(
      reviewSettlementHold(
        world,
        kit,
        checked.discovery,
        edge,
        checked.demand,
        id("legacy"),
        signal,
      ),
    ).resolves.toEqual({
      kind: "Unresolved",
      reason: "Unsupported",
    });
    const author = createScopedWindowReleaseHost(world, kit, services, () => true);
    await expect(
      author.review(
        report,
        {
          edition: scopedWindowReleaseEdition,
          source: windowWriteHead(world.head()),
          edge: choose.id,
          provider: "built:build.Dwelling",
          command: id("old-scope"),
          transverseStation: choose.stations[0].at[choose.edge.axis === 0 ? 1 : 0],
        },
        signal,
      ),
    ).resolves.toEqual({ kind: "Unresolved", reason: "Unsupported" });
    expect(world.captureRootCheckpoint()).toEqual(before);
  } finally {
    lane.pool.dispose();
    telemetry.finish(span, "ok");
  }
});

it("does not infer a quota from the authored volume or retain an invalid budget", async () => {
  const absent = await charter([]);
  assert(absent.terrain.kind === "Committed");
  await expect(readScopedRegionalLedger(absent.world, absent.kit, signal)).resolves.toEqual({
    kind: "Unresolved",
    reason: "NeedsInput",
  });
  for (const [extra, retain] of [
    [[limit(5)], true],
    [[limit(1.5)], true],
    [[limit(2)], false],
    [[limit(2), { ...limit(3), id: "second-budget" }], true],
  ] as const) {
    const denied = await charter(extra, retain);
    expect(denied.terrain.kind).not.toBe("Committed");
    expect(denied.world.head().revision).toBe(0);
  }
});
