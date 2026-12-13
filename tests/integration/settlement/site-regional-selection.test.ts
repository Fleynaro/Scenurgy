import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { PhysicsMotionType } from "@babylonjs/core/Physics/v2/IPhysicsEnginePlugin";
import { PhysicsBody } from "@babylonjs/core/Physics/v2/physicsBody";
import { assert, expect, it } from "vitest";
import { siteBuildings } from "@scenurgy/buildings-pack/site";
import {
  canonicalHash,
  GenerationGateway,
  parseDurableId,
  parseWorldSeed,
  type PlanarBounds,
} from "@scenurgy/contracts";
import { latticeBounds, maxNumericMeshEvidenceItems } from "@scenurgy/generation";
import { siteRoot, type Cell, type SiteGeometry } from "@scenurgy/settlement-pack";
import { centeredSiteClaimChart, planSiteFrontier } from "@scenurgy/settlement-pack/frontier";
import {
  planRegionalDiscoveryScope,
  regionalSettlementCapability,
  regionalSettlementFootprint,
  siteDiscoveryPartition,
  trialRegionalSettlement,
  verifyRegionalSettlement,
} from "@scenurgy/settlement-pack/regional-discovery";
import {
  restoreSite,
  siteAuthority,
  siteDraft,
  siteFrame,
  siteGeneration,
  type SiteInstallation,
  type SiteProviderPack,
} from "@scenurgy/settlement-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import { installPinnedSiteProviders } from "../../../apps/client/composition/site-installation";
import { nativeStandardPins } from "../../../apps/client/composition/site/native-connect.edition";
import {
  pairedRegionalScope,
  selectRegionalSettlement,
  type RegionalSelectionPolicy,
} from "../../../apps/client/composition/site/regional-selection";
import {
  measuredChoiceHoldSitePack,
  reopenHeldSettlement,
  reserveReviewedSettlement,
  reviewSelectedSettlementHold,
  settlementHoldSitePack,
} from "../../../apps/client/composition/settlement-hold";
import {
  measuredRegionalClaim,
  withMeasuredRegionalClaim,
} from "../../../apps/client/composition/regional-reservations";
import {
  reviewRegionalRaisedPair,
  restoreRegionalRaisedPair,
  submitRegionalRaisedPair,
} from "../../../apps/client/composition/site/regional-pair";
import { regionalEmbeddedBearingSitePack } from "../../../apps/client/composition/site/regional-grade";
import { nativeConnectSitePack } from "../../../apps/client/composition/transport/native-connect-contract";
import {
  regionalFrontageSitePack,
  reviewRegionalFrontage,
  restoreRegionalFrontage,
  submitRegionalFrontage,
} from "../../../apps/client/composition/site/regional-frontage";
import {
  regionalLotSitePack,
  restoreRegionalLot,
  reviewRegionalLot,
  submitRegionalLot,
} from "../../../apps/client/composition/site/regional-lot";
import { createGroundedTraversal } from "../../../apps/client/physics/traversal";
import type { SolidRayDomain } from "../../../apps/client/physics/physical-ray";
import { bakeSiteShape, siteWalker } from "../../../apps/client/rendering/site/native-ground";
import { native } from "../physics/static-contact-scene";
import { transport } from "../assets/site-transport";

const id = (s: string) => parseDurableId("regional-selection:" + s, "");

/** Start the ordinary Seed/Director path with no road, plot, water, or painted goal. */
async function original(
  kit: SiteInstallation,
  relief: number,
  signal: AbortSignal,
  seed = 771281,
  cellSize = 4,
) {
  const root = {
    world: id("region"),
    timeline: id("director"),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
    seed: parseWorldSeed(seed),
    catalog: kit.metadata.lock,
  };
  const world = new WorldJournal(root);
  const entry = await siteGeneration(world, undefined, { installation: kit });
  const accepted = await entry.handle(
    siteDraft(root, {
      size: 24,
      cellSize,
      relief,
      vegetation: 0,
      style: { hue: 48, period: 0.27, richness: 0.45 },
      lakes: 0,
      rivers: 0,
      features: [],
      samples: [],
      items: [],
      links: [],
      courses: [],
    }),
    signal,
  );
  assert(accepted.kind === "Committed", JSON.stringify(accepted));
  const policy: RegionalSelectionPolicy = {
    discovery: {
      world: root.world,
      seed: root.seed,
      catalog: root.catalog,
      frame: siteFrame,
      partition: siteDiscoveryPartition,
      capability: regionalSettlementCapability,
      mode: "discover",
      regions: { min: [-180_000, -180_000], end: [180_000, 180_000] },
      blocked: [],
      maxSamples: 1024,
      maxPages: 4,
      maxBytes: 3 * 1024 * 1024,
    },
    demand: { type: "built:Housing", floors: [1, 2], count: [2, 2] },
    pavementWidthMm: 2000,
  };
  return { root, world, policy, saved: world.captureRootCheckpoint() };
}

// This test installation links real unchanged Dwelling construction into a
// separately owned semantic hierarchy. Ordinary placement under its active
// grandparent stays legal when the intermediate category is inactive.
const roles: SiteProviderPack = {
  namespace: "scopeproof",
  version: "1.0.0",
  symbols: [
    { id: "scopeproof:Habitable", kind: "type", label: "Communal lodging" },
    { id: "scopeproof:Winter", kind: "setting", label: "Winter charter" },
    {
      id: "scopeproof:Seasonal",
      kind: "type",
      label: "Seasonal lodging",
      parents: ["scopeproof:Habitable"],
      settings: ["scopeproof:Winter"],
    },
    { id: "scopeproof:Unbuilt", kind: "type", label: "Unimplemented service" },
  ],
  recipes: [],
};
const nativeLinkedThroughSeason: SiteProviderPack = {
  ...siteBuildings,
  version: "1.0.0-scoped-link-test",
  symbols: siteBuildings.symbols.map((symbol) =>
    symbol.id === "built:Dwelling"
      ? { ...symbol, parents: [...(symbol.parents ?? []), "scopeproof:Seasonal"] }
      : symbol,
  ),
};

it("refuses inactive regional endpoints before observing any terrain, but ranks native stock through their active ancestor", async () => {
  const signal = new AbortController().signal;
  const kit = await installPinnedSiteProviders(
    nativeStandardPins.filter(([namespace]) => namespace !== "built"),
    [
      settlementHoldSitePack,
      nativeConnectSitePack,
      regionalFrontageSitePack,
      regionalLotSitePack,
      roles,
      nativeLinkedThroughSeason,
    ],
  );
  const { root, world, policy, saved } = await original(kit, 0, signal);
  const cold = WorldJournal.recover(root, structuredClone(saved));
  const { request, plan } = await restoreSite(cold, undefined, kit);
  const source = planSiteFrontier(request, plan, kit.stock, kit);
  assert(source.kind === "Planned");
  const [carrier] = cold.read().occupancy(siteFrame, 2).assets;
  assert(carrier);
  const at: Cell = [-91_001, 54_000];
  const scope = await pairedRegionalScope(policy.discovery, policy.discovery, at, signal);
  assert(scope.kind === "Scoped");
  let samples = 0;
  const watched = {
    ...source,
    sample(x: number, z: number) {
      samples++;
      return source.sample(x, z);
    },
  };
  const active = { ...policy.demand, type: "scopeproof:Habitable" };
  const inactive = { ...active, type: "scopeproof:Seasonal" };
  expect(kit.metadata.isSubtype("built:Dwelling", inactive.type)).toBe(true);
  expect(kit.metadata.isSubtype("built:Dwelling", active.type)).toBe(true);
  const tryRole = (demand: typeof active) =>
    trialRegionalSettlement(scope, watched, kit, carrier.recipe.digest, demand, signal);
  const allowed = await tryRole(active);
  assert(allowed.kind === "Proposed", JSON.stringify(allowed));
  expect(samples).toBe(512);
  expect(allowed.alternatives).toHaveLength(2);
  for (const ranked of allowed.alternatives)
    expect(ranked.plots.map(({ item }) => item.form)).toEqual(["built:Dwelling", "built:Dwelling"]);

  const telemetry = new Telemetry("test.regional-scope", false);
  const span = telemetry.start("scope.retained");
  const liveLane = transport(telemetry, kit);
  const coldLane = transport(telemetry, kit);
  const read = (lane: typeof liveLane) => ({
    pool: { prepareAfterAdmission: lane.pool },
    telemetry,
    trace: telemetry.inject(span),
  });
  try {
    const prior = await selectRegionalSettlement(
      world,
      kit,
      { ...policy, demand: active },
      at,
      read(liveLane),
      signal,
    );
    assert(prior.kind === "Qualified", JSON.stringify(prior));
    const opposite =
      scope.edge.lower[0] === at[0] && scope.edge.lower[1] === at[1]
        ? scope.edge.upper
        : scope.edge.lower;
    await expect(
      selectRegionalSettlement(
        cold,
        kit,
        { ...policy, demand: active },
        opposite,
        read(coldLane),
        signal,
      ),
    ).resolves.toEqual(prior);
    expect(prior.venue.provider).toBe("built:build.Dwelling");
    expect(prior.venue.tiers).toHaveLength(2);
    expect(prior.budget.stationReads).toBe(1024);
    expect(allowed.alternatives[prior.rank]?.id).toBe(prior.choice);
    expect(coldLane.packets.filter((n) => n > 0)).toHaveLength(2);
    samples = 0;
    const hidden = await tryRole(inactive);
    const hiddenSamples = samples;
    samples = 0;
    const checker = await verifyRegionalSettlement(
      scope,
      watched,
      kit,
      carrier.recipe.digest,
      inactive,
      allowed,
      signal,
    );
    const hiddenVerifySamples = samples;
    const sent = coldLane.sent.length;
    const selected = await selectRegionalSettlement(
      cold,
      kit,
      { ...policy, demand: inactive },
      opposite,
      read(coldLane),
      signal,
    );
    const selectedWithoutCredits = await selectRegionalSettlement(
      cold,
      kit,
      {
        ...policy,
        demand: inactive,
        discovery: { ...policy.discovery, maxSamples: 1, maxPages: 1 },
      },
      opposite,
      read(coldLane),
      signal,
    );
    // The authorized producer, retained source and independent receiver
    // had these exact digests before the admission-only fix (3ee9782).
    expect(await canonicalHash(allowed)).toBe(
      "84faa4eb275bbdf6eaa7bbb408e83b6e173eaa14eb57e01ecdd708d789c4ca8c",
    );
    expect(await canonicalHash(prior)).toBe(
      "6079e800b4417fc529f774764e00c89d8341b2d8ce186d3e7a0659d73523f1f5",
    );
    expect(await canonicalHash({ root, saved })).toBe(
      "58dc83faca0b253c6c18b970b524ae6c93a0e8aea9ec451abde0ddcf0712a15f",
    );
    expect(hidden).toEqual({ kind: "Refused", reason: "UnsupportedRole" });
    expect(hiddenSamples).toBe(0);
    expect(checker).toBe(false);
    expect(hiddenVerifySamples).toBe(0);
    expect(selected).toEqual(hidden);
    expect(selectedWithoutCredits).toEqual(hidden);
    expect(coldLane.sent).toHaveLength(sent);
    await expect(tryRole({ ...active, type: "scopeproof:Winter" })).resolves.toEqual(hidden);
    await expect(tryRole({ ...active, type: "scopeproof:Undefined" })).resolves.toEqual(hidden);
    await expect(tryRole({ ...active, type: "scopeproof:Unbuilt" })).resolves.toEqual({
      kind: "Unresolved",
      reason: "UnsupportedRole",
    });
    expect(samples).toBe(0);
    // Missing physical evidence with an authorized class is Unknown, not
    // a hard refusal and never grounds to waive this retained source.
    await expect(
      trialRegionalSettlement(
        scope,
        {
          ...source,
          sample() {
            samples++;
            throw Error("Terrain observation unavailable");
          },
        },
        kit,
        carrier.recipe.digest,
        active,
        signal,
      ),
    ).resolves.toEqual({ kind: "Unresolved", reason: "IncompleteContext", at: scope.bounds.min });
    expect(samples).toBe(1);
    expect(cold.captureRootCheckpoint()).toEqual(saved);
    expect(world.captureRootCheckpoint()).toEqual(saved);
  } finally {
    liveLane.pool.dispose();
    coldLane.pool.dispose();
    telemetry.finish(span, "ok");
    await telemetry.shutdown();
  }
}, 22_000);

it("selects actual route, threshold and stock independently of request order and cold source", async () => {
  const signal = new AbortController().signal;
  const kit = await installPinnedSiteProviders(nativeStandardPins, [
    settlementHoldSitePack,
    nativeConnectSitePack,
    regionalFrontageSitePack,
    regionalLotSitePack,
  ]);
  const { root, world, policy, saved } = await original(kit, 0, signal);
  const cold = WorldJournal.recover(root, structuredClone(saved));
  const telemetry = new Telemetry("test.regional-selection", false);
  const span = telemetry.start("unpainted.choices");
  const a = transport(telemetry, kit);
  const b = transport(telemetry, kit);
  const reads = (lane: ReturnType<typeof transport>) => ({
    pool: { prepareAfterAdmission: lane.pool },
    telemetry,
    trace: telemetry.inject(span),
  });
  try {
    const regions: readonly Cell[] = [
      [-91_001, 54_000],
      [64_100, -86_000],
    ];
    const seen = [];
    for (const region of regions) {
      const chosen = await selectRegionalSettlement(world, kit, policy, region, reads(a), signal);
      assert(chosen.kind === "Qualified", JSON.stringify(chosen));
      seen.push(chosen);
      expect(chosen.frontage.widthMm).toBe(1500);
      expect(chosen.venue.provider).toBe("built:build.Dwelling");
      expect(chosen.venue.from[1]).toBe(0.125);
      expect(chosen.venue.to[1]).toBe(Math.fround(0.045));
      expect(chosen.venue.tiers).toHaveLength(2);
      expect(chosen.road.map((r) => r.level)).toEqual([0, 2]);
      expect(chosen.pages).toHaveLength(2);
      expect(chosen.budget.qualifiedCharge).toBeLessThan(chosen.budget.allocatedBytes);
      expect(chosen.budget.stationReads).toBe(1024);
      expect(Math.hypot(...chosen.venue.originMm) / 1000).toBeGreaterThan(5_000_000);
    }
    await Promise.all(
      [...seen].reverse().map(async (chosen) => {
        const other = regions.some((r) => r.join(":") === chosen.edge.lower.join(":"))
          ? chosen.edge.upper
          : chosen.edge.lower;
        await expect(
          selectRegionalSettlement(cold, kit, policy, other, reads(b), signal),
        ).resolves.toEqual(chosen);
      }),
    );
    expect(new Set(seen.map((s) => s.edgeKey)).size).toBe(2);
    expect(new Set(seen.map((s) => s.choice)).size).toBe(2);
    expect(world.captureRootCheckpoint()).toEqual(saved);
    expect(cold.captureRootCheckpoint()).toEqual(saved);
    expect(a.packets.filter((n) => n > 0)).toHaveLength(4);
    expect(b.packets.filter((n) => n > 0).length).toBeLessThanOrEqual(4);
    expect(b.packets.reduce((a, n) => a + n, 0)).toBe(a.packets.reduce((a, n) => a + n, 0));
    expect(a.detached() && b.detached()).toBe(true);

    // Unknown data zeroes trust in the actual signed response. Neither a
    // corrupted nor deliberately unapproved scope can authorize anything.
    const corrupt = transport(telemetry, kit, (reply) => {
      if (typeof reply !== "object" || !reply || !("value" in reply)) return;
      const data = reply.value as { readonly geometry?: SiteGeometry } | undefined;
      const ground = data?.geometry?.batches.find((part) =>
        part.parts.some((r) => r.part === "ground"),
      );
      if (ground) ground.positions[1] = 0.25;
    });
    try {
      const first = regions[0];
      assert(first);
      await expect(
        selectRegionalSettlement(
          world,
          kit,
          { ...policy, discovery: { ...policy.discovery, mode: "forbid" } },
          first,
          reads(corrupt),
          signal,
        ),
      ).resolves.toEqual({ kind: "Refused", reason: "Forbidden" });
      await expect(
        selectRegionalSettlement(
          world,
          kit,
          { ...policy, discovery: { ...policy.discovery, maxSamples: 1023 } },
          first,
          reads(corrupt),
          signal,
        ),
      ).resolves.toEqual({ kind: "Unresolved", reason: "BudgetExceeded" });
      expect(corrupt.sent).toHaveLength(0);
      await expect(
        selectRegionalSettlement(world, kit, policy, first, reads(corrupt), signal),
      ).resolves.toMatchObject({ kind: "Unresolved", reason: "IncompleteContext" });
      expect(corrupt.packets.filter((n) => n > 0)).toHaveLength(1);
      expect(world.captureRootCheckpoint()).toEqual(saved);
    } finally {
      corrupt.pool.dispose();
    }
    if (process.env.SCENURGY_REPORT_SETTLEMENT === "1")
      console.log("regional choice evidence", seen);
  } finally {
    a.pool.dispose();
    b.pool.dispose();
    telemetry.finish(span, "ok");
  }
}, 30_000);

/** Independent ordinary held-space command, not a synthetic World mutation.
 * It protects a small real piece of land from the first-ranked alternative. */
async function occupyOne(
  world: WorldJournal,
  kit: SiteInstallation,
  station: Cell,
  chart: NonNullable<ReturnType<typeof centeredSiteClaimChart>>,
  signal: AbortSignal,
  label = "protected-survey",
) {
  const before = world.snapshot(),
    authority = siteAuthority(before.head, kit);
  const [from] = world.read().occupancy(siteFrame, 10).assets;
  assert(from);
  const pitch = chart.pitchMm / 1000;
  const at = latticeBounds(station, [station[0] + 1, station[1] + 1], pitch, chart.originMm);
  const [x, z] = at.min;
  const rectangle: PlanarBounds = {
    min: [x + 0.4, z + 0.4],
    max: [x + 0.525, z + 0.525],
  };
  const claim = await measuredRegionalClaim(before, authority, id(label), {
    owner: from.owner,
    ownerType: siteRoot,
    carrierRecipe: from.recipe.digest,
    frame: siteFrame,
    partition: "tests:independent-local-survey/v1",
    edge: [0, ...station],
    envelope: at,
    rectangles: [rectangle],
    evidence: { station, reason: "Protected external maintenance footprint" },
  });
  const admitted = await new GenerationGateway(kit.metadata, authority).admit(claim.draft);
  assert(admitted.kind === "Admitted");
  const host = await siteGeneration(world, undefined, {
    installation: kit,
    compose: (base) =>
      withMeasuredRegionalClaim(base, claim, admitted.hash, async (snapshot) => {
        if (snapshot.view.asset(from.owner) !== from) return false;
        const { request, plan } = await restoreSite(world, undefined, kit);
        const reopened = planSiteFrontier(request, plan, kit.stock, kit);
        if (reopened.kind !== "Planned") return false;
        const land = reopened.sample(...station);
        return Number.isFinite(land.y) && !land.excluded && !land.road && !land.water;
      }),
  });
  const placed = await host.handle(claim.draft, signal, { ...claim.expected, hash: admitted.hash });
  assert(placed.kind === "Committed", JSON.stringify(placed));
  return world.read().reservation(claim.plan.id);
}

it("skips a conflicting real hold and builds the other approved engine-selected far premises", async () => {
  const signal = new AbortController().signal;
  const kit = await installPinnedSiteProviders(nativeStandardPins, [
    settlementHoldSitePack,
    nativeConnectSitePack,
    regionalFrontageSitePack,
    regionalLotSitePack,
    measuredChoiceHoldSitePack,
  ]);
  const { root, world, policy } = await original(kit, 0, signal);
  const telemetry = new Telemetry("test.regional-selection-recovery", false);
  const span = telemetry.start("same.writer");
  const lane = transport(telemetry, kit);
  const services = {
    pool: { prepareAfterAdmission: lane.pool },
    telemetry,
    trace: telemetry.inject(span),
  };
  const region: Cell = [-91_001, 54_000];
  try {
    const best = await selectRegionalSettlement(world, kit, policy, region, services, signal);
    assert(best.kind === "Qualified", JSON.stringify(best));
    expect(best.rank).toBe(0);

    const [carrier] = world.read().occupancy(siteFrame, 10).assets;
    const restored = await restoreSite(world, undefined, kit);
    const source = planSiteFrontier(restored.request, restored.plan, kit.stock, kit);
    const chart = centeredSiteClaimChart(restored.plan);
    const scope = planRegionalDiscoveryScope(
      policy.discovery,
      policy.discovery,
      regionalSettlementCapability,
      [best.edge.lower, best.edge.upper],
    );
    assert(carrier && source.kind === "Planned" && chart && scope.kind === "Scoped");
    const trial = await trialRegionalSettlement(
      scope,
      source,
      kit,
      carrier.recipe.digest,
      policy.demand,
      signal,
    );
    assert(trial.kind === "Proposed" && trial.digest === best.candidate);
    const [first, alternate] = trial.alternatives;
    assert(first && alternate);
    const firstFootprint = regionalSettlementFootprint(scope.edge.axis, first);
    const alternateFootprint = regionalSettlementFootprint(scope.edge.axis, alternate);
    assert(firstFootprint && alternateFootprint);
    const alternateCells = new Set(alternateFootprint.map((p) => p.join(":")));
    const blocked = firstFootprint.find((p) => !alternateCells.has(p.join(":")));
    assert(blocked);
    const protectedClaim = await occupyOne(world, kit, blocked, chart, signal);
    assert(protectedClaim);
    const afterProtected = world.captureRootCheckpoint();
    await expect(reviewSelectedSettlementHold(world, best, id("stale"), signal)).resolves.toEqual({
      kind: "Unresolved",
      reason: "Stale",
    });
    const backup = await selectRegionalSettlement(world, kit, policy, region, services, signal);
    assert(backup.kind === "Qualified", JSON.stringify(backup));
    expect(backup.rank).toBe(1);
    expect(backup.choice).toBe(alternate.id);
    expect(backup.attempted).toMatchObject([
      { choice: first.id, outcome: "Occupied", allowance: 0 },
      { choice: alternate.id, outcome: "Qualified" },
    ]);
    const opposite =
      region.join(":") === backup.edge.lower.join(":") ? backup.edge.upper : backup.edge.lower;
    const coldSelection = WorldJournal.recover(root, structuredClone(afterProtected));
    await expect(
      selectRegionalSettlement(coldSelection, kit, policy, opposite, services, signal),
    ).resolves.toEqual(backup);
    expect(world.captureRootCheckpoint()).toEqual(afterProtected);
    await expect(
      reviewSelectedSettlementHold(world, { ...backup }, id("copy"), signal),
    ).resolves.toEqual({
      kind: "Unresolved",
      reason: "Stale",
    });

    const review = await reviewSelectedSettlementHold(
      world,
      backup,
      id("reviewed-spatial-choice"),
      signal,
    );
    assert(review.kind === "Review", JSON.stringify(review));
    expect(review.settlementAlternative).toBe(backup.choice);
    expect(world.captureRootCheckpoint()).toEqual(afterProtected);
    const hold = await reserveReviewedSettlement(world, review, signal);
    assert(hold.kind === "Committed", JSON.stringify(hold));
    // Existing publisher/ordinary atomic World events re-measure and adopt the
    // selected route and then dwelling. Nothing consumes the independent hold.
    const shared = await reviewRegionalFrontage(
      world,
      kit,
      review.edge,
      backup.pavementWidthMm,
      id("selected-access"),
      services,
      signal,
    );
    assert(shared.kind === "Review", JSON.stringify(shared));
    const road = await submitRegionalFrontage(world, shared, signal);
    assert(road.kind === "Committed", JSON.stringify(road));
    const premises = await reviewRegionalLot(
      world,
      kit,
      shared.owner,
      id("selected-premises"),
      services,
      signal,
    );
    assert(premises.kind === "Review", JSON.stringify(premises));
    const house = await submitRegionalLot(world, premises, signal);
    assert(house.kind === "Committed", JSON.stringify(house));
    expect(world.read().reservation(protectedClaim.id)).toBe(protectedClaim);
    expect(world.read().asset(carrier.owner)).toBe(carrier);
    expect(world.head().revision).toBe(5);
    const saved = world.captureRootCheckpoint();
    const recovered = WorldJournal.recover(root, structuredClone(saved));
    const native = await restoreRegionalLot(recovered, kit, premises.owner, services, signal);
    assert(native);
    expect(native.checked.originMm).toEqual(backup.venue.originMm);
    expect(native.checked.port.worldMm).toEqual(backup.frontage.worldMm);
    expect(native.checked.from).toEqual(backup.venue.from);
    expect(native.checked.near.target).toEqual(backup.venue.to);
    expect(native.checked.far.target).toEqual(backup.venue.to);
    // The occupied fallback really exceeded the legacy single-vector hash cap.
    // Its native topology, exact bound indices and provider are still identical.
    expect(
      Math.max(
        native.checked.near.contact.positions.length,
        native.checked.near.contact.indices.length,
      ),
    ).toBeGreaterThan(maxNumericMeshEvidenceItems);
    const exactRoad = recovered.read().asset(shared.owner);
    const exactLot = recovered.read().asset(premises.owner);
    assert(exactRoad && exactLot);
    const retained = await reopenHeldSettlement(
      recovered,
      kit,
      review.edge,
      signal,
      exactRoad,
      exactLot,
    );
    assert(retained.kind === "Source", JSON.stringify(retained.kind));
    expect(retained.choice.id).toBe(backup.choice);
    expect(recovered.captureRootCheckpoint()).toEqual(saved);
    if (process.env.SCENURGY_REPORT_SETTLEMENT === "1")
      console.log("selected after occupancy", {
        first: best.venue.originMm,
        selected: backup.venue.originMm,
        edge: backup.edge,
        budget: backup.budget,
        refusal: backup.attempted[0],
      });
  } finally {
    lane.pool.dispose();
    telemetry.finish(span, "ok");
  }
}, 30_000);

it("does not turn a verified regional soil slope into a publishable dry edge", async () => {
  const signal = new AbortController().signal;
  const kit = await installPinnedSiteProviders(nativeStandardPins, [
    settlementHoldSitePack,
    nativeConnectSitePack,
    regionalFrontageSitePack,
    regionalLotSitePack,
  ]);
  const { world, policy, saved } = await original(kit, 0.75, signal, 1121231);
  const telemetry = new Telemetry("test.regional-selection-earthworks", false);
  const span = telemetry.start("unpainted.relief");
  const lane = transport(telemetry, kit);
  try {
    const result = await selectRegionalSettlement(
      world,
      kit,
      policy,
      [-91_001, 54_000],
      { pool: { prepareAfterAdmission: lane.pool }, telemetry, trace: telemetry.inject(span) },
      signal,
    );
    assert(
      result.kind === "Unresolved" && result.reason === "NeedsEarthworks",
      JSON.stringify(result),
    );
    const changed = result.attempted.find((a) => a.earthworks)?.earthworks;
    assert(changed);
    expect(changed.upperM - changed.lowerM).toBeGreaterThan(0.01);
    expect(changed.pages).toBeGreaterThan(1);
    expect(world.captureRootCheckpoint()).toEqual(saved);
    if (process.env.SCENURGY_REPORT_SETTLEMENT === "1")
      console.log("regional slope refusal", result);
  } finally {
    lane.pool.dispose();
    telemetry.finish(span, "ok");
  }
}, 30_000);

/** Two held-out signed axes and a physically rejected higher-ranked pair.
 * The actual ordinary hold review must not publish anything. */
it.each([
  {
    seed: 771281,
    relief: 0.48,
    pitch: 4,
    region: [-91_001, 54_000] as Cell,
    width: 2000,
    rank: 0,
    pages: 3,
  },
  {
    seed: 472913,
    relief: 0.53,
    pitch: 4.5,
    region: [64_100, -86_000] as Cell,
    width: 2500,
    rank: 1,
    pages: 4,
  },
])(
  "reviews one actually buildable raised regional pair without writing it ($seed)",
  async (config) => {
    const signal = new AbortController().signal;
    // An opt-in settlement-only catalog keeps the ordinary Buildings and
    // Routes providers plus both reviewed profiles within the old package cap.
    const kit = await installPinnedSiteProviders(
      nativeStandardPins.filter(([namespace]) => namespace !== "station-fixtures"),
      [
        settlementHoldSitePack,
        nativeConnectSitePack,
        regionalFrontageSitePack,
        regionalLotSitePack,
        measuredChoiceHoldSitePack,
        regionalEmbeddedBearingSitePack,
      ],
    );
    const telemetry = new Telemetry("test.ranked-retaining", false);
    const span = telemetry.start("retaining.proof");
    const liveLane = transport(telemetry, kit);
    const coldLane = transport(telemetry, kit);
    const read = (lane: typeof liveLane) => ({
      pool: { prepareAfterAdmission: lane.pool },
      telemetry,
      trace: telemetry.inject(span),
    });
    try {
      const { world, policy, root, saved } = await original(
        kit,
        config.relief,
        signal,
        config.seed,
        config.pitch,
      );
      const retaining = {
        road: { maxExposedMm: 750, maxBuriedMm: 750 },
        lot: { maxExposedMm: 750, maxBuriedMm: 750, gradePermille: 150 },
      };
      const raised: RegionalSelectionPolicy = {
        ...policy,
        pavementWidthMm: config.width,
        retaining,
      };
      const chosen = await selectRegionalSettlement(
        world,
        kit,
        raised,
        config.region,
        read(liveLane),
        signal,
      );
      assert(chosen.kind === "Qualified" && chosen.retaining, JSON.stringify(chosen));
      expect(chosen.edition).toBe("site:regional-retaining-selection/v1");
      expect(chosen.rank).toBe(config.rank);
      expect(chosen.attempted.map(({ outcome }) => outcome)).toEqual(
        config.rank ? ["NoNativeMate", "Qualified"] : ["Qualified"],
      );
      if (config.rank) expect(chosen.attempted[0]?.failedCheck).toBe("Obstructed");
      expect(chosen.venue.provider).toBe("built:build.Dwelling");
      expect(chosen.venue.to[1] - chosen.venue.from[1]).toBe(0.125);
      expect(chosen.venue.from[2] - chosen.venue.to[2]).toBe(1);
      expect(chosen.road.map(({ level }) => level)).toEqual([0, 2]);
      expect(chosen.venue.tiers).toHaveLength(2);
      expect(chosen.retaining.road.limits).toEqual(retaining.road);
      expect(chosen.retaining.lot.limits).toEqual(retaining.lot);
      expect(chosen.pages.map(({ cell }) => cell)).toContainEqual(chosen.retaining.lot.sourcePage);
      expect(chosen.budget.candidatePages).toBe(config.pages);
      expect(chosen.budget.qualifiedCharge).toBeLessThan(1_500_000);
      expect(chosen.budget.allocatedBytes).toBeLessThanOrEqual(raised.discovery.maxBytes);
      expect(chosen.budget.stationReads).toBe(1024);
      expect(Math.hypot(...chosen.venue.originMm) / 1000).toBeGreaterThan(6_000_000);
      const transfers = liveLane.packets.filter((n) => n > 0).length;
      expect(transfers).toBe(config.rank ? 4 : 2);

      const cold = WorldJournal.recover(root, structuredClone(saved));
      const other = chosen.edge.lower.every((v, i) => v === config.region[i])
        ? chosen.edge.upper
        : chosen.edge.lower;
      const reversed = await selectRegionalSettlement(
        cold,
        kit,
        raised,
        other,
        read(coldLane),
        signal,
      );
      assert(reversed.kind === "Qualified", JSON.stringify(reversed));
      expect(reversed).toEqual(chosen);
      expect(coldLane.packets.filter((n) => n > 0).length).toBeLessThanOrEqual(4);
      expect(liveLane.detached() && coldLane.detached()).toBe(true);

      const command = id("authorize-verified-retaining-choice");
      const review = await reviewSelectedSettlementHold(world, chosen, command, signal);
      assert(review.kind === "Review", JSON.stringify(review));
      expect(review.settlementAlternative).toBe(chosen.choice);
      await expect(reviewSelectedSettlementHold(cold, reversed, command, signal)).resolves.toEqual(
        review,
      );
      await expect(
        reviewSelectedSettlementHold(cold, chosen, command, signal),
      ).resolves.toMatchObject({
        kind: "Unresolved",
        reason: "Stale",
      });
      await expect(
        reviewSelectedSettlementHold(world, { ...chosen }, command, signal),
      ).resolves.toMatchObject({
        kind: "Unresolved",
        reason: "Stale",
      });

      const level = await selectRegionalSettlement(
        world,
        kit,
        { ...policy, pavementWidthMm: config.width },
        config.region,
        read(liveLane),
        signal,
      );
      assert(level.kind === "Unresolved" && "attempted" in level, JSON.stringify(level));
      expect(level.attempted.some(({ outcome }) => outcome === "NeedsEarthworks")).toBe(true);
      const sent = liveLane.sent.length;
      await expect(
        selectRegionalSettlement(
          world,
          kit,
          {
            ...raised,
            discovery: { ...raised.discovery, maxPages: 1 },
          },
          config.region,
          read(liveLane),
          signal,
        ),
      ).resolves.toMatchObject({ kind: "Unresolved", reason: "BudgetExceeded" });
      expect(liveLane.sent).toHaveLength(sent);

      if (config.rank) {
        let altered = false;
        const invalid = transport(telemetry, kit, (reply) => {
          if (altered || typeof reply !== "object" || reply === null || !("value" in reply)) return;
          const value = reply.value as { readonly geometry?: SiteGeometry } | undefined;
          for (const batch of value?.geometry?.batches ?? []) {
            const ground = batch.parts.find(({ part }) => part === "ground");
            if (!ground) continue;
            const y = 3 * Number(batch.indices[3 * ground.firstFace]) + 1;
            batch.positions[y] = Number(batch.positions[y]) + 0.75;
            altered = true;
            break;
          }
        });
        try {
          // Altered signed soil is unknown, not a known refusal allowing the
          // coordinator to bypass the first choice and commit the second.
          await expect(
            selectRegionalSettlement(world, kit, raised, config.region, read(invalid), signal),
          ).resolves.toMatchObject({
            kind: "Unresolved",
            reason: "IncompleteContext",
            attempted: [],
          });
          expect(altered).toBe(true);
        } finally {
          invalid.pool.dispose();
        }
      }
      if (process.env.SCENURGY_REPORT_SETTLEMENT === "1")
        console.log("ranked raising", config.seed, {
          origin: chosen.venue.originMm,
          attempts: chosen.attempted,
          scope: chosen.budget,
          lot: chosen.retaining.lot.sourcePage,
          transfers,
        });
      // No pavement, house or even the approved reservation has been submitted.
      expect(world.captureRootCheckpoint()).toEqual(saved);
      expect(cold.captureRootCheckpoint()).toEqual(saved);
      expect(world.read().occupancy(siteFrame, 4).reservations).toEqual([]);
    } finally {
      liveLane.pool.dispose();
      coldLane.pool.dispose();
      telemetry.finish(span, "ok");
    }
  },
  20_000,
);

it("atomically commits and cold reopens the explicitly reviewed raised regional pair", async () => {
  const signal = new AbortController().signal;
  const kit = await installPinnedSiteProviders(
    nativeStandardPins.filter(([namespace]) => namespace !== "station-fixtures"),
    [
      settlementHoldSitePack,
      nativeConnectSitePack,
      regionalFrontageSitePack,
      regionalLotSitePack,
      measuredChoiceHoldSitePack,
      regionalEmbeddedBearingSitePack,
    ],
  );
  const { world, policy, root } = await original(kit, 0.53, signal, 472913, 4.5);
  const telemetry = new Telemetry("test.ranked-raised-authored", false);
  const span = telemetry.start("rank.held.atomic");
  let damage = false,
    changed = false;
  const lane = transport(telemetry, kit, (reply) => {
    if (!damage || changed || typeof reply !== "object" || reply === null || !("value" in reply))
      return;
    const geometry = (reply.value as { readonly geometry?: SiteGeometry } | undefined)?.geometry;
    for (const batch of geometry?.batches ?? []) {
      const part = batch.parts.find(({ part }) => part === "ground");
      if (!part) continue;
      const y = 3 * Number(batch.indices[3 * part.firstFace]) + 1;
      batch.positions[y] = Number(batch.positions[y]) + 0.25;
      changed = true;
      break;
    }
  });
  const recoveredLane = transport(telemetry, kit);
  const read = (channel: typeof lane) => ({
    pool: { prepareAfterAdmission: channel.pool },
    telemetry,
    trace: telemetry.inject(span),
  });
  try {
    const { plan } = await restoreSite(world, undefined, kit);
    const chart = centeredSiteClaimChart(plan);
    assert(chart);
    const earlier = await occupyOne(world, kit, [4, 3], chart, signal);
    assert(earlier);
    const decided = await selectRegionalSettlement(
      world,
      kit,
      {
        ...policy,
        pavementWidthMm: 2500,
        retaining: {
          road: { maxExposedMm: 750, maxBuriedMm: 750 },
          lot: { maxExposedMm: 750, maxBuriedMm: 750, gradePermille: 150 },
        },
      },
      [64_100, -86_000],
      read(lane),
      signal,
    );
    assert(decided.kind === "Qualified" && decided.retaining, JSON.stringify(decided));
    expect(decided.rank).toBe(1);
    const held = await reviewSelectedSettlementHold(
      world,
      decided,
      id("authorize-raised-hold"),
      signal,
    );
    assert(held.kind === "Review", JSON.stringify(held));
    const approve = (command: string, proof = decided.digest) =>
      reviewRegionalRaisedPair(world, kit, held.edge, proof, id(command), read(lane), signal);
    const notHeld = world.captureRootCheckpoint();
    await expect(approve("before-live-hold")).resolves.toMatchObject({ kind: "Unresolved" });
    expect(world.captureRootCheckpoint()).toEqual(notHeld);
    const placed = await reserveReviewedSettlement(world, held, signal);
    assert(placed.kind === "Committed", JSON.stringify(placed));
    const before = world.captureRootCheckpoint();
    const [source] = world.read().occupancy(siteFrame, 10).assets;
    const claims = world.read().occupancy(siteFrame, 20).reservations;
    assert(source && claims.length);
    await expect(approve("other-qualification", "0".repeat(64))).resolves.toMatchObject({
      kind: "Unresolved",
    });
    const failLate = await approve("recheck-invalid-native-source");
    assert(
      failLate.kind === "Review" && failLate.companions?.length === 1,
      JSON.stringify(failLate),
    );
    const [rejectedHome] = failLate.companions;
    assert(rejectedHome);
    const other = WorldJournal.recover(root, structuredClone(before));
    const distinct = new WorldJournal({ ...root, world: id("unrelated-world") });
    await expect(submitRegionalRaisedPair(distinct, failLate, signal)).resolves.toMatchObject({
      kind: "Unresolved",
      reason: "Stale",
    });
    const staged = await reviewRegionalRaisedPair(
      other,
      kit,
      held.edge,
      decided.digest,
      id("review-before-unrelated-change"),
      read(recoveredLane),
      signal,
    );
    assert(staged.kind === "Review", JSON.stringify(staged));
    const added = await occupyOne(other, kit, [6, 5], chart, signal, "unrelated-advance");
    assert(added);
    const advanced = other.captureRootCheckpoint();
    await expect(submitRegionalRaisedPair(other, staged, signal)).resolves.toMatchObject({
      kind: "Unresolved",
      reason: "Stale",
    });
    expect(other.captureRootCheckpoint().batches).toEqual(advanced.batches);
    expect(other.read().asset(staged.owner)).toBeUndefined();
    await expect(submitRegionalRaisedPair(other, failLate, signal)).resolves.toMatchObject({
      kind: "Unresolved",
      reason: "Stale",
    });
    await expect(submitRegionalRaisedPair(world, { ...failLate }, signal)).resolves.toMatchObject({
      kind: "Unresolved",
      reason: "Stale",
    });
    damage = true;
    await expect(submitRegionalRaisedPair(world, failLate, signal)).resolves.toEqual({
      kind: "Unresolved",
      reason: "IncompleteContext",
    });
    expect(changed).toBe(true);
    expect(world.captureRootCheckpoint().batches).toEqual(before.batches);
    expect(world.read().asset(failLate.owner)).toBeUndefined();
    expect(world.read().asset(rejectedHome)).toBeUndefined();
    damage = false;
    const approval = await approve("build-both-owners");
    assert(approval.kind === "Review", JSON.stringify(approval));
    const [home] = approval.companions ?? [];
    assert(home);
    const final = await submitRegionalRaisedPair(world, approval, signal);
    assert(final.kind === "Committed", JSON.stringify(final));
    const saved = world.captureRootCheckpoint();
    const batch = saved.batches.at(-1);
    expect(batch?.events.map(({ kind }) => kind)).toEqual([
      "Reservation.Use",
      "Reservation.Use",
      "Entity.Genesis",
      "Entity.Genesis",
      "Asset.Bind",
      "Asset.Bind",
      "Constraint.Append",
    ]);
    expect(world.read().asset(source.owner)).toBe(source);
    for (const claim of claims) expect(world.read().reservation(claim.id)).toBe(claim);
    expect(world.read().reservation(earlier.id)).toBe(earlier);
    const cold = WorldJournal.recover(root, structuredClone(saved));
    const restored = await restoreRegionalRaisedPair(cold, kit, home, read(recoveredLane), signal);
    assert(restored, JSON.stringify({ home, batch }));
    expect(restored.asset).toEqual(world.read().asset(approval.owner));
    expect(restored.dwelling.asset).toEqual(world.read().asset(home));
    expect(restored.native.from).toEqual(decided.venue.from);
    expect(restored.native.near.target).toEqual(decided.venue.to);
    expect(restored.witness.data).toMatchObject({
      hold: held.edge,
      qualification: decided.digest,
      output: decided.retaining.output,
      road: { asset: approval.owner, recipe: restored.asset.recipe.digest, use: restored.used },
      house: {
        asset: home,
        recipe: restored.dwelling.asset.recipe.digest,
        use: restored.dwelling.used,
      },
    });
    const bothFromRoad = await restoreRegionalRaisedPair(
      cold,
      kit,
      approval.owner,
      read(recoveredLane),
      signal,
    );
    expect(bothFromRoad?.witness.digest).toBe(restored.witness.digest);
    await expect(
      restoreRegionalFrontage(cold, kit, approval.owner, read(recoveredLane), signal),
    ).resolves.toBeUndefined();
    await expect(
      restoreRegionalLot(cold, kit, home, read(recoveredLane), signal),
    ).resolves.toBeUndefined();

    // A legitimate standalone road born under the same prior hold is not
    // a partially recovered atomic pair, even when its stable owner matches.
    const single = WorldJournal.recover(root, structuredClone(before));
    const roadOnly = await reviewRegionalFrontage(
      single,
      kit,
      held.edge,
      2500,
      id("one-only"),
      read(recoveredLane),
      signal,
      decided.retaining.road.limits,
    );
    assert(roadOnly.kind === "Review", JSON.stringify(roadOnly));
    expect(roadOnly.owner).toBe(approval.owner);
    const committedRoad = await submitRegionalFrontage(single, roadOnly, signal);
    assert(committedRoad.kind === "Committed", JSON.stringify(committedRoad));
    await expect(
      restoreRegionalRaisedPair(single, kit, approval.owner, read(recoveredLane), signal),
    ).resolves.toBeUndefined();

    const shape = restored.native,
      support = shape.retaining;
    assert(support);
    await native((scene, physics) => {
      const ramp = id("joint-native-ramp"),
        foundation = id("joint-native-foundation");
      const owners = new Map<PhysicsBody, ReturnType<typeof id>>();
      const release: (() => void)[] = [];
      let tick = 0;
      const from = shape.from[2] + 0.63,
        to = shape.near.target[2] - 0.53;
      const domain = (): SolidRayDomain => ({
        frame: siteFrame,
        epoch: 1,
        tick,
        owners,
        covered: { min: [-3, -2, to - 1], max: [3, 5, from + 1] },
      });
      const walker = createGroundedTraversal(scene, domain, siteWalker);
      try {
        for (const [owner, mesh] of [
          [source.owner, shape.soil.collision],
          [approval.owner, shape.roadContact],
          [ramp, shape.near.join.collision],
          [foundation, support.plate.collision],
          [home, shape.near.contact],
        ] as const) {
          const node = new TransformNode(owner, scene);
          const cook = bakeSiteShape(scene, { ...mesh, owner });
          const body = new PhysicsBody(node, PhysicsMotionType.STATIC, false, scene);
          body.shape = cook;
          owners.set(body, owner);
          release.push(() => {
            body.dispose();
            cook.dispose();
            node.dispose();
          });
        }
        const middle = (shape.from[2] + shape.near.target[2]) / 2;
        const contact = physics.raycast(new Vector3(0, 1.5, middle), new Vector3(0, -1, middle));
        expect(contact.body && owners.get(contact.body)).toBe(ramp);
        expect(contact.hitPointWorld.y).toBeCloseTo((shape.from[1] + shape.near.target[1]) / 2, 5);
        const settled = walker.reset(domain(), [
          0,
          shape.from[1] + siteWalker.height / 2 + siteWalker.skinMetres + 0.2,
          from,
        ]);
        assert(settled.kind === "Placed", JSON.stringify(settled));
        expect(settled.pose.support).toBe(approval.owner);
        const hosts = new Set<string>();
        const cross = (a: number, b: number) => {
          const n = Math.ceil(Math.abs(b - a) / siteWalker.stepMetres);
          for (let i = 0; i < n; i++) {
            tick++;
            const stepped = walker.step(domain(), [0, (b - a) / (n * siteWalker.stepMetres)]);
            assert(stepped.kind === "Moved", JSON.stringify(stepped));
            hosts.add(stepped.pose.support);
          }
        };
        cross(from, to);
        expect(walker.snapshot()?.support).toBe(home);
        cross(to, from);
        expect(walker.snapshot()?.support).toBe(approval.owner);
        expect(hosts).toContain(ramp);
        expect(tick).toBe(42);
      } finally {
        walker.dispose();
        for (const drop of release) drop();
      }
      return Promise.resolve();
    });
    expect(cold.captureRootCheckpoint()).toEqual(saved);
    await expect(submitRegionalRaisedPair(world, approval, signal)).resolves.toMatchObject({
      kind: "GenerationFinalized",
    });
    expect(world.captureRootCheckpoint()).toEqual(saved);
  } finally {
    lane.pool.dispose();
    recoveredLane.pool.dispose();
    telemetry.finish(span, "ok");
  }
}, 30_000);
