import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { PhysicsMotionType } from "@babylonjs/core/Physics/v2/IPhysicsEnginePlugin";
import { PhysicsBody } from "@babylonjs/core/Physics/v2/physicsBody";
import { assert, expect, it } from "vitest";
import {
  GenerationGateway,
  parseDurableId,
  parseWorldSeed,
  type PlanarBounds,
} from "@scenurgy/contracts";
import { siteRoot, type SiteGeometry, type SiteSketch } from "@scenurgy/settlement-pack";
import { frontierSide, planSiteFrontier } from "@scenurgy/settlement-pack/frontier";
import {
  restoreSite,
  siteAuthority,
  siteDraft,
  siteFrame,
  siteGeneration,
} from "@scenurgy/settlement-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import { occupiedAssetBounds, WorldJournal } from "@scenurgy/world";
import { installPinnedSiteProviders } from "../../../apps/client/composition/site-installation";
import { nativeStandardPins } from "../../../apps/client/composition/site/native-connect.edition";
import {
  measuredRegionalClaim,
  readRegionalReservation,
  withMeasuredRegionalClaim,
} from "../../../apps/client/composition/regional-reservations";
import { settlementHoldSitePack } from "../../../apps/client/composition/settlement-hold";
import {
  nativeConnectSitePack,
  routeConnect,
} from "../../../apps/client/composition/transport/native-connect-contract";
import {
  farAccessSitePack,
  restoreFarAccess,
  reviewFarAccessHold,
  reviewHeldFarAccess,
  submitFarAccessReview,
  type FarAccessDemand,
} from "../../../apps/client/composition/transport/far-access";
import { bakeSiteShape } from "../../../apps/client/rendering/site/native-ground";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { roadOutletCell } from "../../../apps/client/rendering/site/transport/origin";
import { readPavementPort } from "../../../apps/client/rendering/site/transport/pavement-port";
import {
  openHeldRoadSource,
  openRoadSource,
} from "../../../apps/client/rendering/site/transport/source";
import { transport } from "../assets/site-transport";
import { native } from "../physics/static-contact-scene";

const id = (name: string) => parseDurableId("far-access-test:" + name, "");
const baseSketch: SiteSketch = {
  size: 24,
  cellSize: 6.25,
  relief: 0,
  vegetation: 0,
  lakes: 0,
  rivers: 0,
  items: [],
  links: [],
  samples: [],
  style: { hue: 58, richness: 0.45, period: 0.34 },
  courses: [
    {
      id: "service",
      layer: "road",
      vertices: [
        [0, 7],
        [11, 7],
      ],
    },
    {
      id: "other",
      layer: "road",
      vertices: [
        [0, 9],
        [11, 9],
      ],
    },
  ],
};

it("publishes and cold rebuilds one genuinely new dry native access strip on an exact held far footprint", async () => {
  const life = new AbortController(),
    signal = life.signal;
  const kit = await installPinnedSiteProviders(nativeStandardPins, [
    nativeConnectSitePack,
    settlementHoldSitePack,
    farAccessSitePack,
  ]);
  const root = {
    world: id("world"),
    timeline: id("timeline"),
    seed: parseWorldSeed(38471),
    catalog: kit.metadata.lock,
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  async function create(relief: number) {
    const world = new WorldJournal(root);
    const first = await siteGeneration(world, undefined, { installation: kit });
    const created = await first.handle(siteDraft(root, { ...baseSketch, relief }), signal);
    assert(created.kind === "Committed", JSON.stringify(created));
    const [owner] = world.read().byType(siteRoot, undefined, 2);
    assert(owner);
    const restored = await restoreSite(world, undefined, kit);
    const field = planSiteFrontier(restored.request, restored.plan, kit.stock, kit);
    assert(field.kind === "Planned");
    const outlet = (row: number) => {
      const selected = field.ports.find(
        ({ out, at, kind }) => kind === "road" && out[0] === -1 && at[1] === row,
      );
      assert(selected);
      return {
        world: root.world,
        timeline: root.timeline,
        catalog: root.catalog,
        sourceRevision: 1,
        owner: owner.id,
        cell: roadOutletCell(selected),
        port: selected.id,
      };
    };
    const request: FarAccessDemand = {
      outlet: outlet(7),
      seam: [-1_022_720, 7],
      profile: { side: -1, widthMm: 2000, runMm: 2000, gradePermille: 200 },
    };
    return { world, request, other: outlet(9) };
  }

  const telemetry = new Telemetry("test.far-access-publication", false);
  const span = telemetry.start("far.access.publication");
  const stream = transport(telemetry, kit);
  const services = { pool: stream.pool, telemetry, trace: telemetry.inject(span) };
  try {
    const { world, request, other } = await create(0);
    const terrainOnly = world.captureRootCheckpoint();
    const review = await reviewFarAccessHold(world, kit, request, id("hold"), services, signal);
    assert(review.kind === "Hold", JSON.stringify(review));
    expect(world.captureRootCheckpoint()).toEqual(terrainOnly);
    expect(await submitFarAccessReview(world, review, signal)).toMatchObject({ kind: "Committed" });
    const claim = world.read().reservation(review.hold);
    assert(claim);
    expect(claim.bounds.min[0]).toBeLessThan(-6_392_000);
    expect(world.read().asset(review.hold)).toBeUndefined();
    await expect(openRoadSource(world, kit, request.outlet, signal)).resolves.toMatchObject({
      kind: "Rejected",
      reason: "Occupied",
    });
    const otherTimelineRead = WorldJournal.recover(
      root,
      structuredClone(world.captureRootCheckpoint()),
    );
    const replayedClaim = otherTimelineRead.read().reservation(claim.id);
    assert(replayedClaim);
    expect(replayedClaim).toEqual(claim);
    await expect(
      openHeldRoadSource(world, kit, request.outlet, { claim: replayedClaim }, signal),
    ).resolves.toEqual({
      kind: "Rejected",
      reason: "Occupied",
    });
    const beforeOther = await reviewHeldFarAccess(
      world,
      kit,
      request,
      review.hold,
      id("before-other"),
      services,
      signal,
    );
    assert(beforeOther.kind === "Build", JSON.stringify(beforeOther));

    // Record a second genuine disjoint held column. It belongs to the
    // original terrain, not the native branch, and must remain untouched.
    const at = world.snapshot(),
      authority = siteAuthority(at.head, kit);
    const carrier = at.view.asset(request.outlet.owner);
    assert(carrier);
    const [x, z] = claim.bounds.min;
    const otherBounds: PlanarBounds = { min: [x + 5, z - 5], max: [x + 5.125, z - 4.875] };
    const otherPlan = await measuredRegionalClaim(at, authority, id("separate-hold"), {
      owner: carrier.owner,
      ownerType: siteRoot,
      frame: carrier.frame,
      carrierRecipe: carrier.recipe.digest,
      partition: "independent-far-survey/v1",
      edge: [0, -127839, 0],
      envelope: otherBounds,
      rectangles: [otherBounds],
      evidence: { kind: "MeasuredDryColumn", station: [-1_022_719, 5] },
    });
    const otherGate = await new GenerationGateway(kit.metadata, authority).admit(otherPlan.draft);
    assert(otherGate.kind === "Admitted");
    const holder = await siteGeneration(world, undefined, {
      installation: kit,
      compose: (base) =>
        withMeasuredRegionalClaim(base, otherPlan, otherGate.hash, async () => {
          const { plan, request: original } = await restoreSite(world, undefined, kit);
          const field = planSiteFrontier(original, plan, kit.stock, kit);
          if (field.kind !== "Planned") return false;
          const station = field.sample(
            Math.floor(otherBounds.min[0] / plan.cellSize + plan.size / 2),
            Math.floor(otherBounds.min[1] / plan.cellSize + plan.size / 2),
          );
          return (
            !(station.water || station.road || station.bridge || station.excluded) &&
            station.y === 0
          );
        }),
    });
    expect(
      await holder.handle(otherPlan.draft, signal, { ...at, hash: otherGate.hash }),
    ).toMatchObject({ kind: "Committed" });
    const reserved = world.captureRootCheckpoint();
    await expect(submitFarAccessReview(world, beforeOther, signal)).resolves.toEqual({
      kind: "Unresolved",
      reason: "Stale",
    });
    const unbuilt = await readRegionalReservation(world, review.hold, kit.metadata);
    expect(unbuilt?.proof.chart).toMatchObject({ kind: "site:centered-cell-mm/v1" });
    await expect(
      reviewHeldFarAccess(
        world,
        kit,
        { ...request, outlet: other },
        review.hold,
        id("wrong-port"),
        services,
        signal,
      ),
    ).resolves.toMatchObject({ kind: "Unresolved" });
    await expect(
      reviewHeldFarAccess(
        world,
        kit,
        request,
        otherPlan.plan.id,
        id("wrong-hold"),
        services,
        signal,
      ),
    ).resolves.toMatchObject({ kind: "Unresolved" });
    expect(world.captureRootCheckpoint()).toEqual(reserved);

    const independentHeld = world.read().reservation(otherPlan.plan.id);
    assert(independentHeld);
    // Change an actual worker-provided indexed path vertex ONLY after an
    // exact legitimate review. Independent F11 must refuse the altered
    // source, not publish the preview's cached candidate on faith.
    let tamper = false,
      changed = false;
    const damaged = transport(telemetry, kit, (envelope) => {
      if (
        !tamper ||
        changed ||
        typeof envelope !== "object" ||
        envelope === null ||
        !("value" in envelope)
      )
        return;
      const raw = envelope.value as { readonly geometry?: SiteGeometry } | undefined;
      for (const batch of raw?.geometry?.batches ?? []) {
        const path = batch.parts.find((part) => part.part === "path");
        if (!path) continue;
        const y = 3 * Number(batch.indices[3 * path.firstFace]) + 1;
        batch.positions[y] = Number(batch.positions[y]) - 0.02;
        changed = true;
        break;
      }
    });
    let readyToBuild = reserved;
    try {
      const approvedBeforeTamper = await reviewHeldFarAccess(
        world,
        kit,
        request,
        review.hold,
        id("face-change"),
        { ...services, pool: damaged.pool },
        signal,
      );
      assert(approvedBeforeTamper.kind === "Build", JSON.stringify(approvedBeforeTamper));
      tamper = true;
      await expect(submitFarAccessReview(world, approvedBeforeTamper, signal)).resolves.toEqual({
        kind: "Unresolved",
        reason: "IncompleteContext",
      });
      expect(changed).toBe(true);
      readyToBuild = world.captureRootCheckpoint();
      expect(readyToBuild.batches).toEqual(reserved.batches);
      expect(readyToBuild.head.revision).toBe(reserved.head.revision);
      expect(readyToBuild.receipts.at(-1)).toMatchObject({
        kind: "Cancelled",
        outcome: { commandId: id("face-change") },
      });
    } finally {
      damaged.pool.dispose();
    }
    const approved = await reviewHeldFarAccess(
      world,
      kit,
      request,
      review.hold,
      id("build"),
      services,
      signal,
    );
    assert(approved.kind === "Build", JSON.stringify(approved));
    expect(world.captureRootCheckpoint()).toEqual(readyToBuild);
    await expect(submitFarAccessReview(world, { ...approved }, signal)).resolves.toEqual({
      kind: "Unresolved",
      reason: "Stale",
    });
    const finished = await submitFarAccessReview(world, approved, signal);
    assert(finished.kind === "Committed", JSON.stringify(finished));
    const owner = finished.outcome.bindings[routeConnect.role];
    assert(owner);
    const checkpoint = world.captureRootCheckpoint();
    expect(checkpoint.batches.at(-1)?.events.map((e) => e.kind)).toEqual([
      "Reservation.Use",
      "Entity.Genesis",
      "Asset.Bind",
    ]);
    expect(world.read().reservation(review.hold)).toBe(claim);
    const builtOutside = world.read().reservation(otherPlan.plan.id);
    expect(builtOutside).toBe(independentHeld);
    expect(builtOutside?.bounds).toEqual(otherBounds);
    expect(world.read().asset(request.outlet.owner)).toBe(carrier);
    expect(checkpoint.batches[0]).toEqual(terrainOnly.batches[0]);
    const bound = world.read().asset(owner),
      use = world.read().reservationUse(owner);
    assert(bound && use);
    expect(use).toMatchObject({
      claims: [claim.id],
      bounds: claim.bounds,
      recipe: bound.recipe.digest,
    });
    expect(use.frame).toBe(siteFrame);
    expect(bound.pose.position[0]).toBeLessThan(-6_392_000);
    expect(occupiedAssetBounds(bound).min[0]).toBeCloseTo(claim.bounds.min[0], 7);
    expect(await submitFarAccessReview(world, approved, signal)).toMatchObject({
      kind: "GenerationFinalized",
    });

    await expect(
      reviewHeldFarAccess(world, kit, request, review.hold, id("duplicate-use"), services, signal),
    ).resolves.toMatchObject({ kind: "Unresolved" });
    expect(world.captureRootCheckpoint()).toEqual(checkpoint);

    const cold = WorldJournal.recover(root, structuredClone(checkpoint));
    const nativeStock = await restoreFarAccess(cold, kit, owner, services, signal);
    assert(nativeStock, "Expected independently reconstructed local native stock");
    expect(nativeStock.asset).toEqual(bound);
    expect(cold.read().reservation(review.hold)).toEqual(claim);
    expect(cold.read().asset(request.outlet.owner)).toEqual(carrier);
    expect(cold.read().reservation(otherPlan.plan.id)).toEqual(builtOutside);
    expect(nativeStock.geometry.map((part) => part.id)).toEqual(["approach", "pavement"]);
    expect(nativeStock.contacts).toHaveLength(2);
    expect(
      nativeStock.geometry.every((part) => part.positions.every((n) => Math.abs(n) < 32)),
    ).toBe(true);
    const sourceClaim = cold.read().reservation(review.hold),
      sourceAsset = cold.read().asset(owner);
    assert(sourceClaim && sourceAsset);
    const surface = await readPavementPort(
      cold,
      kit,
      request.outlet,
      { upper: request.seam, halfWidthMm: 1000 },
      { ...services, held: { claim: sourceClaim, restored: sourceAsset } },
      signal,
    );
    assert(surface.kind === "Measured");
    const existing = surface.pages[1]?.geometry;
    assert(existing);
    const ground = await readSiteSurfaces(
      existing,
      { size: frontierSide, cellSize: surface.field.plan.cellSize, placed: [] },
      signal,
    );
    const underlay = ground?.contacts[0];
    assert(underlay);
    const samples: number[] = [];
    await native((scene, physics) => {
      const bodies = [underlay, ...nativeStock.contacts.map((contact) => ({ owner, ...contact }))];
      const leases = bodies.map((mesh) => {
        const node = new TransformNode("verified far spur shape", scene);
        const shape = bakeSiteShape(scene, mesh);
        const body = new PhysicsBody(node, PhysicsMotionType.STATIC, false, scene);
        body.shape = shape;
        return { node, shape, body };
      });
      try {
        // Never cast the absolute World pose to native coordinates.
        const [ax, , az] = bound.pose.position;
        const px = (claim.bounds.min[0] + claim.bounds.max[0]) / 2 - ax;
        const inbound = claim.bounds.max[1] - az;
        for (const distance of [-0.05, 0.22, 0.8, 1.4]) {
          const pz = inbound - distance;
          const hit = physics.raycast(new Vector3(px, 0.25, pz), new Vector3(px, -0.05, pz));
          expect(hit.hasHit).toBe(true);
          samples.push(hit.hitPointWorld.y);
          expect(hit.body).toBe(leases[distance < 0 ? 0 : distance < 0.5 ? 1 : 2]?.body);
        }
        expect(samples[0]).toBeCloseTo(0.045, 3);
        expect(samples[1]).toBeGreaterThan(samples[0] ?? Infinity);
        expect(samples[2]).toBeCloseTo(0.125, 3);
        expect(samples[3]).toBeCloseTo(0.125, 3);
      } finally {
        for (const lease of leases) {
          lease.body.dispose();
          lease.shape.dispose();
          lease.node.dispose();
        }
      }
      return Promise.resolve();
    });
    expect(cold.captureRootCheckpoint()).toEqual(checkpoint);
    expect(world.captureRootCheckpoint()).toEqual(checkpoint);

    const sloping = await create(0.65);
    const rejectedBefore = sloping.world.captureRootCheckpoint();
    await expect(
      readPavementPort(
        sloping.world,
        kit,
        sloping.request.outlet,
        { upper: sloping.request.seam, halfWidthMm: 1000 },
        services,
        signal,
      ),
    ).resolves.toMatchObject({ kind: "Measured" });

    await expect(
      reviewFarAccessHold(sloping.world, kit, sloping.request, id("not-flat"), services, signal),
    ).resolves.toMatchObject({ kind: "Unresolved" });
    expect(sloping.world.captureRootCheckpoint()).toEqual(rejectedBefore);
    if (process.env.SCENURGY_REPORT_SETTLEMENT === "1")
      console.log("far access actual", {
        bound: bound.pose.position,
        use: use.bounds,
        heights: samples,
        rootRevision: checkpoint.head.revision,
      });
  } finally {
    life.abort();
    stream.pool.dispose();
    span.end();
  }
}, 35_000);
