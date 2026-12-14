import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { PhysicsMotionType } from "@babylonjs/core/Physics/v2/IPhysicsEnginePlugin";
import { PhysicsBody } from "@babylonjs/core/Physics/v2/physicsBody";
import { assert, expect, it } from "vitest";
import { validatePreparedAsset } from "@scenurgy/asset-sdk";
import { parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { frontierSide, planSiteFrontier } from "@scenurgy/settlement-pack/frontier";
import {
  literalFaces,
  literalScale,
  literalTick,
} from "@scenurgy/settlement-pack/transport/literal-exact";
import {
  observeGroundBand,
  selectEmbeddedSection,
  verifyEmbeddedSlab,
} from "@scenurgy/settlement-pack/transport/embedded-bearing";
import type { RouteMesh } from "@scenurgy/generation/routes/mesh";
import type { Cell, SiteGeometry, SiteSketch } from "@scenurgy/settlement-pack";
import {
  regionalSettlementCapability,
  siteDiscoveryPartition,
  type DiscoveryEdgeInput,
  type RegionalDiscoveryPolicy,
} from "@scenurgy/settlement-pack/regional-discovery";
import {
  restoreSite,
  siteDraft,
  siteFrame,
  siteGeneration,
  type SiteInstallation,
} from "@scenurgy/settlement-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import {
  reserveReviewedSettlement,
  reviewSettlementHold,
  settlementHoldSitePack,
} from "../../../apps/client/composition/settlement-hold";
import { installPinnedSiteProviders } from "../../../apps/client/composition/site-installation";
import { inspectHeldSettlementBearing } from "../../../apps/client/composition/site/regional-bearing";
import { nativeStandardPins } from "../../../apps/client/composition/site/native-connect.edition";
import {
  regionalFrontageSitePack,
  restoreRegionalFrontage,
  reviewRegionalFrontage,
  submitRegionalFrontage,
} from "../../../apps/client/composition/site/regional-frontage";
import {
  raisedPavementSide,
  regionalEmbeddedBearingSitePack,
} from "../../../apps/client/composition/site/regional-grade";
import { measureRegionalLot } from "../../../apps/client/composition/site/regional-lot-stock";
import {
  regionalLotSitePack,
  reviewRegionalLot,
  restoreRegionalLot,
  submitRegionalLot,
} from "../../../apps/client/composition/site/regional-lot";
import { reviewRegionalRaisedPair } from "../../../apps/client/composition/site/regional-pair";
import { nativeConnectSitePack } from "../../../apps/client/composition/transport/native-connect-contract";
import { openFrontierReader } from "../../../apps/client/compute/site";
import { fingerprint } from "../../../apps/client/rendering/site/display-hash";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { bakeSiteShape, siteWalker } from "../../../apps/client/rendering/site/native-ground";
import { createGroundedTraversal } from "../../../apps/client/physics/traversal";
import type { SolidRayDomain } from "../../../apps/client/physics/physical-ray";
import { transport } from "../assets/site-transport";
import { native } from "../physics/static-contact-scene";

const id = (suffix: string) => parseDurableId("held-native-test:" + suffix, "");
const controller = new AbortController();
const signal = controller.signal;
const demand = { type: "built:Housing", count: [2, 2], floors: [1, 2] } as const;

async function open(
  kit: SiteInstallation,
  seed: number,
  pitch: number,
  edge: DiscoveryEdgeInput,
  relief: number,
  transpose = false,
) {
  const root = {
    world: id("unpainted" + String(seed)),
    timeline: id("director"),
    seed: parseWorldSeed(seed),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
    catalog: kit.metadata.lock,
  };
  const world = new WorldJournal(root);
  const draft: SiteSketch = {
    size: 24,
    cellSize: pitch,
    relief,
    vegetation: 0,
    style: { hue: transpose ? 212 : 48, period: transpose ? 0.84 : 0.27, richness: 0.45 },
    lakes: 0,
    rivers: 0,
    features: [],
    items: [],
    samples: [],
    links: [],
    courses: [],
  };
  const coordinator = await siteGeneration(world, undefined, { installation: kit });
  const initial = await coordinator.handle(siteDraft(root, draft), signal);
  assert(initial.kind === "Committed", JSON.stringify(initial));
  const policy: RegionalDiscoveryPolicy = {
    world: root.world,
    seed: root.seed,
    catalog: root.catalog,
    frame: siteFrame,
    capability: regionalSettlementCapability,
    partition: siteDiscoveryPartition,
    mode: "discover",
    regions: { min: [-180_000, -180_000], end: [180_000, 180_000] },
    blocked: [],
    maxSamples: 512,
    maxPages: 4,
    maxBytes: 1_800_000,
  };
  const reverse: DiscoveryEdgeInput = [edge[1], edge[0]];
  const permitted = await reviewSettlementHold(
    world,
    kit,
    policy,
    transpose ? reverse : edge,
    demand,
    id("hold"),
    signal,
  );
  const alternativeOrder = await reviewSettlementHold(
    world,
    kit,
    policy,
    transpose ? edge : reverse,
    demand,
    id("hold"),
    signal,
  );
  assert(permitted.kind === "Review", JSON.stringify(permitted));
  expect(alternativeOrder).toEqual(permitted);
  const hold = await reserveReviewedSettlement(world, permitted, signal);
  assert(hold.kind === "Committed", JSON.stringify(hold));
  const held = world.captureRootCheckpoint();
  return { world, root, permitted, held, policy };
}

it("prepares the same native dry strip in two unpainted far regions and never binds it", async () => {
  const kit = await installPinnedSiteProviders(nativeStandardPins, [settlementHoldSitePack]);
  const telemetry = new Telemetry("test.native-regional-bearing", false);
  const span = telemetry.start("held.dry.corridor");
  const makeServices = (channel: ReturnType<typeof transport>) => ({
    pool: channel.pool,
    telemetry,
    trace: telemetry.inject(span),
  });
  try {
    const origins = [];
    for (const config of [
      {
        seed: 771281,
        pitch: 4,
        edge: [
          [-91_001, 54_000],
          [-91_000, 54_000],
        ],
        transpose: false,
      },
      {
        seed: 472913,
        pitch: 4.5,
        edge: [
          [64_100, -86_000],
          [64_100, -85_999],
        ],
        transpose: true,
      },
    ] as const) {
      const { world, root, permitted, held, policy } = await open(
        kit,
        config.seed,
        config.pitch,
        config.edge,
        0,
        config.transpose,
      );
      const a = transport(telemetry, kit),
        b = transport(telemetry, kit);
      try {
        const near = await inspectHeldSettlementBearing(
          world,
          kit,
          permitted.edge,
          2000,
          makeServices(a),
          signal,
        );
        assert(near.kind === "BearingCandidate", JSON.stringify(near));
        const { evidence } = near;
        origins.push(evidence.originMm);
        const cold = WorldJournal.recover(root, structuredClone(held));
        const recovered = await inspectHeldSettlementBearing(
          cold,
          kit,
          permitted.edge,
          2000,
          makeServices(b),
          signal,
        );
        assert(recovered.kind === "BearingCandidate", JSON.stringify(recovered));
        expect(recovered.digest).toEqual(near.digest);
        expect(recovered.evidence).toEqual(evidence);
        expect(recovered.plots).toEqual(near.plots);
        expect(evidence.edge.axis).toBe(Number(config.transpose));
        expect(Math.hypot(...evidence.originMm) / 1000).toBeGreaterThan(5_000_000);
        expect(evidence.stationScans).toBe(512);
        expect(evidence.pages.length).toBeGreaterThanOrEqual(2);
        expect(evidence.pages.length).toBeLessThanOrEqual(policy.maxPages);
        // The existing serialized worker may evict its compact source
        // memo. A zero-output lookup can cause one exact cold rebind of
        // each remainder, but must not produce an intervening page.
        for (const channel of [a, b]) {
          expect(channel.packets.filter((bytes) => bytes > 0)).toHaveLength(evidence.pages.length);
          expect(channel.sent.length).toBeLessThanOrEqual(2 * evidence.pages.length - 1);
        }
        expect(a.detached()).toBe(true);
        expect(b.detached()).toBe(true);
        expect(near.plots).toHaveLength(2);
        expect(
          near.plots.every(({ item }) =>
            kit.stock.form(item.form)?.provider.startsWith("built:build."),
          ),
        ).toBe(true);
        expect(near.charge).toBeLessThan(policy.maxBytes);
        expect(faces(near.layouts.map((l) => l.stock.layer))).toBeGreaterThan(0);

        // Under the same real Havok backend as Player, an exact local ray
        // hits over each incident region, including the authentic page seam.
        await native((scene, physics) => {
          for (const item of recovered.layouts) {
            const shape = bakeSiteShape(scene, { ...item.stock.layer.collision, owner: null });
            const node = new TransformNode("proved-uncommitted-spine", scene);
            const body = new PhysicsBody(node, PhysicsMotionType.STATIC, false, scene);
            try {
              body.shape = shape;
              for (const station of [-0.18, -0.12, 0.12, 0.18]) {
                const p = config.transpose
                  ? new Vector3(0, 2, station)
                  : new Vector3(station, 2, 0);
                const ray = physics.raycast(p, new Vector3(p.x, -1, p.z));
                expect(ray.hasHit).toBe(true);
                expect(ray.body).toBe(body);
                expect(ray.hitPointWorld.y).toBeCloseTo(0.125, 5);
              }
            } finally {
              body.dispose();
              node.dispose();
              shape.dispose();
            }
          }
          return Promise.resolve();
        });
        if (process.env.SCENURGY_REPORT_SETTLEMENT === "1")
          console.log("held route", config.seed, {
            ...evidence,
            charge: near.charge,
            routeFaces: near.layouts.map(({ stock }) => faces([stock.layer])),
          });
        expect(world.captureRootCheckpoint()).toEqual(held);
        expect(cold.captureRootCheckpoint()).toEqual(held);
        expect(cold.read().asset(near.candidate)).toBeUndefined();
        expect((await restoreSite(cold, undefined, kit)).plan.districts).toBeUndefined();
      } finally {
        a.pool.dispose();
        b.pool.dispose();
      }
    }
    expect(origins[0]).not.toEqual(origins[1]);
  } finally {
    telemetry.finish(span, "ok");
  }
}, 25_000);

function faces(
  layers: readonly {
    readonly geometry: { readonly indices: ArrayLike<number> };
    readonly collision: { readonly indices: ArrayLike<number> };
  }[],
) {
  return layers.reduce(
    (n, s) => n + (s.geometry.indices.length + s.collision.indices.length) / 3,
    0,
  );
}

it("never treats a shifted ground face or untouched relief as a valid level bed", async () => {
  const kit = await installPinnedSiteProviders(nativeStandardPins, [settlementHoldSitePack]);
  const telemetry = new Telemetry("test.native-regional-refusal", false);
  const span = telemetry.start("held.dry.refused");
  const edge = [
    [-91_001, 54_000],
    [-91_000, 54_000],
  ] as const;
  let changed = false;
  const honest = transport(telemetry, kit),
    altered = transport(telemetry, kit, (message) => {
      if (changed || typeof message !== "object" || message === null || !("value" in message))
        return;
      const value = message.value as { readonly geometry?: SiteGeometry } | undefined;
      for (const batch of value?.geometry?.batches ?? []) {
        const part = batch.parts.find((p) => p.part === "ground");
        if (!part) continue;
        const y = 3 * Number(batch.indices[3 * part.firstFace]) + 1;
        batch.positions[y] = Number(batch.positions[y]) - 0.1;
        changed = true;
        break;
      }
    });
  const services = (channel: ReturnType<typeof transport>) => ({
    pool: channel.pool,
    telemetry,
    trace: telemetry.inject(span),
  });
  try {
    const flat = await open(kit, 771281, 4, edge, 0);
    // A wrong edge does not even send a compute request, and earlier approved
    // marks alone do not turn an altered transferred corner into source truth.
    await expect(
      inspectHeldSettlementBearing(
        flat.world,
        kit,
        id("not-held"),
        2000,
        services(altered),
        signal,
      ),
    ).resolves.toMatchObject({ kind: "Unresolved" });
    expect(altered.sent).toHaveLength(0);
    await expect(
      inspectHeldSettlementBearing(
        flat.world,
        kit,
        flat.permitted.edge,
        2000,
        services(altered),
        signal,
      ),
    ).resolves.toEqual({ kind: "Unresolved", reason: "IncompleteContext" });
    expect(changed).toBe(true);
    expect(flat.world.captureRootCheckpoint()).toEqual(flat.held);

    const raised = await open(kit, 1121231, 4, edge, 0.75);
    const shallow = await inspectHeldSettlementBearing(
      raised.world,
      kit,
      raised.permitted.edge,
      2000,
      services(honest),
      signal,
    );
    assert(shallow.kind === "NeedsEarthworks", JSON.stringify(shallow));
    expect(shallow.upperM - shallow.lowerM).toBeGreaterThan(0.01);
    expect(shallow.evidence.examinedFaces).toBeGreaterThan(0);
    if (process.env.SCENURGY_REPORT_SETTLEMENT === "1")
      console.log("in-place nonlevel ground", shallow);
    expect(raised.world.captureRootCheckpoint()).toEqual(raised.held);
  } finally {
    honest.pool.dispose();
    altered.pool.dispose();
    telemetry.finish(span, "ok");
  }
}, 25_000);

/** Actual unpainted native relief, automatic choice within the same v2
 * policy, explicit bounded structural consent and ordinary F11 publication.
 * The archived Terrain and its original neighboring pages never move. */
it.each([
  {
    seed: 1121231,
    pitch: 4,
    relief: 0.75,
    edge: [
      [-91_001, 54_000],
      [-91_000, 54_000],
    ] as const,
    width: 2000,
    axis: 0,
  },
  {
    seed: 472913,
    pitch: 4.5,
    relief: 0.53,
    edge: [
      [64_100, -86_000],
      [64_100, -85_999],
    ] as const,
    width: 2500,
    axis: 1,
  },
] as const)(
  "builds a shallow embedded roadway on untouched signed relief ($seed)",
  async ({ seed, pitch, relief, edge, width, axis }) => {
    const kit = await installPinnedSiteProviders(nativeStandardPins, [
      settlementHoldSitePack,
      nativeConnectSitePack,
      regionalFrontageSitePack,
      regionalEmbeddedBearingSitePack,
    ]);
    const telemetry = new Telemetry("test.embedded-regional-bearing", false);
    const span = telemetry.start("held.embedded.road");
    const lane = transport(telemetry, kit);
    const coldLane = transport(telemetry, kit);
    const service = (channel: typeof lane) => ({
      pool: channel.pool,
      trace: telemetry.inject(span),
      telemetry,
    });
    try {
      const { world, root, permitted, held } = await open(
        kit,
        seed,
        pitch,
        edge,
        relief,
        axis === 1,
      );
      const [ground] = world.read().occupancy(siteFrame, 20).assets;
      const claims = world.read().occupancy(siteFrame, 20).reservations;
      assert(ground && claims.length > 1);
      const limits = { maxExposedMm: 750, maxBuriedMm: 750 } as const;
      const tight = { maxExposedMm: 125, maxBuriedMm: 125 } as const;
      const measure = (request?: typeof limits | typeof tight) =>
        inspectHeldSettlementBearing(
          world,
          kit,
          permitted.edge,
          width,
          service(lane),
          signal,
          request && { embedded: request },
        );
      const strict = await measure();
      assert(strict.kind === "NeedsEarthworks", JSON.stringify(strict));
      await expect(measure(tight)).resolves.toMatchObject({ kind: "NeedsEarthworks" });
      const support = await measure(limits);
      assert(
        support.kind === "BearingCandidate" && support.embedded && support.frontage,
        JSON.stringify({
          kind: support.kind,
          evidence: "evidence" in support ? support.evidence : support,
        }),
      );
      const { section } = support.embedded;
      expect(section.upper - section.lower).toBeGreaterThan(literalScale * 0.01);
      expect(section.soleMm).toBeLessThan((section.lower / literalScale) * 1000);
      expect(section.topMm).toBeGreaterThan((section.upper / literalScale) * 1000);
      expect(support.evidence.pages).toEqual(strict.evidence.pages);
      expect(support.evidence.pages).toHaveLength(2);
      expect(support.evidence.stationScans).toBe(512);
      expect(support.charge).toBeLessThan(1_800_000);
      const review = (command: string, profile?: typeof limits | typeof tight) =>
        reviewRegionalFrontage(
          world,
          kit,
          permitted.edge,
          width,
          id(command),
          service(lane),
          signal,
          profile,
        );
      await expect(review("level-refuses")).resolves.toEqual({
        kind: "Unresolved",
        reason: "IncompleteContext",
      });
      const approval = await review("embedded-road", limits);
      assert(approval.kind === "Review", JSON.stringify(approval));
      expect(world.captureRootCheckpoint()).toEqual(held);
      const accepted = await submitRegionalFrontage(world, approval, signal);
      assert(accepted.kind === "Committed", JSON.stringify(accepted));
      const saved = world.captureRootCheckpoint();
      expect(saved.batches.at(-1)?.events.map(({ kind }) => kind)).toEqual([
        "Reservation.Use",
        "Entity.Genesis",
        "Asset.Bind",
        "Constraint.Append",
      ]);
      expect(saved.head.revision).toBe(3);
      expect(world.read().asset(ground.owner)).toBe(ground);
      for (const claim of claims) expect(world.read().reservation(claim.id)).toBe(claim);
      await expect(review("another-embedding", limits)).resolves.toMatchObject({
        kind: "Unresolved",
      });

      const cold = WorldJournal.recover(root, structuredClone(saved));
      const retained = await restoreRegionalFrontage(
        cold,
        kit,
        approval.owner,
        service(coldLane),
        signal,
      );
      assert(retained && retained.embedded && retained.contacts[0]);
      expect(retained.embedded).toEqual(support.embedded);
      expect(retained.asset).toEqual(world.read().asset(approval.owner));
      expect(retained.used).toEqual(world.read().reservationUse(approval.owner));
      expect(retained.witness.data.embedded).toEqual(support.embedded);
      expect(retained.frontage.worldMm[1]).toBe(section.topMm);
      const construction = validatePreparedAsset(retained.asset.recipe).construction;
      expect(construction.attachments[0]?.contract).toBe(raisedPavementSide);
      expect(construction.lods.map(({ ports }) => ports)).toEqual([["frontage"], ["frontage"]]);
      await expect(
        restoreRegionalFrontage(cold, kit, approval.owner, service(coldLane), signal, true),
      ).resolves.toBeUndefined();

      // Independently reopen both genuine old signed pages and compare their
      // full original fingerprints, not only the slope beneath the new asset.
      const base = await restoreSite(cold, undefined, kit);
      const field = planSiteFrontier(base.request, base.plan, kit.stock, kit);
      assert(field.kind === "Planned", JSON.stringify(field));
      const read = await openFrontierReader(
        coldLane.pool,
        base.request,
        field,
        telemetry,
        telemetry.inject(span),
        kit.metadata.lock,
      );
      const soils: { mesh: RouteMesh; origin: Cell }[] = [];
      for (const page of support.evidence.pages) {
        const { geometry } = await read(page.cell, signal);
        assert(geometry);
        expect(await fingerprint(geometry)).toBe(page.hash);
        const physical = await readSiteSurfaces(
          geometry,
          { size: frontierSide, cellSize: pitch, placed: [] },
          signal,
        );
        assert(physical?.contacts[0]);
        soils.push({ mesh: physical.contacts[0], origin: page.nativeMm });
      }
      const { originMm, fromMm, toMm } = support.evidence;
      const [x, z] = originMm;
      const roadMesh = retained.contacts[0];
      const seam =
        (Math.max(...soils.map(({ origin }) => origin[axis])) - originMm[axis]) / 1000 +
        (0.5 - frontierSide / 2) * pitch;
      // The independently decoded pieces still have exactly the same
      // original triangle vertices all along their shared nonlevel boundary.
      const boundary = ({ mesh, origin }: (typeof soils)[number]) => {
        const lateral = axis === 0 ? 1 : 0;
        const share = new Set<string>();
        for (const corner of mesh.indices) {
          const q = 3 * corner;
          if (
            Number(mesh.positions[q + 2 * axis]) + (origin[axis] - originMm[axis]) / 1000 ===
            seam
          )
            share.add(
              JSON.stringify([
                mesh.positions[q + 1],
                Number(mesh.positions[q + 2 * lateral]) +
                  (origin[lateral] - originMm[lateral]) / 1000,
              ]),
            );
        }
        return [...share].sort();
      };
      const [first, last] = soils;
      assert(first && last);
      expect(boundary(first).length).toBeGreaterThan(2);
      expect(boundary(first)).toEqual(boundary(last));
      const low = literalTick((fromMm[axis] - originMm[axis]) / 1000);
      const high = literalTick((toMm[axis] - originMm[axis]) / 1000);
      const half = literalTick(width / 2000);
      assert(low !== undefined && high !== undefined && half !== undefined);
      const local =
        axis === 0
          ? { x0: low, x1: high, z0: -half, z1: half }
          : { x0: -half, x1: half, z0: low, z1: high };
      const damaged = { ...roadMesh, indices: roadMesh.indices.slice(3) };
      expect(verifyEmbeddedSlab(damaged, local, section, signal)).toBe(false);
      await native((scene, physics) => {
        const allocated = [
          { mesh: roadMesh, dx: 0, dz: 0, owner: approval.owner },
          ...soils.map(({ mesh, origin }) => ({
            mesh,
            dx: (origin[0] - x) / 1000,
            dz: (origin[1] - z) / 1000,
            owner: ground.owner,
          })),
        ].map(({ mesh, owner, dx, dz }) => {
          const node = new TransformNode(owner, scene);
          node.position.set(dx, 0, dz);
          const shape = bakeSiteShape(scene, { ...mesh, owner });
          const body = new PhysicsBody(node, PhysicsMotionType.STATIC, false, scene);
          body.shape = shape;
          return { node, body, shape };
        });
        try {
          const originalSlope = [];
          const point = (along: number, side: number, y: number) =>
            axis === 0 ? new Vector3(seam + along, y, side) : new Vector3(side, y, seam + along);
          for (const along of [-6, -0.18, 0.18, 6]) {
            const roadHit = physics.raycast(point(along, 0, 2), point(along, 0, -1));
            expect(roadHit.body).toBe(allocated[0]?.body);
            expect(roadHit.hitPointWorld.y).toBeCloseTo(section.topMm / 1000, 5);
            const side = width / 2000 + 0.5;
            const soilHit = physics.raycast(point(along, side, 2), point(along, side, -1));
            expect(allocated.slice(1).some(({ body }) => soilHit.body === body)).toBe(true);
            originalSlope.push(soilHit.hitPointWorld.y);
          }
          expect(Math.max(...originalSlope) - Math.min(...originalSlope)).toBeGreaterThan(0.01);
        } finally {
          for (const { node, shape, body } of allocated) {
            body.dispose();
            shape.dispose();
            node.dispose();
          }
        }
        return Promise.resolve();
      });
      expect(cold.captureRootCheckpoint()).toEqual(saved);
      if (process.env.SCENURGY_REPORT_SETTLEMENT === "1")
        console.log("embedded unpainted road", {
          origin: support.evidence.originMm,
          section,
          clippedM: [section.lower / literalScale, section.upper / literalScale],
          charge: support.charge,
          bytes: support.evidence.pageBytes,
          pages: support.evidence.pages.map(({ cell }) => cell),
        });
    } finally {
      lane.pool.dispose();
      coldLane.pool.dispose();
      telemetry.finish(span, "ok");
    }
  },
  30_000,
);

/** Two indexed facets on an analytically known inclined plane. The
 * clipping receiver must not use adjacent outside corners as bed extrema. */
it("measures clipped regional bearing bands across signed translation and unequal slopes", () => {
  const limits = { maxExposedMm: 1000, maxBuriedMm: 1000 };
  const levelM = Array.from({ length: 161 }, (_, i) => (i - 80) / 8);
  let invalid = 0;
  for (let i = 0; i < 128; ++i) {
    const x = (i % 11) - 6;
    const z = (i % 17) - 8;
    const offset = (i - 64) / 16;
    const slopeX = ((i % 9) - 4) / 16;
    const slopeZ = ((i % 13) - 6) / 16;
    const y = (a: number, b: number) => offset + slopeX * (a - x) + slopeZ * (b - z);
    const ground = {
      positions: Float32Array.from([
        ...[x, y(x, z), z],
        ...[x, y(x, z + 4), z + 4],
        ...[x + 4, y(x + 4, z + 4), z + 4],
        ...[x + 4, y(x + 4, z), z],
      ]),
      indices: Uint16Array.from([0, 1, 2, 0, 2, 3]),
    };
    const box = {
      x0: literalScale * (x + 0.25),
      x1: literalScale * (x + 1.75),
      z0: literalScale * (z + 0.75),
      z1: literalScale * (z + 3.5),
    };
    const values = [x + 0.25, x + 1.75].flatMap((a) =>
      [z + 0.75, z + 3.5].map((b) => y(a, b) * literalScale),
    );
    const expected = { lower: Math.min(...values), upper: Math.max(...values) };
    const actual = literalFaces(ground, box, 2);
    assert(typeof actual !== "string");
    expect(observeGroundBand(actual.faces, box)).toEqual(expected);
    expect(observeGroundBand(actual.faces.slice(1), box)).toBe("IncompleteContext");
    const section = selectEmbeddedSection(expected, limits);
    // A small exhaustive oracle tests both feasible and steep refusals
    // independently of how the interval selector chooses its lattice planes.
    const lo = expected.lower / literalScale;
    const hi = expected.upper / literalScale;
    const possible = levelM.some(
      (bottom) =>
        lo - bottom >= 0.125 &&
        hi - bottom <= 1 &&
        levelM.some((top) => top - hi >= 0.125 && top - lo <= 1 && top - bottom <= 1.5),
    );
    expect(!!section).toBe(possible);
    if (section) {
      expect(section.soleMm / 1000).toBeLessThan(lo);
      expect(section.topMm / 1000).toBeGreaterThan(hi);
    } else ++invalid;
  }
  expect(invalid).toBeGreaterThan(0);
  expect(invalid).toBeLessThan(128);
});

/** Require a real Buildings foundation and aperture, not a detached same-height substitute. */
it.each([
  [
    472913,
    4.5,
    0.53,
    2500,
    [
      [64_100, -86_000],
      [64_100, -85_999],
    ],
    true,
    true,
  ],
  [
    771281,
    4,
    0.48,
    2000,
    [
      [-91_001, 54_000],
      [-91_000, 54_000],
    ],
    false,
    true,
  ],
  [
    1121231,
    4,
    0.75,
    2000,
    [
      [-91_001, 54_000],
      [-91_000, 54_000],
    ],
    false,
    false,
  ],
] as const)(
  "reaches an actual held native Buildings threshold from a raised regional road (%i @ %i)",
  async (seed, pitch, relief, width, edge, transpose, fitsPage) => {
    const kit = await installPinnedSiteProviders(nativeStandardPins, [
      settlementHoldSitePack,
      nativeConnectSitePack,
      regionalFrontageSitePack,
      regionalEmbeddedBearingSitePack,
      regionalLotSitePack,
    ]);
    const telemetry = new Telemetry("test.raised-regional-lot", false);
    const span = telemetry.start("raised-road.seat-and-threshold");
    const lane = transport(telemetry, kit),
      coldLane = transport(telemetry, kit);
    const services = (channel: typeof lane) => ({
      pool: channel.pool,
      telemetry,
      trace: telemetry.inject(span),
    });
    const limits = { maxExposedMm: 750, maxBuriedMm: 750, gradePermille: 150 };
    try {
      const { world, root, permitted } = await open(kit, seed, pitch, edge, relief, transpose);
      const [tract] = world.read().occupancy(siteFrame, 20).assets;
      const claims = world.read().occupancy(siteFrame, 20).reservations;
      assert(tract && claims.length > 1);
      const paved = await reviewRegionalFrontage(
        world,
        kit,
        permitted.edge,
        width,
        id("raised-housing-road"),
        services(lane),
        signal,
        { maxExposedMm: 750, maxBuriedMm: 750 },
      );
      assert(paved.kind === "Review", JSON.stringify(paved));
      const built = await submitRegionalFrontage(world, paved, signal);
      assert(built.kind === "Committed", JSON.stringify(built));
      const road = world.read().asset(paved.owner),
        used = world.read().reservationUse(paved.owner);
      assert(road && used);
      const prior = world.captureRootCheckpoint();
      const review = (nonce: string, profile?: typeof limits) =>
        reviewRegionalLot(world, kit, road.owner, id(nonce), services(lane), signal, profile);
      await expect(review("not-level")).resolves.toMatchObject({ kind: "Unresolved" });
      await expect(
        review("burial-forbidden", { ...limits, maxBuriedMm: 125 }),
      ).resolves.toMatchObject({ kind: "Unresolved" });
      const measured = await measureRegionalLot(
        world,
        kit,
        road.owner,
        services(lane),
        signal,
        undefined,
        limits,
      );
      if (!fitsPage) {
        expect(measured).toMatchObject({
          kind: "Unresolved",
          reason: "Ground",
          diagnostics: { stage: "outside-page", footprint: "foundation" },
        });
        await expect(review("refuse-unread-adjacent-footing", limits)).resolves.toMatchObject({
          kind: "Unresolved",
        });
        // An ordinary unqualified hold cannot be upgraded to a pair just
        // by a plausible hash. The physical cross-page refusal leaves the
        // accepted prior road in place, and no second source is read.
        const sent = lane.sent.length;
        await expect(
          reviewRegionalRaisedPair(
            world,
            kit,
            permitted.edge,
            "0".repeat(64),
            id("cannot-promote-outside-page"),
            services(lane),
            signal,
          ),
        ).resolves.toMatchObject({
          kind: "Unresolved",
          reason: "IncompleteContext",
        });
        expect(lane.sent).toHaveLength(sent);
        expect(world.captureRootCheckpoint().batches).toEqual(prior.batches);
        expect(world.read().occupancy(siteFrame, 20).assets).toHaveLength(2);
        return;
      }
      await expect(
        measureRegionalLot(world, kit, road.owner, services(lane), signal, undefined, {
          ...limits,
          gradePermille: 100,
        }),
      ).resolves.toMatchObject({
        kind: "Unresolved",
        reason: "Ground",
        diagnostics: { stage: "endpoint-grade" },
      });
      assert(
        measured.kind === "Measured" && measured.retaining,
        JSON.stringify(measured.kind === "Measured" ? measured.from : measured),
      );
      if (process.env.SCENURGY_REPORT_SETTLEMENT === "1")
        console.log("raised threshold", {
          system: measured.row.provider,
          section: measured.retaining.section,
          from: measured.from,
          to: measured.near.target,
          bed: measured.retaining.bedMm,
          charge: measured.charge,
        });
      expect(measured.row.type).toBe("built:Dwelling");
      expect(measured.from[2] - measured.near.target[2]).toBe(1);
      expect(measured.near.target[1] - measured.from[1]).toBe(0.125);
      expect(measured.retaining.section.topMm / 1000).toBe(measured.near.target[1] - 0.125);
      const reviewed = await review("dwelling-with-seat", limits);
      assert(reviewed.kind === "Review", JSON.stringify(reviewed));
      expect(world.captureRootCheckpoint()).toEqual(prior);
      const accepted = await submitRegionalLot(world, reviewed, signal);
      assert(accepted.kind === "Committed", JSON.stringify(accepted));
      const saved = world.captureRootCheckpoint();
      expect(saved.head.revision).toBe(4);
      expect(world.read().asset(road.owner)).toBe(road);
      expect(world.read().reservationUse(road.owner)).toBe(used);
      expect(world.read().asset(tract.owner)).toBe(tract);
      for (const claim of claims) expect(world.read().reservation(claim.id)).toBe(claim);
      const cold = WorldJournal.recover(root, structuredClone(saved));
      const kept = await restoreRegionalLot(cold, kit, reviewed.owner, services(coldLane), signal);
      assert(kept?.checked.retaining);
      expect(kept.asset).toEqual(cold.read().asset(reviewed.owner));
      expect(kept.checked.near.target).toEqual(kept.checked.far.target);
      expect(kept.checked.retaining.section).toEqual(measured.retaining.section);
      expect(kept.contacts.map(({ id: part }) => part)).toEqual([
        "premises",
        "threshold-link",
        "retaining-foundation",
      ]);
      expect(validatePreparedAsset(kept.asset.recipe).construction.attachments[0]?.contract).toBe(
        raisedPavementSide,
      );
      const selected = kept.checked;
      const retainingSeat = selected.retaining;
      assert(retainingSeat);
      const ownUse = cold.read().reservationUse(kept.asset.owner);
      assert(ownUse);
      const axis = selected.port.outward[0] === 0 ? 1 : 0;
      const over = selected.port.outward[axis] > 0;
      expect(ownUse.bounds[over ? "min" : "max"][axis]).toBe(
        used.bounds[over ? "max" : "min"][axis],
      );
      expect(ownUse.witness).toBe(used.witness);
      // Cook the recovered authoritative buffers, not a mock plane: the
      // actual player capsule must move uphill through the separate ramp,
      // reach the Buildings apron, then descend to the retained parent road.
      await native((scene, physics) => {
        const owners = new Map<PhysicsBody, ReturnType<typeof id>>();
        const retire: (() => void)[] = [];
        let tick = 0;
        const start = selected.from[2] + 0.63;
        const end = selected.near.target[2] - 0.53;
        const ramp = id("physically-raised-splice"),
          plate = id("physically-retained-plate");
        const domain = (): SolidRayDomain => ({
          frame: siteFrame,
          epoch: 1,
          tick,
          owners,
          covered: { min: [-3, -2, end - 1], max: [3, 5, start + 1] },
        });
        const walk = createGroundedTraversal(scene, domain, siteWalker);
        try {
          for (const [owner, mesh] of [
            [tract.owner, selected.soil.collision],
            [road.owner, selected.roadContact],
            [plate, retainingSeat.plate.collision],
            [ramp, selected.near.join.collision],
            [kept.asset.owner, selected.near.contact],
          ] as const) {
            const node = new TransformNode(owner, scene);
            const shape = bakeSiteShape(scene, { ...mesh, owner });
            const body = new PhysicsBody(node, PhysicsMotionType.STATIC, false, scene);
            body.shape = shape;
            owners.set(body, owner);
            retire.push(() => {
              body.dispose();
              shape.dispose();
              node.dispose();
            });
          }
          for (const [probe, owner, y] of [
            [start, road.owner, selected.from[1]],
            [
              (selected.from[2] + selected.near.target[2]) / 2,
              ramp,
              (selected.from[1] + selected.near.target[1]) / 2,
            ],
            [end, kept.asset.owner, selected.near.target[1]],
          ] as const) {
            const hit = physics.raycast(new Vector3(0, 1.5, probe), new Vector3(0, -1, probe));
            expect(hit.body && owners.get(hit.body)).toBe(owner);
            expect(hit.hitPointWorld.y).toBeCloseTo(y, 5);
          }
          // Reset takes the actual capsule centre, not feet height. Drop
          // from within its existing certified ground-search band.
          const startY = selected.from[1] + siteWalker.height / 2 + siteWalker.skinMetres + 0.2;
          const placed = walk.reset(domain(), [0, startY, start]);
          assert(placed.kind === "Placed", JSON.stringify(placed));
          expect(placed.pose.support).toBe(road.owner);
          const crossed = new Set<string>();
          const travel = (a: number, b: number) => {
            const steps = Math.ceil(Math.abs(b - a) / siteWalker.stepMetres);
            for (let i = 0; i < steps; ++i) {
              tick++;
              const next = walk.step(domain(), [0, (b - a) / (steps * siteWalker.stepMetres)]);
              assert(next.kind === "Moved", JSON.stringify({ tick, next }));
              crossed.add(next.pose.support);
            }
          };
          travel(start, end);
          expect(walk.snapshot()?.support).toBe(kept.asset.owner);
          travel(end, start);
          expect(walk.snapshot()?.support).toBe(road.owner);
          expect(crossed).toContain(ramp);
          expect(tick).toBeGreaterThan(30);
        } finally {
          walk.dispose();
          for (const free of retire) free();
        }
        return Promise.resolve();
      });
      expect(cold.captureRootCheckpoint()).toEqual(saved);
    } finally {
      lane.pool.dispose();
      coldLane.pool.dispose();
      telemetry.finish(span, "ok");
    }
  },
  30_000,
);
