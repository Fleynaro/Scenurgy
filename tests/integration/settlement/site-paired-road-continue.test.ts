import { readFile } from "node:fs/promises";
import { assert, expect, it, vi } from "vitest";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { Scene } from "@babylonjs/core/scene";
import {
  canonicalHash,
  canonicalJson,
  freezeData,
  parseDurableId,
  parseWorldSeed,
  type Vec3,
} from "@scenurgy/contracts";
import type { Cell, SiteBatch } from "@scenurgy/settlement-pack";
import {
  buildFrontierBlock,
  centeredSiteClaimChart,
  frontierOrigin,
  frontierSide,
  siteChartPointMm,
  siteFrontierVersion,
} from "@scenurgy/settlement-pack/frontier";
import {
  regionalSettlementCapability,
  siteDiscoveryPartition,
} from "@scenurgy/settlement-pack/regional-discovery";
import {
  restoreSite,
  siteDraft,
  siteFrame,
  siteGeneration,
} from "@scenurgy/settlement-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import { reserveReviewedSettlement } from "../../../apps/client/composition/settlement-hold";
import { regionalRoadCompanionCatalog } from "../../../apps/client/composition/site/regional-companion.edition";
import {
  neighborRoadWitnessType,
  reviewNeighborRoadGrant,
} from "../../../apps/client/composition/site/regional-neighbor-grants";
import {
  pairedRegionalScope,
  type RegionalSelectionPolicy,
} from "../../../apps/client/composition/site/regional-selection";
import { reviewIndependentlyGrantedRoad } from "../../../apps/client/composition/site/regional-split-frontage";
import { submitRegionalFrontage } from "../../../apps/client/composition/site/regional-frontage";
import { siteForLock } from "../../../apps/client/composition/site-installation";
import { materializeSite } from "../../../apps/client/compute/site";
import { workerRoadSeats } from "../../../apps/client/compute/road-seats";
import { companionWorkerTransport } from "./companion-worker-transport";
import { createSolidRayQuery } from "../../../apps/client/physics/physical-ray";
import { readPlayerSiteCompanions } from "../../../apps/client/player/capabilities/site.player";
import { upload } from "../../../apps/client/rendering/site/batch-upload";
import {
  planCompanionField,
  prepareCompanionPage,
} from "../../../apps/client/rendering/site/companion-page";
import { openFrontier } from "../../../apps/client/rendering/site/frontier-range";
import type { ResidentWindow } from "../../../apps/client/rendering/site/walk-window";
import { transport } from "../assets/site-transport";
import { continueSaved } from "../spatial/signed-companion-continue";

const dispatch = (name: string) => parseDurableId("paired-companion:" + name, "");

it("resumes two independently granted roads in their far native window with distinct solid owners", async () => {
  const life = new AbortController(),
    signal = life.signal,
    kit = await siteForLock(regionalRoadCompanionCatalog);
  const root = {
    world: parseDurableId("player:world-824d4be9-0000-4000-8000-12bca8ac01ef", ""),
    timeline: parseDurableId("player:root-824d4be9-0000-4000-8000-12bca8ac01ef", ""),
    seed: parseWorldSeed(771281),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
    catalog: kit.metadata.lock,
  };
  const world = new WorldJournal(root);
  const ordinary = await siteGeneration(world, undefined, { installation: kit });
  assert(
    (
      await ordinary.handle(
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
      )
    ).kind === "Committed",
  );
  const policy: RegionalSelectionPolicy = {
    discovery: {
      ...root,
      frame: siteFrame,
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
  const chosen = await pairedRegionalScope(
    policy.discovery,
    policy.discovery,
    [-91_023, 54_008],
    signal,
  );
  assert(chosen.kind === "Scoped");
  const sides = [chosen.edge.upper, chosen.edge.lower] as const;
  const telemetry = new Telemetry("test.paired-companion", false),
    span = telemetry.start("ordinary.continue"),
    trace = telemetry.inject(span);
  const delivered = new Set<string>();
  const observe = (reply: unknown) => {
    if (reply === null || typeof reply !== "object" || !("value" in reply)) return;
    const pages: readonly unknown[] = Array.isArray(reply.value) ? reply.value : [reply.value];
    for (const page of pages)
      if (page && typeof page === "object" && "cell" in page && Array.isArray(page.cell))
        delivered.add(page.cell.join(":"));
  };
  const benchmark = process.env.SCENURGY_COMPANION_WORKERS;
  const compare =
    benchmark === "1" || benchmark === "2"
      ? companionWorkerTransport(benchmark === "1" ? 1 : 2, observe)
      : undefined;
  const lane = compare ?? transport(telemetry, kit, observe);
  const services = {
    telemetry,
    trace,
    pool: { prepareAfterAdmission: lane.pool },
    ...(compare && { prepareThroughSeats: workerRoadSeats(lane.pool, telemetry, trace, true) }),
  };

  let range: ResidentWindow | undefined;
  const engine = new NullEngine(),
    scene = new Scene(engine),
    physics = vi.spyOn(Scene.prototype, "enablePhysics");
  scene.useRightHandedSystem = true;

  try {
    for (const [i, at] of sides.entries()) {
      const ask = await reviewNeighborRoadGrant(
        world,
        kit,
        policy,
        at,
        dispatch("right." + String(i)),
        services,
        signal,
      );
      assert(ask.kind === "Review", canonicalJson(ask));
      assert((await reserveReviewedSettlement(world, ask, signal)).kind === "Committed");
    }
    const owners = [];
    for (const [i, at] of sides.entries()) {
      const ask = await reviewIndependentlyGrantedRoad(
        world,
        kit,
        policy,
        at,
        dispatch("pavement." + String(i)),
        services,
        signal,
      );
      assert(ask.kind === "Review", canonicalJson(ask));
      assert((await submitRegionalFrontage(world, ask, signal)).kind === "Committed");
      owners.push(ask.owner);
      if (i === 0) {
        const incomplete = await continueSaved(world.captureRootCheckpoint());
        await expect(
          readPlayerSiteCompanions(incomplete.capability, incomplete.journal, signal, {
            services,
          }),
        ).resolves.toBeUndefined();
      }
    }
    const [upper, lower] = owners;
    assert(upper && lower);
    const last = world.read().asset(lower);
    assert(last);
    expect(world.read().reservationUse(lower)?.obligation).not.toBe(
      world.read().reservationUse(upper)?.obligation,
    );
    const saved = world.captureRootCheckpoint();
    // The malformed terminal still decodes as a generic constraint/history
    // envelope. The independent native archive recheck must reject it.
    const malformed = {
      ...saved,
      batches: await Promise.all(
        saved.batches.map(async (batch) => ({
          ...batch,
          events: await Promise.all(
            batch.events.map(async (event) => {
              if (
                event.kind !== "Constraint.Append" ||
                event.constraint.type !== neighborRoadWitnessType ||
                event.constraint.revision !== saved.head.revision
              )
                return event;
              const data = freezeData({ ...event.constraint.data, seam: { unavailable: true } });
              return {
                ...event,
                constraint: { ...event.constraint, data, digest: await canonicalHash(data) },
              };
            }),
          ),
        })),
      ),
    };
    const refused = await continueSaved(malformed);
    await expect(
      readPlayerSiteCompanions(refused.capability, refused.journal, signal, { services }),
    ).resolves.toBeUndefined();

    const surveyed = await restoreSite(world, undefined, kit);
    const chart = centeredSiteClaimChart(surveyed.plan);
    assert(chart);
    const zero = siteChartPointMm(chart, [1, 1]);
    assert(zero);
    const [x, , z] = last.pose.position;
    const pageAt = (metres: number, originMm: number) =>
      Math.floor((metres * 1000 - originMm) / (chart.pitchMm * frontierSide));
    const at: Cell = [pageAt(x, zero[0]), pageAt(z, zero[1])];
    const [fx, fz] = frontierOrigin(surveyed.plan, at);
    const bookmark = {
      witness: await canonicalHash([
        siteFrontierVersion,
        root.catalog,
        root.seed,
        surveyed.request,
        surveyed.plan,
      ]),
      frame: parseDurableId("site:frontier", ""),
      focus: { x: at[0], z: at[1] },
      centre: [fx, 30, fz] as Vec3,
      yaw: 0,
      pitch: 0,
    };
    delivered.clear();
    if (compare) compare.log.length = 0;
    const begin = performance.now();
    const cold = await continueSaved(saved, bookmark);
    const still = cold.journal.snapshot();
    const projection = await readPlayerSiteCompanions(cold.capability, cold.journal, signal, {
      services,
    });
    assert(projection, "The ordinary saved two-road viewport must authenticate the exact grants");
    expect(new Set(projection.members.map(({ asset }) => asset.owner))).toEqual(new Set(owners));
    expect(projection.holds).toHaveLength(2);
    const verifiedAt = performance.now();
    const beforeRender = compare?.report();
    if (compare) {
      expect(beforeRender?.jobs.frontier).toBe(1);
      expect(beforeRender?.jobs["frontier.read"]).toBe(1);
      expect(beforeRender?.seatWorkers).toBe(Number(benchmark));
    }
    expect(Math.max(Math.abs(fx), Math.abs(fz))).toBeGreaterThan(5_000_000);
    const field = planCompanionField(projection, kit);
    assert(field.kind === "Planned");
    const member = projection.members[0];
    assert(member);
    const checked = buildFrontierBlock(field, member.cell, "far").geometry;
    assert(checked);
    const coarse = await prepareCompanionPage(field, member.cell, checked, 1_500_000, signal);
    assert(coarse);
    expect(await coarse.verify()).toBe(true);
    expect(coarse.contacts.map(({ owner }) => owner)).toEqual([member.asset.owner]);
    const original = await materializeSite(
      lane.pool,
      projection.site.request,
      projection.site.plan,
      telemetry,
      trace,
      signal,
      "near",
      root.catalog,
    );

    // Only loading packaged WASM and scheduling animation frames need a
    // Node adapter. The ordinary flight residency/native renderer is real.
    const file = await readFile("node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm");
    vi.stubGlobal("fetch", (url: unknown) => {
      if (!String(url).endsWith("/HavokPhysics.wasm")) throw Error(String(url));
      return Promise.resolve(
        new Response(new Uint8Array(file), { headers: { "Content-Type": "application/wasm" } }),
      );
    });
    vi.stubGlobal("window", { setTimeout });
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
      queueMicrotask(() => {
        cb(performance.now());
      });
    });
    const materials = new Map<string, PBRMaterial>();
    const batches = new Map<AbstractMesh, SiteBatch>(),
      status = { dataset: {} } as HTMLElement;
    assert(cold.viewpoint);
    const display = await openFrontier({
      kit,
      catalog: root.catalog,
      seed: root.seed,
      request: projection.site.request,
      plan: projection.site.plan,
      stock: kit.stock,
      companions: projection,
      saved: cold.viewpoint,
      original,
      telemetry,
      trace,
      status,
      scene,
      batches,
      borrowFrontier: () => ({ port: lane.pool, release() {} }),
      material(finish) {
        let material = materials.get(finish);
        if (!material) {
          material = new PBRMaterial(finish, scene);
          materials.set(finish, material);
        }
        return material;
      },
      upload,
      present() {},
      current: projection.current,
    });
    range = display.expand({ position: [0, 30, 0], yaw: 0, pitch: 0 }) as ResidentWindow;
    expect(range.resume?.position).toEqual(bookmark.centre);
    await expect.poll(() => range?.installed() || range?.reason?.(), { timeout: 15000 }).toBe(true);
    const native = range.resident();
    assert(native);
    expect(native.centre).toEqual(at);
    expect(status.dataset.frontierUnits).toBe("25");
    if (compare) {
      console.log(
        "paired archived performance",
        JSON.stringify({
          firstWindowMs: +(performance.now() - begin).toFixed(1),
          proofMs: +(verifiedAt - begin).toFixed(1),
          cold: beforeRender,
          total: compare.report(),
          settledWindowBytes: Number(status.dataset.frontierBytes),
          peakWindowBytes: Number(status.dataset.frontierPeakChargedBytes),
          budgetCeiling: Number(status.dataset.frontierReservationCeiling),
        }),
      );
    }
    expect(delivered.size).toBe(25);
    for (const page of delivered) {
      const [p, q] = page.split(":").map(Number);
      expect(Math.abs(Number(p) - at[0])).toBeLessThanOrEqual(2);
      expect(Math.abs(Number(q) - at[1])).toBeLessThanOrEqual(2);
    }
    expect(
      new Set([...batches.values()].flatMap(({ parts }) => parts.map(({ owner }) => owner))),
    ).toEqual(new Set([null, lower, upper]));

    const backend = physics.mock.contexts.find(
      (s): s is Scene =>
        s instanceof Scene && s !== scene && s.getPhysicsEngine()?.getPluginVersion() === 2,
    );
    assert(backend);
    const cast = createSolidRayQuery(backend, () => native.ground.current(), 2, 0.001);
    const axis = chosen.edge.axis;
    for (const step of [-0.08, -0.015, 0.015, 0.08]) {
      for (const lateral of [-0.78, 0, 0.78]) {
        const p: [number, number] = [x - native.origin[0], z - native.origin[1]];
        p[axis] += step;
        if (axis === 0) p[1] += lateral;
        else p[0] += lateral;
        const contact = cast({
          ...native.ground.current(),
          from: [p[0], 0.4, p[1]],
          to: [p[0], 0.04, p[1]],
        });
        assert(contact.kind === "Hit");
        expect(contact.owner).toBe(step < 0 ? lower : upper);
        expect(contact.position[1]).toBeCloseTo(0.125, 5);
      }
    }
    expect(cold.journal.snapshot()).toStrictEqual(still);
    expect(world.captureRootCheckpoint()).toStrictEqual(saved);
    if (compare) {
      const released = Error("full pool credit was available");
      // Only the live page lease is charged after settlement. Reserving the
      // full compute allowance must succeed without retiring the viewport or
      // starting a Worker task. The deliberately empty factory releases it.
      await expect(
        lane.pool.submitDeferred({
          key: "test.settled-frontier",
          priority: 0,
          reserveBytes: lane.pool.byteLimit,
          signal: AbortSignal.timeout(1000),
          prepare: () => Promise.reject(released),
        }),
      ).rejects.toBe(released);
    }
  } finally {
    range?.close();
    life.abort();
    lane.pool.dispose();
    vi.unstubAllGlobals();
    physics.mockRestore();
    scene.dispose();
    engine.dispose();
    telemetry.finish(span, "ok");
  }
}, 65_000);
