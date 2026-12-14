import { assert, expect, it } from "vitest";
import {
  canonicalHash,
  GenerationGateway,
  parseDurableId,
  parseWorldSeed,
  type ConstraintDraft,
  type GenerationDraft,
} from "@scenurgy/contracts";
import { centeredSiteClaimChart, planSiteFrontier } from "@scenurgy/settlement-pack/frontier";
import {
  discoverySide,
  planRegionalDiscoveryScope,
  regionalSettlementCapability,
  siteDiscoveryPartition,
  trialRegionalSettlement,
  verifyRegionalSettlement,
  type DiscoveryEdgeInput,
} from "@scenurgy/settlement-pack/regional-discovery";
import {
  restoreSite,
  selectSiteRegionalContinuation,
  siteAuthority,
  siteDraft,
  siteFrame,
  siteGeneration,
  type SiteInstallation,
} from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { siteForLock } from "../../../apps/client/composition/site-installation";
import {
  loadRegionalContinuationSite,
  regionalContinuationCatalog,
} from "../../../apps/client/composition/site/regional-continuation.edition";
import {
  loadScopedContinuationSite,
  scopedContinuationCatalog,
} from "../../../apps/client/composition/site/scoped-continuation.edition";

const terrain = { size: 24, cellSize: 4.5 };
const chart = centeredSiteClaimChart(terrain);
assert(chart);
const signal = new AbortController().signal;
const regionM = (i: number) => (i * discoverySide * chart.pitchMm + chart.originMm[0]) / 1000;
const country = { min: [64_098, -86_002], end: [64_102, -85_998] } as const;
const local = { min: [64_100, -86_000], end: [64_102, -85_998] } as const;
const separate = { min: [-44_100, 12_298], end: [-44_098, 12_300] } as const;
const second = { min: [64_098, -86_002], end: [64_100, -86_000] } as const;
const overlap = { min: [64_099, -86_000], end: [64_101, -85_999] } as const;

/** @param box - Exact coarse-region window. @returns Native authored metric volume. */
function volume(box: {
  readonly min: readonly [number, number];
  readonly end: readonly [number, number];
}) {
  return {
    kind: "volume",
    min: [regionM(box.min[0]), -64, regionM(box.min[1])],
    max: [regionM(box.end[0]), 256, regionM(box.end[1])],
  } as const;
}

/** @param kit - Exact pinned installation. @returns Empty original World and named declarations,
 * never prebuilt lots or advice about where one supplier should be placed. */
function initial(kit: SiteInstallation) {
  const root = {
    world: parseDurableId("source-policy:seed", ""),
    timeline: parseDurableId("source-policy:director", ""),
    seed: parseWorldSeed(472913),
    catalog: kit.metadata.lock,
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const base = siteDraft(root, {
    ...terrain,
    relief: 0.53,
    vegetation: 0.11,
    style: { hue: 46, period: 0.27, richness: 0.45 },
    rivers: 0,
    lakes: 0,
    samples: [],
    items: [],
    links: [],
  });
  const shapes = {
    ...base.shapes,
    country: volume(country),
    local: volume(local),
    separate: volume(separate),
  };
  const broad: ConstraintDraft = {
    id: "policy.country",
    op: "continuation:region",
    args: [{ shape: "country" }, "built:Housing", 1, 3, 1, 3, 2500],
  };
  const pin: ConstraintDraft = {
    id: "policy.local",
    op: "continuation:region",
    args: [{ shape: "local" }, "built:Dwelling", 2, 2, 1, 1, 2500],
  };
  const elsewhere: ConstraintDraft = {
    id: "policy.separate",
    op: "continuation:region",
    args: [{ shape: "separate" }, "built:Dwelling", 1, 2, 2, 2, 2500],
  };
  const draft = (...clauses: ConstraintDraft[]): GenerationDraft => ({
    ...base,
    shapes,
    constraints: [...base.constraints, ...clauses],
  });
  return { root, draft, broad, pin, elsewhere };
}

/** @param kit - Selected pinned World host. @param root - Original genesis.
 * @param demand - Candidate authoring to refuse. @param reason - Existing terminal. */
async function refuses(
  kit: SiteInstallation,
  root: ReturnType<typeof initial>["root"],
  demand: GenerationDraft,
  reason: "Unsupported" | "RejectedAssignment",
) {
  const world = new WorldJournal(root),
    before = world.snapshot();
  let dispatched = 0;
  const generation = await siteGeneration(
    world,
    () => {
      dispatched++;
      return Promise.reject(Error("An unadmitted policy must not borrow a planner"));
    },
    { installation: kit },
  );
  expect(await generation.handle(demand, signal)).toEqual({ kind: "Unresolved", reason });
  expect(dispatched).toBe(0);
  // Unresolved claims remain retryable, so only a future terminal command
  // can checkpoint them. A failed policy must not advance any durable state.
  expect(world.head()).toBe(before.head);
  expect(world.read()).toBe(before.view);
  expect(world.batches(undefined, 1)).toEqual([]);
  expect(world.commandReceipts(undefined, 1)).toEqual([]);
}

it("keeps v1 singleton source and rejects both a nested and a disjoint second declaration", async () => {
  const kit = await loadRegionalContinuationSite();
  expect(kit.metadata.lock).toBe(regionalContinuationCatalog);
  const { root, draft, broad, pin, elsewhere } = initial(kit);
  for (const [clause, regions, type, count, floors, digest] of [
    [
      broad,
      country,
      "built:Housing",
      [1, 3],
      [1, 3],
      "6ea86a7d24cdcc432bc05cb63500586c264677356a4e4a1ca83f8494c5b4d62c",
    ],
    [
      pin,
      local,
      "built:Dwelling",
      [2, 2],
      [1, 1],
      "4deb71bf1e1beafe98989d9a2630124a47d1ea5e699a02bd759765e25c21cc70",
    ],
    [
      elsewhere,
      separate,
      "built:Dwelling",
      [1, 2],
      [2, 2],
      "c73179c1c7fad7212ff472dc771511c1dd23138bdbcbb5a4438efb04f2304b12",
    ],
  ] as const) {
    const world = new WorldJournal(root);
    const generation = await siteGeneration(world, undefined, { installation: kit });
    const result = await generation.handle(draft(clause), signal);
    assert(result.kind === "Committed", JSON.stringify(result));
    const saved = world.captureRootCheckpoint();
    const cold = WorldJournal.recover(root, structuredClone(saved));
    const found = await restoreSite(cold, undefined, kit);
    expect(found.continuation).toEqual({
      regions,
      demand: { type, count, floors },
      pavementWidthMm: 2500,
    });
    expect(found.continuationPolicies).toBeUndefined();
    expect(found.plan.placed).toEqual([]);
    expect(cold.captureRootCheckpoint()).toEqual(saved);
    expect(await canonicalHash({ root, saved })).toBe(digest);
  }
  const gateway = new GenerationGateway(kit.metadata, siteAuthority(root, kit));
  for (const extra of [pin, elsewhere]) {
    const authored = draft(broad, extra);
    const ready = await gateway.admit(authored);
    // Both are individually valid. The v1 projector deliberately permits
    // just one even if the two rectangles never overlap.
    assert(ready.kind === "Admitted", JSON.stringify(ready));
    await refuses(kit, root, authored, "Unsupported");
  }
}, 20_000);

it("reviews native plots for two independent child windows and the retained broader policy", async () => {
  const kit = await loadScopedContinuationSite();
  expect(kit.metadata.lock).toBe(scopedContinuationCatalog);
  const { root, draft, broad, pin } = initial(kit);
  const narrow = { ...pin, op: "continuation:override" };
  const other: ConstraintDraft = {
    id: "policy.second",
    op: "continuation:override",
    args: [{ shape: "second" }, "built:Dwelling", 1, 1, 2, 2, 2500],
  };
  const profile: ConstraintDraft = {
    id: "policy.grade",
    op: "continuation:retaining",
    args: [750, 750, 750, 750, 150],
  };
  const source = draft(broad, other, profile, narrow);
  const authored = {
    ...source,
    shapes: { ...source.shapes, second: volume(second), overlap: volume(overlap) },
  };
  const world = new WorldJournal(root);
  const gateway = new GenerationGateway(kit.metadata, siteAuthority(root, kit));
  const accepted = await gateway.admit(authored);
  assert(accepted.kind === "Admitted", JSON.stringify(accepted));
  expect(accepted.ir.scope.max).toEqual([108, 256, 108]);
  const generation = await siteGeneration(world, undefined, { installation: kit });
  const committed = await generation.handle(authored, signal);
  assert(committed.kind === "Committed", JSON.stringify(committed));
  const checkpoint = world.captureRootCheckpoint();
  const cold = WorldJournal.recover(root, structuredClone(checkpoint));
  const edition = await siteForLock(root.catalog);
  const [live, recovered] = await Promise.all([
    restoreSite(world, undefined, kit),
    restoreSite(cold, undefined, edition),
  ]);
  const policies = recovered.continuationPolicies;
  assert(policies);
  expect(policies).toEqual(live.continuationPolicies);
  expect(live.continuation).toBeUndefined();
  expect(recovered.continuation).toBeUndefined();
  expect(policies.base).toMatchObject({
    id: broad.id,
    policy: { regions: country, demand: { type: "built:Housing", count: [1, 3], floors: [1, 3] } },
  });
  expect(policies.overrides.map(({ id }) => id)).toEqual([narrow.id, other.id]);
  expect(recovered.plan.placed).toEqual([]);
  const field = planSiteFrontier(recovered.request, recovered.plan, edition.stock, edition);
  assert(field.kind === "Planned");
  const [carrier] = cold.read().occupancy(siteFrame, 2).assets;
  assert(carrier);
  const first = [
    [64_100, -86_000],
    [64_101, -86_000],
  ] as const;
  const further = [
    [64_098, -86_002],
    [64_099, -86_002],
  ] as const;
  const remainder = [
    [64_098, -85_999],
    [64_099, -85_999],
  ] as const;
  for (const [edge, expected, type, count, floors, wanted] of [
    [
      first,
      narrow.id,
      "built:Dwelling",
      [2, 2],
      [1, 1],
      "085d049c233c57613df01eeb073cf8ce4a91e19cc67390f1f8f3f2cb8bd657e2",
    ],
    [
      further,
      other.id,
      "built:Dwelling",
      [1, 1],
      [2, 2],
      "1cb19baa87e5857183e7b40b5ecc4d2c2b3f955270f3b3d31eb762a818a38b6d",
    ],
    [
      remainder,
      broad.id,
      "built:Housing",
      [1, 3],
      [1, 3],
      "765a2fe60dd9cb315257936aab1f02bb6214700af5b0a36b12fcf76c923f4129",
    ],
  ] as const) {
    const selected = selectSiteRegionalContinuation(policies, [edge[1], edge[0]]);
    assert(selected.kind === "Selected", JSON.stringify(selected));
    expect(selectSiteRegionalContinuation(policies, edge)).toEqual(selected);
    expect(selected.origin).toEqual({
      world: root.world,
      catalog: root.catalog,
      seed: root.seed,
      frame: siteFrame,
    });
    expect(selected.edge).toEqual(edge);
    expect(selected.id).toBe(expected);
    const { policy } = selected;
    expect(policy.demand).toEqual({ type, count, floors });
    expect(policy.pavementWidthMm).toBe(2500);
    expect(policy.retaining).toEqual({
      road: { maxExposedMm: 750, maxBuriedMm: 750 },
      lot: { maxExposedMm: 750, maxBuriedMm: 750, gradePermille: 150 },
    });
    const scope = planRegionalDiscoveryScope(
      {
        ...selected.origin,
        capability: regionalSettlementCapability,
        partition: siteDiscoveryPartition,
        regions: policy.regions,
        mode: "discover",
        blocked: [],
        maxSamples: 512,
        maxPages: 4,
        maxBytes: 1_800_000,
      },
      selected.origin,
      regionalSettlementCapability,
      selected.edge,
    );
    assert(scope.kind === "Scoped");
    const trial = await trialRegionalSettlement(
      scope,
      field,
      edition,
      carrier.recipe.digest,
      policy.demand,
      signal,
    );
    assert(trial.kind === "Proposed", JSON.stringify({ expected, trial }));
    expect(trial.terrain.sampled).toBe(512);
    expect(trial.digest).toBe(wanted);
    for (const alt of trial.alternatives) {
      expect(alt.plots.length).toBeGreaterThanOrEqual(count[0]);
      expect(alt.plots.length).toBeLessThanOrEqual(count[1]);
      expect(alt.measuredStockBytes).toBeGreaterThan(1000);
      for (const { item } of alt.plots) {
        const form = edition.stock.form(item.form);
        assert(form);
        expect(edition.metadata.isSubtype(form.type, type)).toBe(true);
        expect(item.floors).toBeGreaterThanOrEqual(floors[0]);
        expect(item.floors).toBeLessThanOrEqual(floors[1]);
        expect(item.style).toEqual(recovered.plan.style);
      }
    }
    await expect(
      verifyRegionalSettlement(
        scope,
        field,
        edition,
        carrier.recipe.digest,
        policy.demand,
        trial,
        signal,
      ),
    ).resolves.toBe(true);
    if (expected !== broad.id)
      await expect(
        verifyRegionalSettlement(
          scope,
          field,
          edition,
          carrier.recipe.digest,
          policies.base.policy.demand,
          trial,
          signal,
        ),
      ).resolves.toBe(false);
  }
  const cut: DiscoveryEdgeInput = [
    [64_099, -85_999],
    [64_100, -85_999],
  ];
  const outside: DiscoveryEdgeInput = [
    [64_097, -85_999],
    [64_098, -85_999],
  ];
  expect(selectSiteRegionalContinuation(policies, cut)).toEqual({
    kind: "Refused",
    reason: "SplitScope",
  });
  expect(selectSiteRegionalContinuation(policies, [cut[1], cut[0]])).toEqual({
    kind: "Refused",
    reason: "SplitScope",
  });
  expect(selectSiteRegionalContinuation(policies, outside)).toEqual({
    kind: "Refused",
    reason: "Scope",
  });
  expect(cold.captureRootCheckpoint()).toEqual(checkpoint);
  expect(world.captureRootCheckpoint()).toEqual(checkpoint);

  for (const args of [
    [{ shape: "overlap" }, "built:Dwelling", 1, 1, 2, 2, 2500],
    [{ shape: "second" }, "built:Shop", 1, 1, 2, 2, 2500],
    [{ shape: "second" }, "built:Dwelling", 1, 4, 2, 2, 2500],
    [{ shape: "separate" }, "built:Dwelling", 1, 1, 2, 2, 2500],
  ] as const) {
    await refuses(
      kit,
      root,
      {
        ...authored,
        constraints: authored.constraints.map((c) => (c.id === other.id ? { ...other, args } : c)),
      },
      "RejectedAssignment",
    );
  }
}, 25_000);
