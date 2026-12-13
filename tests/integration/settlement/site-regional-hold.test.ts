import { assert, expect, it } from "vitest";
import {
  GenerationGateway,
  parseDurableId,
  parseWorldSeed,
  type PlanarBounds,
} from "@scenurgy/contracts";
import { latticeBounds, latticeFootprint } from "@scenurgy/generation";
import { siteRoot, type SiteSample, type SiteSketch } from "@scenurgy/settlement-pack";
import { planSiteFrontier } from "@scenurgy/settlement-pack/frontier";
import {
  regionalSettlementCapability,
  siteDiscoveryPartition,
  type DiscoveryEdgeInput,
  type RegionalDiscoveryPolicy,
  type RegionalSettlementDemand,
} from "@scenurgy/settlement-pack/regional-discovery";
import {
  restoreSite,
  siteAuthority,
  siteDraft,
  siteFrame,
  siteGeneration,
} from "@scenurgy/settlement-pack/specialists";
import { WorldFault, WorldJournal } from "@scenurgy/world";
import {
  readRegionalReservation,
  measuredRegionalClaim,
  withMeasuredRegionalClaim,
  type RegionalClaimMaterial,
} from "../../../apps/client/composition/regional-reservations";
import {
  reviewSettlementHold,
  reserveReviewedSettlement,
  settlementHoldSitePack,
} from "../../../apps/client/composition/settlement-hold";
import { installPinnedSiteProviders } from "../../../apps/client/composition/site-installation";
import { nativeStandardPins } from "../../../apps/client/composition/site/native-connect.edition";

it("holds one reviewed canonical edge and its exact footprint, without materializing either a road or a plot", async () => {
  const signal = new AbortController().signal;
  const kit = await installPinnedSiteProviders(nativeStandardPins, [settlementHoldSitePack]);
  const id = (name: string) => parseDurableId("regional-hold-test:" + name, "");
  const root = {
    world: id("world"),
    timeline: id("main"),
    catalog: kit.metadata.lock,
    seed: parseWorldSeed(809253),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const world = new WorldJournal(root);
  const starting = await siteGeneration(world, undefined, { installation: kit });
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
  const initial = await starting.handle(siteDraft(root, sketch), signal);
  assert(initial.kind === "Committed", JSON.stringify(initial));
  const original = world.captureRootCheckpoint();
  const [carrier] = world.read().occupancy(siteFrame, 2).assets;
  assert(carrier);
  const carrierOwner = carrier.owner;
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
  const commandId = id("approved");
  const front = await reviewSettlementHold(world, kit, policy, edge, demand, commandId, signal);
  const back = await reviewSettlementHold(
    world,
    kit,
    policy,
    [edge[1], edge[0]],
    demand,
    commandId,
    signal,
  );
  assert(front.kind === "Review" && back.kind === "Review", JSON.stringify({ front, back }));
  expect(back).toEqual(front);
  expect(world.captureRootCheckpoint()).toEqual(original);
  await expect(reserveReviewedSettlement(world, { ...front }, signal)).resolves.toEqual({
    kind: "Unresolved",
    reason: "Stale",
  });
  const held = await reserveReviewedSettlement(world, front, signal);
  assert(held.kind === "Committed", JSON.stringify(held));
  const checkpoint = world.captureRootCheckpoint();
  const after = world.snapshot();
  expect(after.head.revision).toBe(2);
  expect(after.view.asset(carrier.owner)).toBe(carrier);
  const reverseReceipt = await reserveReviewedSettlement(world, back, signal);
  expect(reverseReceipt).toMatchObject({
    kind: "GenerationFinalized",
    receipt: { outcome: held.outcome },
  });
  expect(world.captureRootCheckpoint()).toEqual(checkpoint);

  // The other arrival order, starting cold, wins the identical single batch
  // and observes the same duplicate receipt without a second publication.
  const reverseWorld = WorldJournal.recover(root, structuredClone(original));
  const reverseFirst = await reviewSettlementHold(
    reverseWorld,
    kit,
    policy,
    [edge[1], edge[0]],
    demand,
    commandId,
    signal,
  );
  const reverseDuplicate = await reviewSettlementHold(
    reverseWorld,
    kit,
    policy,
    edge,
    demand,
    commandId,
    signal,
  );
  assert(reverseFirst.kind === "Review" && reverseDuplicate.kind === "Review");
  expect(reverseFirst).toEqual(front);
  expect(await reserveReviewedSettlement(reverseWorld, reverseFirst, signal)).toEqual(held);
  expect(await reserveReviewedSettlement(reverseWorld, reverseDuplicate, signal)).toEqual(
    reverseReceipt,
  );
  expect(reverseWorld.captureRootCheckpoint()).toEqual(checkpoint);
  const rawBatch = world.batchAtRevision(after.head.revision);
  assert(rawBatch);
  expect(rawBatch.events[0]?.kind).toBe("Constraint.Append");
  expect(rawBatch.events.slice(1).every((e) => e.kind === "Reservation.Claim")).toBe(true);
  // The stable shared edge is an exclusive logical resource, not an entity
  // or render binding representing a finished building or road.
  expect(after.view.entity(front.edge)).toBeUndefined();
  expect(after.view.asset(front.edge)).toBeUndefined();
  const copy = WorldJournal.recover(root, structuredClone(checkpoint));
  const read = await readRegionalReservation(copy, front.edge, kit.metadata);
  assert(read?.kind === "ReservedNotBuilt");
  expect(read).toEqual(await readRegionalReservation(world, front.edge, kit.metadata));
  expect(read.claims.length).toBeGreaterThan(1);
  expect(copy.read().occupancy(siteFrame, 20).assets).toEqual([carrier]);
  expect((await restoreSite(copy, undefined, kit)).plan.placed).toHaveLength(0);
  const measurement = read.proof.choice as { footprintStations: number };
  const occupied = read.claims.reduce(
    (n, { bounds }) => n + (bounds.max[0] - bounds.min[0]) * (bounds.max[1] - bounds.min[1]),
    0,
  );
  expect(occupied / pitch ** 2).toBe(measurement.footprintStations);
  if (process.env.SCENURGY_REPORT_SETTLEMENT === "1")
    console.log("regional hold", {
      rectangles: read.claims.length,
      occupied,
      stations: measurement.footprintStations,
      eventBytes: new TextEncoder().encode(JSON.stringify(rawBatch)).length,
    });

  // Control for the actual union operation: no box is filled through a hole.
  const gap = latticeFootprint(
    [
      [2, -1],
      [0, -1],
      [0, -1],
      [2, 0],
    ],
    pitch,
  );
  expect(gap).toEqual([
    { min: [0, -4.125], max: [4.125, 0] },
    { min: [8.25, -4.125], max: [12.375, 4.125] },
  ]);

  // Commit a different, independently witnessed hold in the same physical
  // frame. Its small rectangle intersects a candidate cell without sharing
  // the candidate's ID or depending on the proposed roadway/profile.
  const occupiedWorld = WorldJournal.recover(root, structuredClone(original));
  const beforeOther = await reviewSettlementHold(
    occupiedWorld,
    kit,
    policy,
    edge,
    demand,
    id("before-other"),
    signal,
  );
  assert(beforeOther.kind === "Review");
  const first = read.claims[0];
  assert(first);
  const [x, z] = first.bounds.min;
  const small: PlanarBounds = { min: [x, z], max: [x + 0.125, z + 0.125] };
  async function surveyColumns(
    other: WorldJournal,
    localId: string,
    independentEdge: RegionalClaimMaterial["edge"],
    rectangles: readonly PlanarBounds[],
  ) {
    const before = other.snapshot();
    const authority = siteAuthority(before.head, kit);
    const from = before.view.asset(carrierOwner);
    assert(from);
    const envelope: PlanarBounds = {
      min: [
        Math.min(...rectangles.map((r) => r.min[0])),
        Math.min(...rectangles.map((r) => r.min[1])),
      ],
      max: [
        Math.max(...rectangles.map((r) => r.max[0])),
        Math.max(...rectangles.map((r) => r.max[1])),
      ],
    };
    const stations = rectangles.map(
      ({ min: [rx, rz] }) => [Math.floor(rx / pitch), Math.floor(rz / pitch)] as const,
    );
    const claim = await measuredRegionalClaim(before, authority, id(localId), {
      owner: carrierOwner,
      ownerType: siteRoot,
      carrierRecipe: from.recipe.digest,
      frame: siteFrame,
      partition: "independent-hold/v1",
      edge: independentEdge,
      envelope,
      rectangles,
      evidence: { kind: "IndependentSurveyedColumns", stations },
    });
    const reviewed = await new GenerationGateway(kit.metadata, authority).admit(claim.draft);
    assert(reviewed.kind === "Admitted");
    const independent = await siteGeneration(other, undefined, {
      installation: kit,
      compose: (base) =>
        withMeasuredRegionalClaim(base, claim, reviewed.hash, async (snapshot) => {
          const restored = await restoreSite(other, undefined, kit);
          const field = planSiteFrontier(restored.request, restored.plan, kit.stock, kit);
          if (
            field.kind !== "Planned" ||
            snapshot.view.asset(carrierOwner)?.recipe.digest !== from.recipe.digest
          )
            return false;
          return stations.every(([cx, cz]) => {
            const land = field.sample(cx, cz);
            return !land.water && !land.road && !land.excluded && Number.isFinite(land.y);
          });
        }),
    });
    const placed = await independent.handle(claim.draft, signal, {
      ...claim.expected,
      hash: reviewed.hash,
    });
    assert(placed.kind === "Committed", JSON.stringify(placed));
    return claim.plan.id;
  }
  const independentEdge = await surveyColumns(
    occupiedWorld,
    "independent-box",
    [1, -70_000, 61_500],
    [small],
  );
  const unchanged = occupiedWorld.captureRootCheckpoint();
  await expect(reserveReviewedSettlement(occupiedWorld, beforeOther, signal)).resolves.toEqual({
    kind: "Unresolved",
    reason: "Stale",
  });
  const collision = await reviewSettlementHold(
    occupiedWorld,
    kit,
    policy,
    edge,
    demand,
    id("blocked"),
    signal,
  );
  assert(collision.kind === "Review", JSON.stringify(collision));
  expect(collision.edge).toBe(front.edge);
  expect(independentEdge).not.toBe(collision.edge);
  await expect(reserveReviewedSettlement(occupiedWorld, collision, signal)).resolves.toEqual({
    kind: "Unresolved",
    reason: "RejectedAssignment",
  });
  expect(occupiedWorld.read().reservation(collision.edge)).toBeUndefined();
  const refused = occupiedWorld.captureRootCheckpoint();
  expect(refused.batches).toEqual(unchanged.batches);
  expect(refused.head.revision).toBe(unchanged.head.revision);
  expect(refused.head.nextSequence).toBe(unchanged.head.nextSequence);
  expect(refused.receipts.at(-1)).toMatchObject({
    kind: "Cancelled",
    outcome: { commandId: id("blocked") },
  });
  const blockedCopy = WorldJournal.recover(root, structuredClone(refused));
  expect(blockedCopy.captureRootCheckpoint()).toEqual(refused);

  // Unknown rather than clear when another independent claimant consumes more
  // than the frame-wide proof can completely enumerate. All 100 disjoint
  // dry columns enter through the ordinary writer, never by editing a save.
  const bounded = WorldJournal.recover(root, structuredClone(original));
  for (const group of [0, 1] as const) {
    const rx = (-50_000 + group * 2) * pitch;
    const boxes = Array.from({ length: 50 }, (_, i): PlanarBounds => {
      const rz = (51_500 + i * 2) * pitch;
      return { min: [rx, rz], max: [rx + 0.125, rz + 0.125] };
    });
    const prior = await surveyColumns(
      bounded,
      ["unrelated-inventory", group].join("-"),
      [1, -50_000 + group, 51_500],
      boxes,
    );
    for (let i = 0; i < 50; i++) {
      const row = bounded
        .read()
        .reservation(i === 0 ? prior : parseDurableId([prior, i].join(":"), ""));
      expect(row?.bounds).toEqual(boxes[i]);
    }
  }
  expect(bounded.read().asset(carrierOwner)).toEqual(carrier);
  expect(() => bounded.read().occupancy(siteFrame, 100)).toThrow(WorldFault);
  expect(() => bounded.read().occupancy(siteFrame, 100)).toThrow(
    /Reservation survey exceeds budget/,
  );
  const boundedBefore = bounded.captureRootCheckpoint();
  await expect(
    reviewSettlementHold(bounded, kit, policy, edge, demand, id("unknown"), signal),
  ).resolves.toEqual({ kind: "Unresolved", reason: "IncompleteContext" });
  expect(bounded.read().reservation(front.edge)).toBeUndefined();
  expect(bounded.captureRootCheckpoint()).toEqual(boundedBefore);

  // A valid decimal pitch remains on the lattice even at a signed frontier.
  expect(latticeBounds([-1_183_872, 999_999], [-1_183_871, 1_000_000], 4.1)).toEqual({
    min: [-4_853_875.2, 4_099_995.9],
    max: [-4_853_871.1, 4_100_000],
  });
}, 35_000);
