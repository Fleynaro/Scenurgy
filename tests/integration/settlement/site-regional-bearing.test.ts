import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { PhysicsMotionType } from "@babylonjs/core/Physics/v2/IPhysicsEnginePlugin";
import { PhysicsBody } from "@babylonjs/core/Physics/v2/physicsBody";
import { assert, expect, it } from "vitest";
import { parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import type { SiteGeometry, SiteSketch } from "@scenurgy/settlement-pack";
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
import { bakeSiteShape } from "../../../apps/client/rendering/site/native-ground";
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
