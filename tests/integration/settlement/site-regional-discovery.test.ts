import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { PhysicsBody } from "@babylonjs/core/Physics/v2/physicsBody";
import { PhysicsMotionType } from "@babylonjs/core/Physics/v2/IPhysicsEnginePlugin";
import { assert, expect, it } from "vitest";
import { canonicalHash, canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import type { Cell, SiteSample, SiteSketch } from "@scenurgy/settlement-pack";
import {
  discoverySide,
  regionalCrossingCapability,
  siteDiscoveryPartition,
  type DiscoveryEdgeInput,
  type RegionalCrossingTrial,
  type RegionalDiscoveryPolicy,
} from "@scenurgy/settlement-pack/regional-discovery";
import {
  buildFrontierBlock,
  frontierSide,
  planSiteFrontier,
  siteFrontierVersion,
} from "@scenurgy/settlement-pack/frontier";
import { restoreSite, siteDraft, siteFrame } from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { Telemetry } from "@scenurgy/telemetry";
import { crossingIntent } from "../../../apps/client/compute/site/crossing-intent";
import { crossingReply } from "../../../apps/client/compute/site/crossing-readback";
import { packetHash, type CrossingWork } from "../../../apps/client/compute/site/packet";
import { executeSiteWork } from "../../../apps/client/compute/site/worker";
import {
  prepareCrossingPreview,
  reviewCrossingPreview,
} from "../../../apps/client/composition/site-preview";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { bundledSite } from "../../../apps/client/composition/site-installation";
import { proposeSiteDiscovery } from "../../../apps/client/composition/site-discovery";
import { fingerprint } from "../../../apps/client/rendering/site/display-hash";
import { bakeSiteShape, siteWalker } from "../../../apps/client/rendering/site/native-ground";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { createGroundedTraversal } from "../../../apps/client/physics/traversal";
import type { SolidRayDomain } from "../../../apps/client/physics/physical-ray";
import { native } from "../physics/static-contact-scene";

const signal = new AbortController().signal;
const id = (name: string) => parseDurableId("discovery:" + name, "");
type Candidate = Extract<RegionalCrossingTrial, { readonly kind: "Candidate" }>;

/** The view does not mount these bodies. This test-only native realm observes
 * the detached, exact indexed trial (not an active Standard window). */
async function walkTrial(candidate: Candidate, pitch: number) {
  const [first] = candidate.stations,
    end = candidate.stations.at(-1),
    anchor = candidate.receipts[0]?.cell;
  assert(first && end && anchor);
  const metres = (p: Cell): Cell => [
    (p[0] + 0.5 - (anchor[0] + 0.5) * frontierSide) * pitch,
    (p[1] + 0.5 - (anchor[1] + 0.5) * frontierSide) * pitch,
  ];
  const start = metres(first.at),
    goal = metres(end.at),
    length = frontierSide * pitch;
  await native(async (scene, physics) => {
    const owned = new Map<PhysicsBody, ReturnType<typeof id>>();
    const cleanup: (() => void)[] = [];
    let tick = 0;
    const current = (): SolidRayDomain => ({
      frame: id("private-observation"),
      epoch: 1,
      tick,
      owners: owned,
      covered: {
        min: [Math.min(start[0], goal[0]) - 1, -10, Math.min(start[1], goal[1]) - 1],
        max: [Math.max(start[0], goal[0]) + 1, 20, Math.max(start[1], goal[1]) + 1],
      },
    });
    const controller = createGroundedTraversal(scene, current, siteWalker);
    try {
      for (const { cell, geometry } of candidate.receipts) {
        const surface = await readSiteSurfaces(
          geometry,
          { size: frontierSide, cellSize: pitch, placed: [] },
          signal,
        );
        assert(surface?.contacts.length === 1);
        const [stock] = surface.contacts;
        assert(stock?.owner === null);
        const shape = bakeSiteShape(scene, stock);
        const root = new TransformNode("test-only regional proposal", scene);
        root.position.set((cell[0] - anchor[0]) * length, 0, (cell[1] - anchor[1]) * length);
        root.computeWorldMatrix(true);
        const body = new PhysicsBody(root, PhysicsMotionType.STATIC, false, scene);
        body.shape = shape;
        owned.set(body, id(["page", ...cell].join(":")));
        cleanup.push(() => {
          body.dispose();
          shape.dispose();
          root.dispose();
        });
      }
      const placed = controller.reset(current(), [start[0], first.surface + 1.0, start[1]]);
      assert(placed.kind === "Placed", JSON.stringify(placed));
      const supports = new Set<string>();
      const walk = (to: Cell) => {
        const pose = controller.snapshot();
        assert(pose);
        const dx = to[0] - pose.centre[0],
          dz = to[1] - pose.centre[2];
        const n = Math.ceil(Math.hypot(dx, dz) / siteWalker.stepMetres);
        for (let i = 0; i < n; i++) {
          tick++;
          const hit = controller.step(current(), [
            dx / (n * siteWalker.stepMetres),
            dz / (n * siteWalker.stepMetres),
          ]);
          assert(hit.kind === "Moved", JSON.stringify({ i, n, hit }));
          supports.add(hit.pose.support);
        }
        const at = controller.snapshot();
        assert(at);
        expect(at.centre[0]).toBeCloseTo(to[0], 4);
        expect(at.centre[2]).toBeCloseTo(to[1], 4);
      };
      walk(goal);
      walk(start);
      expect(controller.snapshot()?.centre[1]).toBeCloseTo(placed.pose.centre[1], 4);
      expect(supports.size).toBeGreaterThan(1);
      expect(tick).toBeGreaterThan(100);
    } finally {
      controller.dispose();
      for (const dispose of cleanup.reverse()) dispose();
    }
    expect(physics.getBodies()).toHaveLength(0);
  });
}

it.each([
  { seed: 809253, pitch: 4.125, transpose: false },
  { seed: 461871, pitch: 5.375, transpose: true },
])(
  "prepares a new dry-to-dry crossing on unchanged far drainage, seed $seed",
  async ({ seed, pitch, transpose }) => {
    const at = (x: number, z: number): Cell => (transpose ? [z, x] : [x, z]);
    const size = 25;
    const samples: SiteSample[] = [];
    // The old survey says where its river leaves. It requests no road or
    // crossing, at the survey or a million stations downstream.
    for (let i = 0; i < size; i++)
      for (const [x, z] of [
        [0, i],
        [size - 1, i],
        [i, 0],
        [i, size - 1],
      ] as const)
        if (x !== discoverySide && ((x > 0 && x < size - 1) || (z > 0 && z < size - 1)))
          samples.push({ at: at(x, z), layer: "water", value: 0 });
    const kit = await bundledSite();
    const root = {
      world: id("world"),
      timeline: id("main"),
      catalog: kit.metadata.lock,
      seed: parseWorldSeed(seed),
      revision: 0,
      writerEpoch: 1,
      nextSequence: 1,
    };
    const sketch: SiteSketch = {
      cellSize: pitch,
      size,
      relief: 0.75,
      vegetation: 0.17,
      style: { hue: 65, period: 0.43, richness: 0.6 },
      samples,
      items: [],
      links: [],
      courses: [],
      lakes: 0,
      rivers: 0,
      features: [{ id: "meltwater", kind: "river" }],
    };
    const world = new WorldJournal(root);
    const gateway = await installedWorldGeneration();
    const generated = await gateway.handle(world, canonicalJson(siteDraft(root, sketch)), signal);
    assert(generated.kind === "Committed", JSON.stringify(generated));
    const before = world.captureRootCheckpoint();
    const cold = WorldJournal.recover(root, structuredClone(before));
    const { request, plan } = await restoreSite(cold, undefined, kit);
    const source = planSiteFrontier(request, plan, kit.stock, kit);
    assert(source.kind === "Planned");
    const stream = source.ports.find((p) => p.feature === "meltwater" && p.y === 0);
    assert(stream?.kind === "river");
    const station = (transpose ? stream.out[0] : stream.out[1]) * 1_000_003;
    expect(Math.abs(station * pitch)).toBeGreaterThan(1_000_000);
    const region = Math.floor(station / discoverySide);
    const edge: DiscoveryEdgeInput = [at(0, region), at(1, region)];
    const policy: RegionalDiscoveryPolicy = {
      world: root.world,
      frame: siteFrame,
      catalog: root.catalog,
      seed: root.seed,
      capability: regionalCrossingCapability,
      partition: siteDiscoveryPartition,
      mode: "discover",
      regions: { min: at(0, region), end: at(2, region + 1) },
      blocked: [],
      maxBytes: 3 * 1024 * 1024,
      maxSamples: 1000,
      maxPages: 3,
    };
    const entrance = at(12, station);
    const input = { entrance };
    const answer = await proposeSiteDiscovery(world, policy, edge, input, signal);
    assert(answer.kind === "Candidate", JSON.stringify(answer));
    expect(answer.stations[0]?.at).toEqual(entrance);
    const wet = answer.stations.filter((s) => s.wet);
    expect(wet.length).toBeGreaterThan(0);
    expect(answer.channel).toBe(stream.id);
    expect(answer.receipts.length).toBeGreaterThanOrEqual(2);
    expect(answer.samples).toBeLessThan(450);
    expect(answer.bytes).toBeLessThan(policy.maxBytes);
    for (const { at, ground, wet } of answer.stations)
      expect(source.sample(...at)).toMatchObject({
        y: ground,
        water: wet,
        road: false,
        bridge: false,
      });

    if (!transpose) {
      const draft = { entrance, axis: 0 as const, cut: discoverySide };
      const intent = crossingIntent(policy, cold.head(), draft);
      const [carrier] = cold.read().occupancy(siteFrame, 2).assets;
      assert(intent && carrier);
      const reviewHash = await canonicalHash(intent.document);
      const transport = new Telemetry("test.crossing-worker", false);
      const trace = transport.inject(transport.start("test.crossing"));
      const send = async (body: CrossingWork) => {
        const bytes = new TextEncoder().encode(canonicalJson({ ...body, catalog: root.catalog }));
        return executeSiteWork(
          {
            kind: "site.work",
            version: 1,
            trace,
            packet: bytes.buffer,
            hash: await packetHash(bytes.buffer),
          },
          transport,
          signal,
          kit,
        );
      };
      const reviewed: CrossingWork = {
        op: "frontier.crossing",
        version: siteFrontierVersion,
        recipe: carrier.recipe,
        review: intent.document,
        reviewHash,
      };
      const packet = await send(reviewed);
      expect(packet.transfer.length).toBeGreaterThan(0);
      const decoded = crossingReply(
        packet.output.value,
        carrier.recipe.digest,
        reviewHash,
        intent,
        source,
        signal,
      );
      assert(decoded.kind === "Candidate");
      expect(decoded.digest).toBe(answer.digest);
      expect(decoded.bytes).toBe(answer.bytes);
      const wider = { ...reviewed.review, policy: { ...reviewed.review.policy, maxPages: 4 } };
      await expect(
        send({ ...reviewed, review: wider, reviewHash: await canonicalHash(wider) }),
      ).rejects.toThrow("Foreign crossing scope");
      await expect(
        send({ ...reviewed, recipe: { ...reviewed.recipe, digest: "0".repeat(64) } }),
      ).rejects.toThrow("bound terrain owner");
      const other = crossingIntent(
        {
          world: root.world,
          frame: siteFrame,
          catalog: root.catalog,
          seed: parseWorldSeed(seed + 1),
        },
        cold.head(),
        draft,
      );
      assert(other);
      await expect(
        send({
          ...reviewed,
          review: other.document,
          reviewHash: await canonicalHash(other.document),
        }),
      ).rejects.toThrow("bound terrain owner");
      expect(() =>
        crossingReply(
          {
            reviewHash,
            source: carrier.recipe.digest,
            trial: { ...decoded, stations: [...decoded.stations].reverse() },
          },
          carrier.recipe.digest,
          reviewHash,
          intent,
          source,
          signal,
        ),
      ).toThrow("Invalid detached crossing contract");
      expect(() =>
        crossingReply(
          {
            reviewHash,
            source: carrier.recipe.digest,
            trial: { kind: "Refused", reason: "Grade" },
          },
          carrier.recipe.digest,
          reviewHash,
          intent,
          source,
          signal,
        ),
      ).toThrow("Unchecked crossing refusal");
      const live = await reviewCrossingPreview(cold, draft, signal);
      assert(live);
      await expect(
        prepareCrossingPreview(cold, { ...live }, signal, () => {
          throw Error("Foreign copy was dispatched");
        }),
      ).resolves.toEqual({ kind: "Refused", reason: "Stale" });
      await expect(
        prepareCrossingPreview(world, live, signal, () => {
          throw Error("Foreign World was dispatched");
        }),
      ).resolves.toEqual({ kind: "Refused", reason: "Stale" });
    }

    const reopened = await proposeSiteDiscovery(cold, policy, [edge[1], edge[0]], input, signal);
    assert(reopened.kind === "Candidate", JSON.stringify(reopened));
    expect(reopened.digest).toBe(answer.digest);
    expect(reopened.edgeKey).toBe(answer.edgeKey);
    expect(reopened.stations).toEqual(answer.stations);
    await expect(
      Promise.all(reopened.receipts.map(({ geometry }) => fingerprint(geometry))),
    ).resolves.toEqual(
      await Promise.all(answer.receipts.map(({ geometry }) => fingerprint(geometry))),
    );
    // The original signed reader never saw the experimental stock.
    for (const { cell } of reopened.receipts)
      expect(
        buildFrontierBlock(source, cell).geometry?.batches.every((b) =>
          b.parts.every(({ part }) => part !== "path" && part !== "bridge-deck"),
        ),
      ).toBe(true);
    await walkTrial(reopened, pitch);

    const [barrier] = wet;
    assert(barrier);
    const closed = {
      ...policy,
      blocked: [{ min: barrier.at, end: [barrier.at[0] + 1, barrier.at[1] + 1] as const }],
    };
    for (const [rules, demand, reason] of [
      [closed, input, "Closed"],
      [{ ...policy, mode: "forbid" }, input, "Forbidden"],
      [{ ...policy, mode: "preserve" }, input, "Preserved"],
      [{ ...policy, seed: parseWorldSeed(seed + 1) }, input, "Scope"],
      [{ ...policy, maxSamples: 2 }, input, "BudgetExceeded"],
      [{ ...policy, maxBytes: 8192 }, input, "BudgetExceeded"],
      [policy, { ...input, gradePermille: 0 }, "Grade"],
    ] as const) {
      await expect(proposeSiteDiscovery(cold, rules, edge, demand, signal)).resolves.toEqual({
        kind: "Refused",
        reason,
      });
    }
    expect(cold.captureRootCheckpoint()).toEqual(before);
    expect(world.captureRootCheckpoint()).toEqual(before);
  },
  30_000,
);
