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
import { bakeSiteShape } from "../../../apps/client/rendering/site/native-ground";
import { transport } from "../assets/site-transport";
import { native } from "../physics/static-contact-scene";

const id = (s: string) => parseDurableId("test-held-frontage:" + s, "");

it("publishes sole ownership of one untouched far edge and a measured dry side attach point", async () => {
  const signal = new AbortController().signal;
  const kit = await installPinnedSiteProviders(nativeStandardPins, [
    settlementHoldSitePack,
    nativeConnectSitePack,
    regionalFrontageSitePack,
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
