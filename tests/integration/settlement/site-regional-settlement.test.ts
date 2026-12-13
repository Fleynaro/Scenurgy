import { assert, expect, it } from "vitest";
import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import type { Cell, SiteSample, SiteSketch } from "@scenurgy/settlement-pack";
import { checkDistricts, frontierSide, planSiteFrontier } from "@scenurgy/settlement-pack/frontier";
import {
  planRegionalDiscoveryScope,
  regionalSettlementCapability,
  siteDiscoveryPartition,
  verifyRegionalSettlement,
  trialRegionalSettlement,
  type DiscoveryEdgeInput,
  type RegionalDiscoveryPolicy,
  type RegionalSettlementDemand,
} from "@scenurgy/settlement-pack/regional-discovery";
import { restoreSite, siteDraft, siteFrame } from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { bundledSite } from "../../../apps/client/composition/site-installation";
import { proposeSettlementDiscovery } from "../../../apps/client/composition/site-discovery";

it("scouts a held-out, unpainted far settlement without inventing land, access authority or prior occupancy", async () => {
  const kit = await bundledSite();
  const signal = new AbortController().signal;
  const id = (suffix: string) => parseDurableId("settlement-prospect:" + suffix, "");
  const root = {
    world: id("north"),
    timeline: id("directed"),
    seed: parseWorldSeed(809253),
    catalog: kit.metadata.lock,
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const size = 25,
    pitch = 4.125;
  const samples: SiteSample[] = [];
  for (let i = 1; i < size - 1; i++)
    for (const [x, z] of [
      [0, i],
      [size - 1, i],
      [i, 0],
      [i, size - 1],
    ] as const)
      if (x !== 16) samples.push({ at: [x, z], layer: "water", value: 0 });
  const sketch: SiteSketch = {
    size,
    cellSize: pitch,
    relief: 0.75,
    vegetation: 0.17,
    style: { hue: 82, period: 0.31, richness: 0.52 },
    samples,
    items: [],
    links: [],
    courses: [],
    lakes: 0,
    rivers: 0,
    features: [{ id: "meltwater", kind: "river" }],
  };
  const world = new WorldJournal(root);
  const registry = await installedWorldGeneration();
  const initial = await registry.handle(world, canonicalJson(siteDraft(root, sketch)), signal);
  assert(initial.kind === "Committed", JSON.stringify(initial));
  const checkpoint = world.captureRootCheckpoint();
  const cold = WorldJournal.recover(root, structuredClone(checkpoint));
  const restored = await restoreSite(cold, undefined, kit);
  const field = planSiteFrontier(restored.request, restored.plan, kit.stock, kit);
  assert(field.kind === "Planned");
  const [carrier] = cold.read().occupancy(siteFrame, 2).assets;
  assert(carrier);
  // The director leaves positions, provider and access unspecified. The
  // broad box is deliberately far larger than a page or an authored zone.
  const policy: RegionalDiscoveryPolicy = {
    world: root.world,
    frame: siteFrame,
    seed: root.seed,
    catalog: root.catalog,
    capability: regionalSettlementCapability,
    partition: siteDiscoveryPartition,
    mode: "discover",
    regions: { min: [-180_000, -180_000], end: [180_000, 180_000] },
    blocked: [],
    maxSamples: 512,
    maxPages: 4,
    maxBytes: 1_800_000,
  };
  const demand: RegionalSettlementDemand = { type: "built:Housing", count: [2, 3], floors: [1, 2] };
  const edge: DiscoveryEdgeInput = [
    [-73_993, 62_500],
    [-73_992, 62_500],
  ];
  const scope = planRegionalDiscoveryScope(policy, policy, regionalSettlementCapability, edge);
  assert(scope.kind === "Scoped");
  let reads = 0;
  const watched = {
    ...field,
    sample(x: number, z: number) {
      const { min, end } = scope.bounds;
      expect(x >= min[0] && x < end[0] && z >= min[1] && z < end[1]).toBe(true);
      reads++;
      return field.sample(x, z);
    },
  };
  const a = await trialRegionalSettlement(
    scope,
    watched,
    kit,
    carrier.recipe.digest,
    demand,
    signal,
  );
  assert(a.kind === "Proposed", JSON.stringify(a));
  expect(reads).toBe(512);
  expect(a.terrain).toMatchObject({ stations: 512, sampled: 512, wet: 0, protected: 0, dry: 512 });
  const b = await proposeSettlementDiscovery(cold, policy, [edge[1], edge[0]], demand, signal);
  expect(b).toEqual(a);
  expect(a.alternatives).toHaveLength(2);
  for (const alternative of a.alternatives) {
    expect(Math.hypot(...alternative.entrance) * pitch).toBeGreaterThan(4_000_000);
    expect(alternative.plots.length).toBeGreaterThanOrEqual(2);
    expect(new Set(alternative.plots.map(({ item }) => item.id)).size).toBe(
      alternative.plots.length,
    );
    expect(alternative.pages.length).toBeLessThanOrEqual(policy.maxPages);
    expect(alternative.footprintStations).toBeGreaterThan(alternative.spine.length * 3);
    expect(alternative.measuredStockBytes).toBeGreaterThan(1_000);
    expect(alternative.measuredStockBytes).toBeLessThan(policy.maxBytes);
    let observedCutFill = 0;
    for (const at of alternative.spine) {
      expect(field.sample(...at)).toMatchObject({ road: false, water: false, bridge: false });
      for (const dz of [-1, 0, 1]) {
        const dry = field.sample(at[0], at[1] + dz);
        expect(dry.water || dry.road || dry.excluded).toBe(false);
        observedCutFill = Math.max(observedCutFill, Math.abs(dry.y - alternative.bearingM));
      }
    }
    expect(observedCutFill).toBeCloseTo(alternative.earthworkM, 10);
    for (const plot of alternative.plots) {
      const offer = kit.stock.form(plot.item.form);
      expect(offer?.provider.startsWith("built:build.")).toBe(true);
      expect(plot.item.style).toEqual(restored.plan.style);
      expect(alternative.spine).toContainEqual(plot.front);
      expect(alternative.pages).toContainEqual(
        plot.item.at.map((axis) => Math.floor(axis / frontierSide)),
      );
    }
  }
  const [first] = a.alternatives;
  assert(first);
  // Even an explicit finite zone doesn't convert a detached draft path into
  // a signed outlet. The established World acceptance rejects these lots.
  const attempted = {
    ...restored.request,
    frontages: [
      {
        id: first.id,
        type: demand.type,
        count: demand.count,
        ...scope.bounds,
        floors: [1, 2] as Cell,
      },
    ],
  };
  expect(checkDistricts(attempted, { ...restored.plan, districts: first.plots }, kit)).toBe(false);
  const falseFront = { ...first, entrance: [first.entrance[0], first.entrance[1] + 1] as Cell };
  await expect(
    verifyRegionalSettlement(
      scope,
      field,
      kit,
      carrier.recipe.digest,
      demand,
      { ...a, alternatives: [falseFront] },
      signal,
    ),
  ).resolves.toBe(false);

  // The separate pair crosses actual retained water, not a test-supplied
  // wet flag. No candidate can replace that water or invent a bridge here.
  const wetEdge: DiscoveryEdgeInput = [
    [0, 62_500],
    [1, 62_500],
  ];
  const wet = await proposeSettlementDiscovery(cold, policy, wetEdge, demand, signal);
  assert(wet.kind === "Unresolved", JSON.stringify(wet));
  expect(wet.reason).toBe("NoCheckedAlternative");
  expect(wet.terrain?.wet).toBeGreaterThan(0);
  const slope = await proposeSettlementDiscovery(
    cold,
    policy,
    edge,
    { ...demand, maxGroundGradePermille: 0 },
    signal,
  );
  assert(slope.kind === "Unresolved", JSON.stringify(slope));
  expect(slope.reason).toBe("NoCheckedAlternative");
  expect(slope.terrain?.gradeLimitedSpines).toBeGreaterThan(0);
  // Independent terrain, with no stricter director grade. A real authored
  // upland survey still has to pass the installed dry-road grade and pad budget.
  const alpineRoot = { ...root, world: id("alpine"), seed: parseWorldSeed(154207207) };
  const alpine = new WorldJournal(alpineRoot);
  const created = await registry.handle(
    alpine,
    canonicalJson(siteDraft(alpineRoot, { ...sketch, relief: 36, samples: [], features: [] })),
    signal,
  );
  assert(created.kind === "Committed", JSON.stringify(created));
  const beforeAlpine = alpine.captureRootCheckpoint();
  const naturalSteep = await proposeSettlementDiscovery(
    alpine,
    { ...policy, world: alpineRoot.world, seed: alpineRoot.seed },
    edge,
    demand,
    signal,
  );
  assert(naturalSteep.kind === "Unresolved", JSON.stringify(naturalSteep));
  expect(naturalSteep.reason).toBe("NoCheckedAlternative");
  expect(naturalSteep.terrain?.wet).toBe(0);
  expect(naturalSteep.terrain?.gradeLimitedSpines).toBeGreaterThanOrEqual(12);
  // Unsupported observation is not another kind of eligible dry sample.
  const absent = {
    ...field,
    sample() {
      throw Error("No terrain provider observation");
    },
  };
  await expect(
    trialRegionalSettlement(scope, absent, kit, carrier.recipe.digest, demand, signal),
  ).resolves.toEqual({
    kind: "Unresolved",
    reason: "IncompleteContext",
    at: scope.bounds.min,
  });
  await expect(
    proposeSettlementDiscovery(cold, { ...policy, maxSamples: 511 }, edge, demand, signal),
  ).resolves.toEqual({ kind: "Unresolved", reason: "BudgetExceeded" });
  await expect(
    proposeSettlementDiscovery(cold, { ...policy, mode: "preserve" }, edge, demand, signal),
  ).resolves.toEqual({ kind: "Refused", reason: "Preserved" });
  if (process.env.SCENURGY_REPORT_SETTLEMENT === "1") {
    console.log(
      JSON.stringify({
        seed: root.seed,
        signedPorts: field.ports,
        dry: a.terrain,
        wet: wet.terrain,
        strictGrade: slope.terrain,
        nativeSteep: naturalSteep.terrain,
        alternatives: a.alternatives.map(
          ({
            entrance,
            spine,
            plots,
            footprintStations,
            pages,
            measuredStockBytes,
            bearingM,
            earthworkM,
          }) => ({
            entrance,
            plots: plots.length,
            footprintStations,
            pages,
            measuredStockBytes,
            bearingM,
            earthworkM,
            supports: spine.slice(5, 9).map((cell) => ({ cell, y: field.sample(...cell).y })),
          }),
        ),
      }),
    );
  }
  expect(world.captureRootCheckpoint()).toEqual(checkpoint);
  expect(cold.captureRootCheckpoint()).toEqual(checkpoint);
  expect(alpine.captureRootCheckpoint()).toEqual(beforeAlpine);
}, 35_000);
