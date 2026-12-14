import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { PhysicsMotionType } from "@babylonjs/core/Physics/v2/IPhysicsEnginePlugin";
import { PhysicsBody } from "@babylonjs/core/Physics/v2/physicsBody";
import { assert, expect, it } from "vitest";
import { validatePreparedAsset } from "@scenurgy/asset-sdk";
import { parseDurableId, parseWorldSeed, type Vec3 } from "@scenurgy/contracts";
import type { Cell } from "@scenurgy/settlement-pack";
import { frontierSide, planSiteFrontier } from "@scenurgy/settlement-pack/frontier";
import {
  regionalSettlementCapability,
  siteDiscoveryPartition,
} from "@scenurgy/settlement-pack/regional-discovery";
import {
  restoreSite,
  siteDraft,
  siteFrame,
  siteGeneration,
  type SiteInstallation,
} from "@scenurgy/settlement-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal, type AssetBinding } from "@scenurgy/world";
import { installPinnedSiteProviders } from "../../../apps/client/composition/site-installation";
import {
  measuredChoiceHoldSitePack,
  reserveReviewedSettlement,
  reviewSettlementHold,
  reviewSelectedSettlementHold,
  settlementHoldSitePack,
} from "../../../apps/client/composition/settlement-hold";
import { nativeStandardPins } from "../../../apps/client/composition/site/native-connect.edition";
import { nativeConnectSitePack } from "../../../apps/client/composition/transport/native-connect-contract";
import {
  readRegionalThroughSeam,
  regionalFrontageSitePack,
  restoreRegionalFrontage,
  reviewRegionalFrontage,
  submitRegionalFrontage,
} from "../../../apps/client/composition/site/regional-frontage";
import {
  readNeighborRoadGrants,
  regionalNeighborGrantSitePack,
  reviewNeighborRoadGrant,
} from "../../../apps/client/composition/site/regional-neighbor-grants";
import { pairedRegionalScope } from "../../../apps/client/composition/site/regional-selection";
import type { RegionalRoadHalf } from "../../../apps/client/composition/site/regional-seam";
import {
  readRegionalSplitPair,
  readIndependentlyGrantedRoadPair,
  reviewIndependentlyGrantedRoad,
  regionalSplitFrontageSitePack,
  reviewRegionalSplitFrontage,
} from "../../../apps/client/composition/site/regional-split-frontage";
import { regionalThroughSeamSitePack } from "../../../apps/client/composition/site/regional-seam";
import {
  selectRegionalSettlement,
  type RegionalSelectionPolicy,
} from "../../../apps/client/composition/site/regional-selection";
import { ComputePool, defaultComputePoolLimits } from "../../../apps/client/compute/compute-pool";
import { workerRoadSeats } from "../../../apps/client/compute/road-seats";
import { isRoadSeatWork } from "../../../apps/client/compute/road-seats/wire";
import { executeRoadSeatWork } from "../../../apps/client/compute/road-seats/worker";
import { openFrontierReader } from "../../../apps/client/compute/site";
import { isSiteJob } from "../../../apps/client/compute/site/wire";
import { executeSiteWork } from "../../../apps/client/compute/site/worker";
import { fingerprint } from "../../../apps/client/rendering/site/display-hash";
import { bakeSiteShape } from "../../../apps/client/rendering/site/native-ground";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { native } from "../physics/static-contact-scene";

const id = (local: string) => parseDurableId("regionseam-test:" + local, "");

/** Two normal wire kernels with actual detached send/receive. Only the
 * Worker scheduling boundary is local; no page or seat is fabricated.
 * @param telemetry - Common tracing. @param kit - Exact Worker kit.
 * @param workers - Normal configured limit. @param denySeat - Fault one result only. */
function scenePool(telemetry: Telemetry, kit: SiteInstallation, workers: 1 | 2, denySeat = false) {
  let count = 0,
    peakSeats = 0,
    runningSeats = 0,
    dropped = false;
  const seats = new Set<number>(),
    site = new Set<number>();
  const seatPackets: number[] = [],
    pagePackets: number[] = [];
  const pool = new ComputePool(
    () => {
      const slot = count++;
      let out: (data: unknown) => void = () => {};
      let active: AbortController | undefined;
      return {
        listen(receive) {
          out = receive;
        },
        dispose() {
          active?.abort();
        },
        send(command, moves) {
          if (command.kind === "compute.cancel") {
            active?.abort();
            return;
          }
          const abort = new AbortController();
          active = abort;
          const work: unknown = structuredClone(command.input, { transfer: [...moves] });
          expect(moves.every((b) => b.byteLength === 0)).toBe(true);
          const report = (reply: unknown, output: ArrayBuffer[]) => {
            out({
              kind: "compute.completed",
              version: 1,
              id: command.id,
              output: structuredClone(reply, { transfer: output }),
            });
          };
          const fail = () => {
            out({ kind: "compute.failed", version: 1, id: command.id });
          };
          if (isSiteJob(work)) {
            site.add(slot);
            void executeSiteWork(work, telemetry, abort.signal, kit).then(
              ({ output, transfer }) => {
                pagePackets.push(transfer.reduce((sum, buffer) => sum + buffer.byteLength, 0));
                report(output, transfer);
              },
              fail,
            );
          } else if (isRoadSeatWork(work)) {
            seats.add(slot);
            seatPackets.push(work.packet.byteLength);
            peakSeats = Math.max(peakSeats, ++runningSeats);
            void executeRoadSeatWork(work, telemetry, abort.signal).then(
              (reply) => {
                --runningSeats;
                if (denySeat && !dropped) {
                  dropped = true;
                  report({ ...reply, rows: [[null]] }, []);
                } else report(reply, []);
              },
              () => {
                --runningSeats;
                fail();
              },
            );
          } else fail();
        },
      };
    },
    { ...defaultComputePoolLimits, workers },
  );
  return {
    pool,
    seats,
    site,
    seatPackets,
    pagePackets,
    peak: () => peakSeats,
    denied: () => dropped,
  };
}

/**
 * Real indexed far pavement and two distinct signed Terrain pages. Use the
 * same Babylon/Havok API that Player consumes, at different local anchors.
 */
it("publishes one measured common road seam, meets in both neighboring frames and reopens cold", async () => {
  const signal = new AbortController().signal;
  const kit = await installPinnedSiteProviders(nativeStandardPins, [
    settlementHoldSitePack,
    measuredChoiceHoldSitePack,
    nativeConnectSitePack,
    regionalFrontageSitePack,
    regionalThroughSeamSitePack,
  ]);
  const root = {
    world: id("unpainted"),
    timeline: id("director"),
    seed: parseWorldSeed(771281),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
    catalog: kit.metadata.lock,
  };
  const world = new WorldJournal(root);
  const normal = await siteGeneration(world, undefined, { installation: kit });
  const started = await normal.handle(
    siteDraft(root, {
      size: 24,
      cellSize: 4,
      relief: 0,
      vegetation: 0,
      lakes: 0,
      rivers: 0,
      style: { hue: 51, period: 0.33, richness: 0.46 },
      features: [],
      samples: [],
      items: [],
      links: [],
      courses: [],
    }),
    signal,
  );
  assert(started.kind === "Committed");
  const [terrain] = world.read().occupancy(siteFrame, 4).assets;
  assert(terrain);
  const policy: RegionalSelectionPolicy = {
    discovery: {
      world: root.world,
      frame: siteFrame,
      seed: root.seed,
      catalog: root.catalog,
      capability: regionalSettlementCapability,
      partition: siteDiscoveryPartition,
      mode: "discover",
      regions: { min: [-120_000, -120_000], end: [120_000, 120_000] },
      blocked: [],
      maxPages: 4,
      maxSamples: 1024,
      maxBytes: 3 * 1024 * 1024,
    },
    demand: { type: "built:Housing", count: [2, 2], floors: [1, 2] },
    pavementWidthMm: 2000,
  };
  const telemetry = new Telemetry("test.regional-through-seam", false);
  const span = telemetry.start("adjacent.region.reads");
  const one = scenePool(telemetry, kit, 1);
  const two = scenePool(telemetry, kit, 2);
  const broken = scenePool(telemetry, kit, 2, true);
  const services = (lane: typeof one) => ({
    pool: { prepareAfterAdmission: lane.pool },
    telemetry,
    trace: telemetry.inject(span),
    prepareThroughSeats: workerRoadSeats(lane.pool, telemetry, telemetry.inject(span), true),
  });
  try {
    const original = world.captureRootCheckpoint();
    const lower: Cell = [-91_001, 54_000];
    const south = await selectRegionalSettlement(world, kit, policy, lower, services(one), signal);
    assert(south.kind === "Qualified", JSON.stringify(south));
    const other =
      south.edge.upper[0] === lower[0] && south.edge.upper[1] === lower[1]
        ? south.edge.lower
        : south.edge.upper;
    const north = await selectRegionalSettlement(
      WorldJournal.recover(root, structuredClone(original)),
      kit,
      policy,
      other,
      services(two),
      signal,
    );
    expect(north).toEqual(south);
    const review = await reviewSelectedSettlementHold(world, south, id("reserve"), signal);
    assert(review.kind === "Review", JSON.stringify(review));
    const held = await reserveReviewedSettlement(world, review, signal);
    assert(held.kind === "Committed");
    const savedHold = world.captureRootCheckpoint();
    expect(world.read().asset(terrain.owner)).toBe(terrain);

    // An unusable portable preparation is not a reason to invent a flat side.
    const denied = await reviewRegionalFrontage(
      world,
      kit,
      review.edge,
      2000,
      id("bad-neighbor"),
      services(broken),
      signal,
    );
    expect(denied).toEqual({ kind: "Unresolved", reason: "IncompleteContext" });
    expect(broken.denied()).toBe(true);
    expect(world.captureRootCheckpoint()).toEqual(savedHold);

    const reviewed = await reviewRegionalFrontage(
      world,
      kit,
      review.edge,
      2000,
      id("join"),
      services(one),
      signal,
    );
    assert(reviewed.kind === "Review", JSON.stringify(reviewed));
    const accepted = await submitRegionalFrontage(world, reviewed, signal);
    assert(accepted.kind === "Committed", JSON.stringify(accepted));
    const published = world.captureRootCheckpoint();
    expect(published.head.revision).toBe(3);
    expect(published.batches.at(-1)?.events.map((e) => e.kind)).toEqual([
      "Reservation.Use",
      "Entity.Genesis",
      "Asset.Bind",
      "Constraint.Append",
    ]);
    const reopened = await restoreRegionalFrontage(
      world,
      kit,
      reviewed.owner,
      services(one),
      signal,
    );
    assert(reopened?.seam && reopened.levels);
    const cut = reopened.seam;
    const [near, far] = reopened.levels;
    assert(near && far);
    expect(cut.sides.map((p) => p.pavement.map((g) => g.level))).toEqual([
      [0, 2],
      [0, 2],
    ]);
    expect(Math.hypot(cut.originMm[0], cut.originMm[2]) / 1000).toBeGreaterThan(6_000_000);
    expect(cut.sides[0].page).not.toEqual(cut.sides[1].page);
    expect(cut.sides.map((p) => p.direction)).toEqual([1, -1]);
    expect(cut.sides[0].originalTerrain).not.toBe(cut.sides[1].originalTerrain);
    expect(cut.clearMm).toEqual({ width: 2000, height: 2000, collar: 1000 });
    const shape = validatePreparedAsset(reopened.asset.recipe).construction;
    expect(shape.attachments.map((p) => p.id)).toEqual([
      "frontage",
      "through-lower",
      "through-upper",
    ]);
    expect(shape.lods.map((level) => level.ports)).toEqual([
      ["frontage", "through-lower", "through-upper"],
      ["frontage", "through-lower", "through-upper"],
    ]);
    expect(reopened.witness.data.seam).toEqual(cut);

    const cold = WorldJournal.recover(root, structuredClone(published));
    const warm = [];
    for (const { region, nativeMm } of cut.sides) {
      const loaded = await readRegionalThroughSeam(
        world,
        kit,
        reviewed.owner,
        region,
        nativeMm,
        services(one),
        signal,
      );
      assert(loaded);
      warm.push(loaded);
      expect(loaded.worldMm).toEqual(cut.originMm);
      expect(loaded.seam).toBe(cut.shared);
      expect(loaded.owner).toBe(reviewed.owner);
      expect(loaded.carrier).toBe(terrain.owner);
      expect(loaded.commitment).toBe(reopened.witness.digest);
      expect(loaded.port.pose.position[1]).toBe(0.125);
      const [, yaw, , scalar] = loaded.port.pose.rotation;
      expect(2 * yaw * scalar).toBeCloseTo(cut.edge.axis === 0 ? loaded.direction : 0, 10);
      expect(1 - 2 * yaw ** 2).toBeCloseTo(cut.edge.axis === 1 ? loaded.direction : 0, 10);
      const [x, y, z] = loaded.port.pose.position;
      expect([1000 * x + nativeMm[0], 1000 * y, 1000 * z + nativeMm[1]]).toEqual(cut.originMm);
    }
    expect(warm[0]?.port.pose.position).not.toEqual(warm[1]?.port.pose.position);
    for (const side of [...warm].reverse()) {
      const loaded = await readRegionalThroughSeam(
        cold,
        kit,
        reviewed.owner,
        side.region,
        side.localOrigin,
        services(two),
        signal,
      );
      expect(loaded).toEqual(side);
    }

    const examined = two.pagePackets.length;
    await expect(
      readRegionalThroughSeam(
        cold,
        kit,
        reviewed.owner,
        [0, 0],
        cut.sides[0].nativeMm,
        services(two),
        signal,
      ),
    ).resolves.toBeUndefined();
    await expect(
      readRegionalThroughSeam(
        cold,
        kit,
        reviewed.owner,
        cut.sides[0].region,
        [0, 0],
        services(two),
        signal,
      ),
    ).resolves.toBeUndefined();
    expect(two.pagePackets).toHaveLength(examined);

    const signed = await restoreSite(cold, undefined, kit);
    const source = planSiteFrontier(signed.request, signed.plan, kit.stock, kit);
    assert(source.kind === "Planned");
    const read = await openFrontierReader(
      services(two).pool,
      signed.request,
      source,
      telemetry,
      telemetry.inject(span),
      root.catalog,
    );
    const [roadContact] = reopened.contacts;
    assert(roadContact);
    const axis = cut.edge.axis === 0 ? 0 : 2;
    const across = axis === 0 ? 2 : 0;
    for (const side of warm) {
      const { geometry } = await read(side.page, signal);
      assert(geometry);
      expect(await fingerprint(geometry)).toBe(side.terrain);
      const extracted = await readSiteSurfaces(
        geometry,
        { placed: [], size: frontierSide, cellSize: source.plan.cellSize },
        signal,
      );
      const ground = extracted?.contacts[0];
      assert(ground);
      await native((scene, engine) => {
        const [x, y, z] = side.port.pose.position;
        const bodies = [
          { contact: ground, at: [0, 0, 0] as Vec3 },
          { contact: roadContact, at: [x, 0, z] as Vec3 },
        ].map(({ contact, at }) => {
          const bodyShape = bakeSiteShape(scene, { ...contact, owner: null });
          const node = new TransformNode("actual signed seam", scene);
          node.position.set(...at);
          const body = new PhysicsBody(node, PhysicsMotionType.STATIC, false, scene);
          body.shape = bodyShape;
          return { body, node, bodyShape };
        });
        try {
          for (const [n, tangent] of [
            [0.12, 0],
            [0.18, 0],
            [0.15, 1.15],
          ] as const) {
            const p = [x, y + 1, z] as [number, number, number];
            p[axis] -= side.direction * n; // only sample the owned half
            p[across] += tangent;
            const hit = engine.raycast(new Vector3(...p), new Vector3(p[0], -0.5, p[2]));
            expect(hit.hasHit).toBe(true);
            expect(hit.body).toBe(bodies[tangent ? 0 : 1]?.body);
            expect(hit.hitPointWorld.y).toBeCloseTo(tangent ? 0 : 0.125, 5);
          }
        } finally {
          for (const { body, node, bodyShape } of bodies) {
            body.dispose();
            bodyShape.dispose();
            node.dispose();
          }
        }
        return Promise.resolve();
      });
    }
    expect(cold.captureRootCheckpoint()).toEqual(published);
    expect(world.captureRootCheckpoint()).toEqual(published);
    expect(one.site).toEqual(new Set([0]));
    expect(two.site).toEqual(new Set([0]));
    expect(one.seats).toEqual(new Set([0]));
    expect(two.seats).toEqual(new Set([0, 1]));
    expect(one.peak()).toBe(1);
    expect(two.peak()).toBe(2);
    expect(Math.max(...two.seatPackets)).toBeLessThan(8192);
    if (process.env.SCENURGY_REPORT_SETTLEMENT === "1")
      console.log("regional through seam", {
        worldMm: cut.originMm,
        incidence: cut.sides.map((p) => p.page),
        relative: warm.map((s) => s.port.pose.position),
        workerSeats: two.seatPackets,
        largestPageTransfer: Math.max(...two.pagePackets),
      });
  } finally {
    for (const { pool } of [one, two, broken]) pool.dispose();
    telemetry.finish(span, "ok");
  }
}, 30_000);

it("joins two separately reviewed native owners at a far cut without reusing a through port", async () => {
  const signal = new AbortController().signal;
  const kit = await installPinnedSiteProviders(nativeStandardPins, [
    settlementHoldSitePack,
    nativeConnectSitePack,
    regionalFrontageSitePack,
    regionalThroughSeamSitePack,
    regionalSplitFrontageSitePack,
  ]);
  const root = {
    world: id("two-independent-edges"),
    timeline: id("director"),
    seed: parseWorldSeed(771281),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
    catalog: kit.metadata.lock,
  };
  const world = new WorldJournal(root);
  const handler = await siteGeneration(world, undefined, { installation: kit });
  const start = await handler.handle(
    siteDraft(root, {
      size: 24,
      cellSize: 4,
      relief: 0,
      vegetation: 0,
      lakes: 0,
      rivers: 0,
      style: { hue: 78, period: 0.52, richness: 0.38 },
      features: [],
      samples: [],
      items: [],
      links: [],
      courses: [],
    }),
    signal,
  );
  assert(start.kind === "Committed");
  const policy: RegionalSelectionPolicy["discovery"] = {
    world: root.world,
    frame: siteFrame,
    seed: root.seed,
    catalog: root.catalog,
    capability: regionalSettlementCapability,
    partition: siteDiscoveryPartition,
    mode: "discover",
    regions: { min: [-120_000, -120_000], end: [120_000, 120_000] },
    blocked: [],
    maxPages: 4,
    maxSamples: 512,
    maxBytes: 2_400_000,
  };
  const reviewed = await reviewSettlementHold(
    world,
    kit,
    policy,
    [
      [-91_001, 54_000],
      [-91_000, 54_000],
    ],
    { type: "built:Housing", count: [2, 2], floors: [1, 2] },
    id("reserve-pair"),
    signal,
  );
  assert(reviewed.kind === "Review", JSON.stringify(reviewed));
  const held = await reserveReviewedSettlement(world, reviewed, signal);
  assert(held.kind === "Committed");
  const saved = world.captureRootCheckpoint();
  const telemetry = new Telemetry("test.regional-two-owners", false);
  const span = telemetry.start("regional.cut");
  const one = scenePool(telemetry, kit, 1);
  const two = scenePool(telemetry, kit, 2);
  const negative = scenePool(telemetry, kit, 1);
  const services = (lane: typeof one) => ({
    pool: { prepareAfterAdmission: lane.pool },
    telemetry,
    trace: telemetry.inject(span),
    prepareThroughSeats: workerRoadSeats(lane.pool, telemetry, telemetry.inject(span), true),
  });
  try {
    // The source compatible with old through readback spans both sides. It
    // must not receive a second strip or even incur more terrain jobs.
    const through = WorldJournal.recover(root, structuredClone(saved));
    const entire = await reviewRegionalFrontage(
      through,
      kit,
      reviewed.edge,
      2000,
      id("old-continuous"),
      services(negative),
      signal,
    );
    assert(entire.kind === "Review", JSON.stringify(entire));
    const body = await submitRegionalFrontage(through, entire, signal);
    assert(body.kind === "Committed");
    const old = through.captureRootCheckpoint();
    const counted = negative.pagePackets.length;
    await expect(
      reviewRegionalSplitFrontage(
        through,
        kit,
        reviewed.edge,
        "upper",
        2000,
        id("overlapping-request"),
        services(negative),
        signal,
      ),
    ).resolves.toEqual({ kind: "Unresolved", reason: "RejectedAssignment" });
    expect(negative.pagePackets).toHaveLength(counted);
    expect(through.captureRootCheckpoint()).toEqual(old);

    const execute = async (lane: typeof one, first: RegionalRoadHalf) => {
      const live = WorldJournal.recover(root, structuredClone(saved));
      const immutable = live.read().occupancy(siteFrame, 20);
      const other = first === "lower" ? "upper" : "lower";
      let prior: AssetBinding | undefined;
      const superseded = await reviewRegionalSplitFrontage(
        live,
        kit,
        reviewed.edge,
        other,
        2000,
        id("concurrent-" + other),
        services(lane),
        signal,
      );
      assert(superseded.kind === "Review", JSON.stringify(superseded));
      for (const side of [first, other] as const) {
        const before = live.captureRootCheckpoint();
        const command = await reviewRegionalSplitFrontage(
          live,
          kit,
          reviewed.edge,
          side,
          2000,
          id("publish-" + side),
          services(lane),
          signal,
        );
        assert(command.kind === "Review", JSON.stringify(command));
        expect(live.captureRootCheckpoint()).toEqual(before);
        if (side === other) {
          await expect(submitRegionalFrontage(live, { ...command }, signal)).resolves.toEqual({
            kind: "Unresolved",
            reason: "Stale",
          });
        }
        const accepted = await submitRegionalFrontage(live, command, signal);
        assert(accepted.kind === "Committed", JSON.stringify(accepted));
        if (side === first) {
          prior = live.read().asset(command.owner);
          const reserved = live.captureRootCheckpoint();
          expect(
            await readRegionalSplitPair(live, kit, reviewed.edge, 2000, services(lane), signal),
          ).toBeUndefined();
          const checkedPages = lane.pagePackets.length;
          await expect(submitRegionalFrontage(live, superseded, signal)).resolves.toEqual({
            kind: "Unresolved",
            reason: "Stale",
          });
          await expect(
            reviewRegionalSplitFrontage(
              live,
              kit,
              reviewed.edge,
              other,
              2500,
              id("bad-width-" + other),
              services(lane),
              signal,
            ),
          ).resolves.toEqual({ kind: "Unresolved", reason: "RejectedAssignment" });
          expect(lane.pagePackets).toHaveLength(checkedPages);
          expect(live.captureRootCheckpoint()).toEqual(reserved);
        } else {
          assert(prior);
          expect(live.read().asset(prior.owner)).toBe(prior);
        }
      }
      expect(live.head().revision).toBe(4);
      for (const value of immutable.assets) expect(live.read().asset(value.owner)).toBe(value);
      for (const value of immutable.reservations)
        expect(live.read().reservation(value.id)).toBe(value);
      const checkpoint = live.captureRootCheckpoint();
      const recovered = WorldJournal.recover(root, structuredClone(checkpoint));
      const pair = await readRegionalSplitPair(
        recovered,
        kit,
        reviewed.edge,
        2000,
        services(lane),
        signal,
      );
      assert(pair, "two exact independent birth batches are required");
      expect(recovered.captureRootCheckpoint()).toEqual(checkpoint);
      expect(pair.lower.asset.owner).not.toBe(pair.upper.asset.owner);
      expect(pair.lower.used.obligation).toBe(reviewed.edge);
      expect(pair.upper.used.obligation).toBe(reviewed.edge);
      expect(pair.lower.used.bounds.max[pair.seam.edge.axis]).toBe(
        pair.upper.used.bounds.min[pair.seam.edge.axis],
      );
      expect(pair.seam.separatelyTerminated).toBe(true);
      expect(pair.seam.originMm[1]).toBe(125);
      expect(Math.hypot(pair.seam.originMm[0], pair.seam.originMm[2]) / 1000).toBeGreaterThan(
        6_000_000,
      );
      for (const [i, resident] of [pair.lower, pair.upper].entries()) {
        const port = validatePreparedAsset(resident.asset.recipe).construction.attachments[0];
        expect(port).toEqual(pair.seam.sides[i]?.port);
      }
      return pair;
    };
    const forward = await execute(one, "lower");
    const back = await execute(two, "upper");
    expect(forward.seam).toEqual(back.seam);
    expect(forward.lower.asset.owner).toBe(back.lower.asset.owner);
    expect(forward.upper.asset.owner).toBe(back.upper.asset.owner);
    expect(forward.lower.levels).toEqual(back.lower.levels);
    expect(forward.upper.levels).toEqual(back.upper.levels);
    expect(forward.lower.used.bounds).toEqual(back.lower.used.bounds);
    expect(forward.upper.used.bounds).toEqual(back.upper.used.bounds);
    expect(forward.lower.used.verifiedRevision).toBe(back.upper.used.verifiedRevision);
    expect(forward.upper.used.verifiedRevision).toBe(back.lower.used.verifiedRevision);
    expect(one.seats).toEqual(new Set([0]));
    expect(two.seats).toEqual(new Set([0, 1]));

    // A capsule-sized local seam sample hits one real native owner on
    // either side, never a fake one-owner replacement body.
    const axis = back.seam.edge.axis === 0 ? 0 : 2;
    await native((scene, physics) => {
      const actors = [back.lower, back.upper].map((asset) => {
        const [contact] = asset.contacts;
        assert(contact);
        const node = new TransformNode(asset.asset.owner, scene);
        const shape = bakeSiteShape(scene, { ...contact, owner: asset.asset.owner });
        const body = new PhysicsBody(node, PhysicsMotionType.STATIC, false, scene);
        body.shape = shape;
        return { node, shape, body };
      });
      try {
        for (const offset of [-0.18, -0.12, 0.12, 0.18]) {
          const p: [number, number, number] = [0, 1, 0];
          p[axis] = offset;
          const hit = physics.raycast(new Vector3(...p), new Vector3(p[0], -0.5, p[2]));
          expect(hit.body).toBe(actors[offset < 0 ? 0 : 1]?.body);
          expect(hit.hitPointWorld.y).toBeCloseTo(0.125, 5);
        }
      } finally {
        for (const { body, node, shape } of actors) {
          body.dispose();
          shape.dispose();
          node.dispose();
        }
      }
      return Promise.resolve();
    });
    if (process.env.SCENURGY_REPORT_SETTLEMENT === "1")
      console.log("two durable native owners", {
        seam: back.seam.originMm,
        lower: back.lower.used.bounds,
        upper: back.upper.used.bounds,
        transfer: [Math.max(...one.pagePackets), Math.max(...two.pagePackets)],
        seats: [...new Set(two.seatPackets)],
      });
  } finally {
    for (const { pool } of [one, two, negative]) pool.dispose();
    telemetry.finish(span, "ok");
  }
}, 35_000);

it("issues two separate sub-cell grant records at the same reconciled far terminal", async () => {
  const signal = new AbortController().signal;
  const kit = await installPinnedSiteProviders(nativeStandardPins, [
    settlementHoldSitePack,
    nativeConnectSitePack,
    regionalFrontageSitePack,
    regionalThroughSeamSitePack,
    regionalNeighborGrantSitePack,
  ]);
  const root = {
    world: id("independently-granted"),
    timeline: id("director"),
    seed: parseWorldSeed(771281),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
    catalog: kit.metadata.lock,
  };
  const sourceWorld = new WorldJournal(root);
  const handler = await siteGeneration(sourceWorld, undefined, { installation: kit });
  const initial = await handler.handle(
    siteDraft(root, {
      size: 24,
      cellSize: 4,
      relief: 0,
      vegetation: 0,
      lakes: 0,
      rivers: 0,
      style: { hue: 104, period: 0.64, richness: 0.21 },
      features: [],
      samples: [],
      items: [],
      links: [],
      courses: [],
    }),
    signal,
  );
  assert(initial.kind === "Committed");
  const initialSave = sourceWorld.captureRootCheckpoint();
  const policy: RegionalSelectionPolicy = {
    discovery: {
      world: root.world,
      frame: siteFrame,
      seed: root.seed,
      catalog: root.catalog,
      capability: regionalSettlementCapability,
      partition: siteDiscoveryPartition,
      mode: "discover",
      regions: { min: [-120_000, -120_000], end: [120_000, 120_000] },
      blocked: [],
      maxPages: 4,
      maxSamples: 1024,
      maxBytes: 2_400_000,
    },
    demand: { type: "built:Housing", count: [2, 2], floors: [1, 2] },
    pavementWidthMm: 2000,
  };
  const originalRegion: Cell = [-91_001, 54_000];
  const chosen = await pairedRegionalScope(
    policy.discovery,
    policy.discovery,
    originalRegion,
    signal,
  );
  assert(chosen.kind === "Scoped");
  const [lowerRegion, upperRegion] = [chosen.edge.lower, chosen.edge.upper];
  const telemetry = new Telemetry("test.regional-independent-grants", false);
  const span = telemetry.start("two.authority.scopes");
  const one = scenePool(telemetry, kit, 1);
  const two = scenePool(telemetry, kit, 2);
  const services = (lane: typeof one) => ({
    pool: { prepareAfterAdmission: lane.pool },
    telemetry,
    trace: telemetry.inject(span),
    prepareThroughSeats: workerRoadSeats(lane.pool, telemetry, telemetry.inject(span), true),
  });
  try {
    const execute = async (lane: typeof one, reverse: boolean) => {
      const live = WorldJournal.recover(root, structuredClone(initialSave));
      const captured = live.read().occupancy(siteFrame, 10);
      const [a, b] = reverse ? [upperRegion, lowerRegion] : [lowerRegion, upperRegion];
      const ticket = (region: Cell, name: string) =>
        reviewNeighborRoadGrant(live, kit, policy, region, id(name), services(lane), signal);
      const first = await ticket(a, reverse ? "grant-upper" : "grant-lower");
      assert(first.kind === "Review", JSON.stringify(first));
      expect(live.captureRootCheckpoint()).toEqual(initialSave);
      const oneGrant = await reserveReviewedSettlement(live, first, signal);
      assert(oneGrant.kind === "Committed", JSON.stringify(oneGrant));
      const oneCheckpoint = live.captureRootCheckpoint();
      expect(live.read().reservation(first.edge)).toBeTruthy();
      expect(live.read().asset(first.edge)).toBeUndefined();
      const pagesBeforeMate = lane.pagePackets.length;
      await expect(
        reviewIndependentlyGrantedRoad(
          live,
          kit,
          policy,
          a,
          id("premature-native"),
          services(lane),
          signal,
        ),
      ).resolves.toEqual({ kind: "Unresolved", reason: "IncompleteContext" });
      expect(lane.pagePackets).toHaveLength(pagesBeforeMate);
      if (!reverse) {
        // Old zero-granularity issuance consumes the whole station at the
        // border. The actual first new record makes it a real overlap, not
        // a guessed conflict from a mesh bounding box.
        const coarse = await reviewSettlementHold(
          live,
          kit,
          policy.discovery,
          [lowerRegion, upperRegion],
          policy.demand,
          id("unrelated-whole-cell"),
          signal,
        );
        assert(coarse.kind === "Review", JSON.stringify(coarse));
        expect(coarse.edge).not.toEqual(first.edge);
        await expect(reserveReviewedSettlement(live, coarse, signal)).resolves.toMatchObject({
          kind: "Unresolved",
          reason: "RejectedAssignment",
        });
        expect(live.captureRootCheckpoint().batches).toEqual(oneCheckpoint.batches);
        await expect(
          reviewNeighborRoadGrant(
            live,
            kit,
            { ...policy, pavementWidthMm: 2500 },
            b,
            id("mismatched-grant"),
            services(lane),
            signal,
          ),
        ).resolves.toEqual({
          kind: "Unresolved",
          reason: "RejectedAssignment",
        });
        expect(live.read().occupancy(siteFrame, 10).reservations).toHaveLength(1);
      }
      const second = await ticket(b, reverse ? "grant-lower" : "grant-upper");
      assert(second.kind === "Review", JSON.stringify(second));
      expect(second.edge).not.toEqual(first.edge);
      await expect(reserveReviewedSettlement(live, { ...second }, signal)).resolves.toEqual({
        kind: "Unresolved",
        reason: "Stale",
      });
      const twoGrants = await reserveReviewedSettlement(live, second, signal);
      assert(twoGrants.kind === "Committed", JSON.stringify(twoGrants));
      expect(live.head().revision).toBe(3);
      expect(live.read().occupancy(siteFrame, 10).assets).toEqual(captured.assets);
      const archive = live.captureRootCheckpoint();
      expect(archive.batches.slice(1).map(({ events }) => events.map((e) => e.kind))).toEqual([
        ["Constraint.Append", "Reservation.Claim"],
        ["Constraint.Append", "Reservation.Claim"],
      ]);
      const cold = WorldJournal.recover(root, structuredClone(archive));
      const verified = await readNeighborRoadGrants(cold, kit, policy, b, services(lane), signal);
      assert(verified);
      expect(cold.captureRootCheckpoint()).toEqual(archive);
      const firstClaim = verified.lower.claims[0],
        secondClaim = verified.upper.claims[0];
      assert(firstClaim && secondClaim);
      expect(firstClaim.obligation).not.toEqual(secondClaim.obligation);
      expect(firstClaim.bounds.max[chosen.edge.axis]).toBe(
        secondClaim.bounds.min[chosen.edge.axis],
      );
      expect(verified.seam.originMm[chosen.edge.axis === 0 ? 0 : 2]).toBe(
        1000 * firstClaim.bounds.max[chosen.edge.axis],
      );
      expect(verified.seam.separatelyTerminated).toBe(true);
      expect(verified.stationReads).toBe(1024);
      expect(verified.bytes).toBeLessThan(50_000);
      // A separately committed permit is still only vacant reserved
      // ground. Each physical author must consume *its own* distinct permit.
      for (const [i, region] of [a, b].entries()) {
        const road = await reviewIndependentlyGrantedRoad(
          live,
          kit,
          policy,
          region,
          id("native-granted:" + region.join(".")),
          services(lane),
          signal,
        );
        assert(road.kind === "Review", JSON.stringify(road));
        const prior = live.read().occupancy(siteFrame, 10).assets;
        const applied = await submitRegionalFrontage(live, road, signal);
        assert(applied.kind === "Committed", JSON.stringify(applied));
        const use = live.read().reservationUse(road.owner);
        assert(use);
        expect(use.obligation).toBe(i === 0 ? first.edge : second.edge);
        for (const binding of prior) expect(live.read().asset(binding.owner)).toBe(binding);
      }
      for (const claim of [firstClaim, secondClaim])
        expect(live.read().reservation(claim.id)).toEqual(claim);
      const afterRoads = live.captureRootCheckpoint();
      expect(afterRoads.head.revision).toBe(5);
      const restored = WorldJournal.recover(root, structuredClone(afterRoads));
      const native = await readIndependentlyGrantedRoadPair(
        restored,
        kit,
        policy,
        b,
        services(lane),
        signal,
      );
      assert(native);
      expect(native.lower.used.obligation).toBe(verified.lower.edge);
      expect(native.upper.used.obligation).toBe(verified.upper.edge);
      expect(native.lower.used.obligation).not.toBe(native.upper.used.obligation);
      expect(native.seam).toEqual(verified.seam);
      expect(native.lower.asset.owner).not.toBe(native.upper.asset.owner);
      expect(restored.captureRootCheckpoint()).toEqual(afterRoads);
      return { ...verified, native };
    };
    const a = await execute(one, false),
      b = await execute(two, true);
    expect(a.seam).toEqual(b.seam);
    expect(a.lower.digest).toBe(b.lower.digest);
    expect(a.upper.digest).toBe(b.upper.digest);
    expect(a.lower.claims.map((r) => r.bounds)).toEqual(b.lower.claims.map((r) => r.bounds));
    expect(a.upper.claims.map((r) => r.bounds)).toEqual(b.upper.claims.map((r) => r.bounds));
    expect(a.lower.claims[0]?.verifiedRevision).toBe(b.upper.claims[0]?.verifiedRevision);
    expect(a.upper.claims[0]?.verifiedRevision).toBe(b.lower.claims[0]?.verifiedRevision);
    expect(a.native.lower.levels).toHaveLength(2);
    expect(a.native.upper.levels).toHaveLength(2);
    expect(a.native.lower.levels).toEqual(b.native.lower.levels);
    expect(a.native.upper.levels).toEqual(b.native.upper.levels);
    await native((scene, physics) => {
      const roads = [b.native.lower, b.native.upper].map((record) => {
        const [mesh] = record.contacts;
        assert(mesh);
        const node = new TransformNode(record.asset.owner, scene);
        const shape = bakeSiteShape(scene, { ...mesh, owner: record.asset.owner });
        const body = new PhysicsBody(node, PhysicsMotionType.STATIC, false, scene);
        body.shape = shape;
        return { node, shape, body };
      });
      try {
        const axis = b.seam.edge.axis === 0 ? 0 : 2;
        for (const d of [-0.18, -0.12, 0.12, 0.18]) {
          const p: [number, number, number] = [0, 1, 0];
          p[axis] = d;
          const hit = physics.raycast(new Vector3(...p), new Vector3(p[0], -0.5, p[2]));
          expect(hit.body).toBe(roads[d < 0 ? 0 : 1]?.body);
          expect(hit.hitPointWorld.y).toBeCloseTo(0.125, 5);
        }
      } finally {
        for (const { node, shape, body } of roads) {
          body.dispose();
          shape.dispose();
          node.dispose();
        }
      }
      return Promise.resolve();
    });
    expect(one.seats).toEqual(new Set([0]));
    expect(two.seats).toEqual(new Set([0, 1]));
    expect(sourceWorld.captureRootCheckpoint()).toEqual(initialSave);
    if (process.env.SCENURGY_REPORT_SETTLEMENT === "1")
      console.log("independent subcell grants", {
        cut: b.seam.originMm,
        lower: b.lower.claims,
        upper: b.upper.claims,
        checkedBytes: b.bytes,
        sweepStations: b.stationReads,
      });
  } finally {
    for (const { pool } of [one, two]) pool.dispose();
    telemetry.finish(span, "ok");
  }
}, 45_000);
