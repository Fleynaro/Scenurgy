import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { PhysicsMotionType } from "@babylonjs/core/Physics/v2/IPhysicsEnginePlugin";
import { PhysicsBody } from "@babylonjs/core/Physics/v2/physicsBody";
import { assert, expect, it } from "vitest";
import { validatePreparedAsset } from "@scenurgy/asset-sdk";
import { parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import type { SiteGeometry } from "@scenurgy/settlement-pack";
import {
  regionalSettlementCapability,
  siteDiscoveryPartition,
  type DiscoveryEdgeInput,
} from "@scenurgy/settlement-pack/regional-discovery";
import { siteDraft, siteFrame, siteGeneration } from "@scenurgy/settlement-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import {
  reserveReviewedSettlement,
  reviewSettlementHold,
  settlementHoldSitePack,
} from "../../../apps/client/composition/settlement-hold";
import { installPinnedSiteProviders } from "../../../apps/client/composition/site-installation";
import { nativeStandardPins } from "../../../apps/client/composition/site/native-connect.edition";
import {
  regionalFrontageSitePack,
  restoreRegionalFrontage,
  reviewRegionalFrontage,
  submitRegionalFrontage,
} from "../../../apps/client/composition/site/regional-frontage";
import { nativeConnectSitePack } from "../../../apps/client/composition/transport/native-connect-contract";
import { bakeSiteShape, siteWalker } from "../../../apps/client/rendering/site/native-ground";
import { createGroundedTraversal } from "../../../apps/client/physics/traversal";
import type { SolidRayDomain } from "../../../apps/client/physics/physical-ray";
import {
  regionalLotSitePack,
  reviewRegionalLot,
  submitRegionalLot,
  restoreRegionalLot,
} from "../../../apps/client/composition/site/regional-lot";
import { measureRegionalLot } from "../../../apps/client/composition/site/regional-lot-stock";
import { transport } from "../assets/site-transport";
import { native } from "../physics/static-contact-scene";

const id = (s: string) => parseDurableId("test-held-frontage:" + s, "");

it("publishes sole ownership of one untouched far edge and a measured dry side attach point", async () => {
  const signal = new AbortController().signal;
  const kit = await installPinnedSiteProviders(nativeStandardPins, [
    settlementHoldSitePack,
    nativeConnectSitePack,
    regionalFrontageSitePack,
    regionalLotSitePack,
  ]);
  const root = {
    world: id("regional"),
    timeline: id("editor"),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
    seed: parseWorldSeed(771281),
    catalog: kit.metadata.lock,
  };
  const world = new WorldJournal(root);
  const entry = await siteGeneration(world, undefined, { installation: kit });
  const original = await entry.handle(
    siteDraft(root, {
      size: 24,
      cellSize: 4,
      relief: 0,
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
  assert(original.kind === "Committed", JSON.stringify(original));
  const [initial] = world.read().occupancy(siteFrame, 2).assets;
  assert(initial);
  const region: DiscoveryEdgeInput = [
    [-91_000, 54_000],
    [-91_001, 54_000],
  ];
  const hold = await reviewSettlementHold(
    world,
    kit,
    {
      world: root.world,
      seed: root.seed,
      catalog: root.catalog,
      frame: siteFrame,
      partition: siteDiscoveryPartition,
      capability: regionalSettlementCapability,
      mode: "discover",
      regions: { min: [-180_000, -180_000], end: [180_000, 180_000] },
      blocked: [],
      maxSamples: 512,
      maxPages: 4,
      maxBytes: 1_800_000,
    },
    region,
    { type: "built:Housing", floors: [1, 2], count: [2, 2] },
    id("reserve"),
    signal,
  );
  assert(hold.kind === "Review", JSON.stringify(hold));
  const reservation = await reserveReviewedSettlement(world, hold, signal);
  assert(reservation.kind === "Committed", JSON.stringify(reservation));
  const held = world.captureRootCheckpoint();
  const claims = world.read().occupancy(siteFrame, 20).reservations;
  expect(claims.length).toBeGreaterThan(1);

  let mutate = false,
    changed = false;
  const telemetry = new Telemetry("test.regional-frontage", false);
  const span = telemetry.start("held.edge.and.aperture");
  const lane = transport(telemetry, kit, (reply) => {
    if (!mutate || changed || typeof reply !== "object" || reply === null || !("value" in reply))
      return;
    const decoded = reply.value as { readonly geometry?: SiteGeometry } | undefined;
    for (const batch of decoded?.geometry?.batches ?? []) {
      const ground = batch.parts.find(({ part }) => part === "ground");
      if (!ground) continue;
      const at = 3 * Number(batch.indices[ground.firstFace * 3]) + 1;
      batch.positions[at] = Number(batch.positions[at]) - 0.1;
      changed = true;
      break;
    }
  });
  const coldLane = transport(telemetry, kit);
  const services = (port: ReturnType<typeof transport>) => ({
    pool: port.pool,
    telemetry,
    trace: telemetry.inject(span),
  });
  const review = (command: string) =>
    reviewRegionalFrontage(world, kit, hold.edge, 2000, id(command), services(lane), signal);
  try {
    const challenged = await review("source-fence");
    assert(challenged.kind === "Review", JSON.stringify(challenged));
    expect(world.captureRootCheckpoint()).toEqual(held);
    await expect(submitRegionalFrontage(world, { ...challenged }, signal)).resolves.toEqual({
      kind: "Unresolved",
      reason: "Stale",
    });

    const noGrant = WorldJournal.recover(root, structuredClone(held));
    // Registering a predicate does not grant its physical write. The same
    // bytes cannot be run as a public raw command or relocated to a new World.
    const raw = await siteGeneration(noGrant, undefined, { installation: kit });
    const notReviewed = await raw.handle(challenged.command, signal);
    expect(notReviewed.kind).not.toBe("Committed");
    expect(noGrant.head().revision).toBe(2);
    expect(noGrant.read().asset(challenged.owner)).toBeUndefined();

    mutate = true;
    await expect(submitRegionalFrontage(world, challenged, signal)).resolves.toEqual({
      kind: "Unresolved",
      reason: "IncompleteContext",
    });
    expect(changed).toBe(true);
    expect(world.captureRootCheckpoint().batches).toEqual(held.batches);
    expect(world.read().asset(challenged.owner)).toBeUndefined();
    mutate = false;

    const approved = await review("build");
    assert(approved.kind === "Review", JSON.stringify(approved));
    expect(approved.owner).toBe(challenged.owner);
    const accepted = await submitRegionalFrontage(world, approved, signal);
    assert(accepted.kind === "Committed", JSON.stringify(accepted));
    const saved = world.captureRootCheckpoint();
    expect(saved.head.revision).toBe(3);
    expect(saved.batches.at(-1)?.events.map((e) => e.kind)).toEqual([
      "Reservation.Use",
      "Entity.Genesis",
      "Asset.Bind",
      "Constraint.Append",
    ]);
    expect(world.read().asset(initial.owner)).toBe(initial);
    for (const claim of claims) expect(world.read().reservation(claim.id)).toBe(claim);
    const used = world.read().reservationUse(approved.owner);
    assert(used);
    expect(used.obligation).toBe(hold.edge);
    expect(used.claims.length).toBeLessThan(claims.length);

    const retained = await restoreRegionalFrontage(
      WorldJournal.recover(root, structuredClone(saved)),
      kit,
      approved.owner,
      services(coldLane),
      signal,
    );
    assert(retained);
    expect(retained.asset).toEqual(world.read().asset(approved.owner));
    expect(retained.used).toEqual(used);
    expect(
      Math.hypot(retained.frontage.worldMm[0], retained.frontage.worldMm[2]) / 1000,
    ).toBeGreaterThan(6_000_000);
    const { construction } = validatePreparedAsset(retained.asset.recipe);
    const [port] = construction.attachments;
    assert(port);
    expect(port).toMatchObject({ part: "pavement", id: "frontage", version: 1, required: true });
    expect(construction.lods.map(({ ports }) => ports)).toEqual([["frontage"], ["frontage"]]);
    expect(retained.levels).toHaveLength(2);
    expect(
      [0, 2].map(
        (i) => (Number(retained.asset.pose.position[i]) + Number(port.pose.position[i])) * 1000,
      ),
    ).toEqual([retained.frontage.worldMm[0], retained.frontage.worldMm[2]]);
    expect(retained.frontage.widthMm).toBe(1500);
    expect(retained.frontage.headroomMm).toBe(2000);
    expect(retained.witness.data.road).toBe(retained.asset.recipe.digest);

    const candidate = await measureRegionalLot(
      world,
      kit,
      approved.owner,
      services(coldLane),
      signal,
    );
    assert(candidate.kind === "Measured", JSON.stringify(candidate));
    expect(candidate.from[1]).toBe(0.125);
    expect(candidate.near.target[1]).toBe(Math.fround(0.045));
    expect(candidate.far.target).toEqual(candidate.near.target);
    if (process.env.SCENURGY_REPORT_SETTLEMENT === "1")
      console.log("actual lot proof", {
        from: candidate.from,
        to: candidate.near.target,
        type: candidate.row.type,
        charge: candidate.charge,
        bound: candidate.use,
      });
    const [mesh] = retained.contacts;
    assert(mesh);
    await native((scene, engine) => {
      const node = new TransformNode("real road owner", scene);
      const shape = bakeSiteShape(scene, { ...mesh, owner: approved.owner });
      const body = new PhysicsBody(node, PhysicsMotionType.STATIC, false, scene);
      try {
        body.shape = shape;
        const [x, , z] = port.pose.position,
          [dx, dz] = retained.frontage.outward;
        for (const n of [-0.08, -0.02, 0.02, 0.08]) {
          const start = new Vector3(x + dx * n, 0.5, z + dz * n);
          const hit = engine.raycast(start, new Vector3(start.x, -0.1, start.z));
          if (n < 0) {
            expect(hit.body).toBe(body);
            expect(hit.hitPointWorld.y).toBeCloseTo(0.125, 5);
          } else expect(hit.hasHit).toBe(false);
        }
      } finally {
        body.dispose();
        shape.dispose();
        node.dispose();
      }
      return Promise.resolve();
    });
    await expect(review("new-nonce-on-old-hold")).resolves.toMatchObject({ kind: "Unresolved" });
    await expect(submitRegionalFrontage(world, approved, signal)).resolves.toMatchObject({
      kind: "GenerationFinalized",
      receipt: { outcome: accepted.outcome },
    });
    expect(world.captureRootCheckpoint()).toEqual(saved);
    const homes = await reviewRegionalLot(
      world,
      kit,
      approved.owner,
      id("house"),
      services(lane),
      signal,
    );
    assert(homes.kind === "Review", JSON.stringify(homes));
    expect(homes.owner).toEqual(candidate.lot);
    expect(world.captureRootCheckpoint()).toEqual(saved);
    await expect(submitRegionalLot(world, { ...homes }, signal)).resolves.toEqual({
      kind: "Unresolved",
      reason: "Stale",
    });
    const commissioned = await submitRegionalLot(world, homes, signal);
    assert(commissioned.kind === "Committed", JSON.stringify(commissioned));
    expect(world.head().revision).toBe(4);
    expect(world.read().reservationUse(approved.owner)).toBe(used);
    expect(world.read().asset(initial.owner)).toBe(initial);
    for (const claim of claims) expect(world.read().reservation(claim.id)).toBe(claim);
    const homeUse = world.read().reservationUse(homes.owner);
    assert(homeUse);
    const side = retained.frontage.outward[0] !== 0 ? 0 : 1;
    const afterRim = retained.frontage.outward[side] > 0;
    expect(homeUse.bounds[afterRim ? "min" : "max"][side]).toBe(
      used.bounds[afterRim ? "max" : "min"][side],
    );
    expect(homeUse.witness).toBe(used.witness);
    const archive = world.captureRootCheckpoint();
    const home = await restoreRegionalLot(
      WorldJournal.recover(root, structuredClone(archive)),
      kit,
      homes.owner,
      services(coldLane),
      signal,
    );
    assert(home);
    expect(home.asset).toEqual(world.read().asset(homes.owner));
    expect(home.checked.road).toEqual(retained.asset);
    expect(home.geometry).toHaveLength(2);
    expect(home.asset.recipe.provider).toBe("built:build.Dwelling");
    const standalone = validatePreparedAsset(home.asset.recipe).construction;
    expect(standalone.colliders.map((m) => m.part)).toEqual(["premises", "threshold-link"]);
    expect(standalone.lods.map((l) => l.ports)).toEqual([["from-road"], ["from-road"]]);
    await native((scene) => {
      const phase = home.checked;
      const owners = new Map<PhysicsBody, ReturnType<typeof id>>();
      const drop: (() => void)[] = [];
      let tick = 0;
      const current = (): SolidRayDomain => ({
        frame: siteFrame,
        epoch: 1,
        tick,
        owners,
        covered: { min: [-3, -2, phase.near.target[2] - 2], max: [3, 5, phase.from[2] + 2] },
      });
      const driver = createGroundedTraversal(scene, current, siteWalker);
      const bridge = id("actual-bridge-part");
      try {
        for (const [owner, mesh] of [
          [initial.owner, phase.soil.collision],
          [approved.owner, phase.roadContact],
          [bridge, phase.near.join.collision],
          [homes.owner, phase.near.contact],
        ] as const) {
          const attachment = bakeSiteShape(scene, { ...mesh, owner });
          const node = new TransformNode(owner, scene);
          const body = new PhysicsBody(node, PhysicsMotionType.STATIC, false, scene);
          body.shape = attachment;
          owners.set(body, owner);
          drop.push(() => {
            body.dispose();
            attachment.dispose();
            node.dispose();
          });
        }
        const start = phase.from[2] + 0.65;
        const end = phase.near.target[2] - 0.55;
        const stationed = driver.reset(current(), [0, 1.4, start]);
        assert(stationed.kind === "Placed", JSON.stringify(stationed));
        expect(stationed.pose.support).toBe(approved.owner);
        const supports = new Set<string>();
        const walk = (from: number, to: number) => {
          const n = Math.ceil(Math.abs(to - from) / siteWalker.stepMetres);
          for (let i = 0; i < n; i++) {
            tick++;
            const next = driver.step(current(), [0, (to - from) / (n * siteWalker.stepMetres)]);
            assert(next.kind === "Moved", JSON.stringify({ tick, next, start, end }));
            supports.add(next.pose.support);
          }
        };
        walk(start, end);
        expect(driver.snapshot()?.support).toBe(homes.owner);
        walk(end, start);
        expect(driver.snapshot()?.support).toBe(approved.owner);
        expect(supports).toContain(bridge);
        expect(tick).toBeGreaterThan(10);
      } finally {
        driver.dispose();
        for (const close of drop) close();
      }
      return Promise.resolve();
    });
    await expect(submitRegionalLot(world, homes, signal)).resolves.toMatchObject({
      kind: "GenerationFinalized",
      receipt: { outcome: commissioned.outcome },
    });
    expect(world.captureRootCheckpoint()).toEqual(archive);

    if (process.env.SCENURGY_REPORT_SETTLEMENT === "1")
      console.log("owned regional frontage", {
        extent: used.bounds,
        claims: used.claims,
        pages: coldLane.packets,
        port: retained.frontage,
        old: initial.recipe.digest,
        road: retained.asset.recipe.digest,
      });
  } finally {
    lane.pool.dispose();
    coldLane.pool.dispose();
    telemetry.finish(span, "ok");
  }
}, 30_000);
