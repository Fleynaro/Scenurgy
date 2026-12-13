import { readFile } from "node:fs/promises";
import { assert, expect, it, vi } from "vitest";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Scene } from "@babylonjs/core/scene";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import {
  canonicalHash,
  canonicalJson,
  parseDurableId,
  parseWorldSeed,
  type Vec3,
} from "@scenurgy/contracts";
import type { Cell, SiteBatch } from "@scenurgy/settlement-pack";
import {
  buildFrontierBlock,
  frontierOrigin,
  frontierSide,
  siteFrontierVersion,
} from "@scenurgy/settlement-pack/frontier";
import {
  regionalSettlementCapability,
  siteDiscoveryPartition,
} from "@scenurgy/settlement-pack/regional-discovery";
import { siteDraft, siteFrame, siteGeneration } from "@scenurgy/settlement-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import {
  reserveReviewedSettlement,
  reviewSettlementHold,
} from "../../../apps/client/composition/settlement-hold";
import {
  reviewRegionalFrontage,
  submitRegionalFrontage,
} from "../../../apps/client/composition/site/regional-frontage";
import {
  reviewRegionalLot,
  submitRegionalLot,
} from "../../../apps/client/composition/site/regional-lot";
import { regionalCompanionCatalog } from "../../../apps/client/composition/site/regional-companion.edition";
import { siteForLock } from "../../../apps/client/composition/site-installation";
import { readPlayerSiteCompanions } from "../../../apps/client/player/capabilities/site.player";
import { materializeSite } from "../../../apps/client/compute/site";
import { upload } from "../../../apps/client/rendering/site/batch-upload";
import { openFrontier } from "../../../apps/client/rendering/site/frontier-range";
import type { ResidentWindow } from "../../../apps/client/rendering/site/walk-window";
import {
  planCompanionField,
  prepareCompanionPage,
} from "../../../apps/client/rendering/site/companion-page";
import { createSolidRayQuery } from "../../../apps/client/physics/physical-ray";
import { continueSaved } from "../spatial/signed-companion-continue";
import { transport } from "../assets/site-transport";

const id = (v: string) => parseDurableId("regional-companion-test:" + v, "");
it("continues directly into a previously authored far road and Dwelling with one signed native window", async () => {
  const scope = new AbortController(),
    signal = scope.signal;
  const kit = await siteForLock(regionalCompanionCatalog);
  const root = {
    world: parseDurableId("player:world-47183619-0000-4000-8000-050641af94ef", ""),
    timeline: parseDurableId("player:root-47183619-0000-4000-8000-050641af94ef", ""),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
    seed: parseWorldSeed(771281),
    catalog: kit.metadata.lock,
  };
  const world = new WorldJournal(root);
  const site = await siteGeneration(world, undefined, { installation: kit });
  const built = await site.handle(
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
  assert(built.kind === "Committed", canonicalJson(built));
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
      regions: { min: [-180000, -180000], end: [180000, 180000] },
      blocked: [],
      maxSamples: 512,
      maxPages: 4,
      maxBytes: 1800000,
    },
    [
      [-91000, 54000],
      [-91001, 54000],
    ],
    { type: "built:Housing", floors: [1, 2], count: [2, 2] },
    id("hold"),
    signal,
  );
  assert(hold.kind === "Review", canonicalJson(hold));
  assert((await reserveReviewedSettlement(world, hold, signal)).kind === "Committed");
  const telemetry = new Telemetry("test.regional-companions", false),
    span = telemetry.start("pinned.world");
  const trace = telemetry.inject(span);
  const delivered: Cell[] = [];
  const lane = transport(telemetry, kit, (reply) => {
    const collect = (r: unknown) => {
      if (
        !r ||
        typeof r !== "object" ||
        !("cell" in r) ||
        !Array.isArray(r.cell) ||
        r.cell.length !== 2
      )
        return;
      delivered.push([Number(r.cell[0]), Number(r.cell[1])]);
    };
    if (reply && typeof reply === "object" && "value" in reply) {
      if (Array.isArray(reply.value)) reply.value.forEach(collect);
      else collect(reply.value);
    }
  });
  const services = { pool: lane.pool, telemetry, trace };
  let flight: ReturnType<Awaited<ReturnType<typeof openFrontier>>["expand"]> | undefined;
  const engine = new NullEngine(),
    scene = new Scene(engine),
    materials = new Map<string, PBRMaterial>();
  scene.useRightHandedSystem = true;
  const batches = new Map<AbstractMesh, SiteBatch>(),
    status = { dataset: {} } as HTMLElement;
  const physics = vi.spyOn(Scene.prototype, "enablePhysics");
  try {
    const a = await reviewRegionalFrontage(
      world,
      kit,
      hold.edge,
      2000,
      id("road"),
      services,
      signal,
    );
    assert(a.kind === "Review", canonicalJson(a));
    assert((await submitRegionalFrontage(world, a, signal)).kind === "Committed");
    const withoutHouse = world.captureRootCheckpoint();
    const b = await reviewRegionalLot(world, kit, a.owner, id("dwelling"), services, signal);
    assert(b.kind === "Review", canonicalJson(b));
    assert((await submitRegionalLot(world, b, signal)).kind === "Committed");
    const saved = world.captureRootCheckpoint();
    await expect(
      continueSaved({ ...saved, receipts: saved.receipts.slice(0, -1) }),
    ).rejects.toThrow();
    const missing = await continueSaved(withoutHouse);
    expect(
      await readPlayerSiteCompanions(missing.capability, missing.journal, signal, { services }),
    ).toBeUndefined();
    delivered.length = 0;
    const resumed = await continueSaved(saved);
    const inert = resumed.journal.snapshot();
    const projection = await readPlayerSiteCompanions(resumed.capability, resumed.journal, signal, {
      services,
    });
    assert(projection, "Missing ordinary regional Continue projection");
    const house = projection.members.find((m) => m.asset.owner === b.owner),
      road = projection.members.filter((m) => m.asset.owner === a.owner);
    assert(house?.indexed);
    expect(house.asset.recipe.provider).toBe("built:build.Dwelling");
    expect(road).toHaveLength(2);
    expect(projection.members).toHaveLength(3);
    expect(projection.members.map(({ cell }) => cell.join(":")).sort()).toEqual(
      [...road.map(({ cell }) => cell.join(":")), house.cell.join(":")].sort(),
    );
    expect(projection.holds?.length).toBeGreaterThan(1);
    expect(Math.abs(house.asset.pose.position[0])).toBeGreaterThan(1_000_000);
    const field = planCompanionField(projection, kit);
    assert(field.kind === "Planned");
    const original = await materializeSite(
      lane.pool,
      projection.site.request,
      projection.site.plan,
      telemetry,
      trace,
      signal,
      "near",
      kit.metadata.lock,
    );
    const page = buildFrontierBlock(field, house.cell).geometry;
    assert(page?.batches[0]);
    const terrain = page.batches[0],
      moved = terrain.positions.slice();
    moved[1] = Number(moved[1]) + 0.0625;
    await expect(
      prepareCompanionPage(
        field,
        house.cell,
        { ...page, batches: [{ ...terrain, positions: moved }, ...page.batches.slice(1)] },
        2 * 1024 * 1024,
        signal,
      ),
    ).rejects.toThrow(/different signed page/u);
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
    const [fx, fz] = frontierOrigin(field.plan, house.cell);
    const witness = await canonicalHash([
      siteFrontierVersion,
      kit.metadata.lock,
      saved.head.seed,
      projection.site.request,
      projection.site.plan,
    ]);
    const bookmark = {
      frame: parseDurableId("site:frontier", ""),
      witness,
      focus: { x: house.cell[0], z: house.cell[1] },
      centre: [fx, 30, fz] as Vec3,
      yaw: 0,
      pitch: 0,
    };
    const fromBookmark = await continueSaved(saved, bookmark);
    expect(fromBookmark.viewpoint).toEqual(bookmark);
    assert(fromBookmark.viewpoint);
    const opened = await openFrontier({
      kit,
      catalog: kit.metadata.lock,
      seed: saved.head.seed,
      request: projection.site.request,
      plan: projection.site.plan,
      stock: kit.stock,
      companions: projection,
      saved: fromBookmark.viewpoint,
      pool: lane.pool,
      telemetry,
      trace,
      status,
      scene,
      original,
      batches,
      material(finish) {
        const existing = materials.get(finish);
        if (existing) return existing;
        const m = new PBRMaterial(finish, scene);
        materials.set(finish, m);
        return m;
      },
      upload,
      present() {},
      current: projection.current,
    });
    flight = opened.expand({ position: [0, 30, 0], yaw: 0, pitch: 0 });
    expect(flight.resume?.position).toEqual(bookmark.centre);
    // The standard consumer sees FlightRange. Also observe the same
    // Site-specific native window used when crossing on foot.
    const physical = flight as ResidentWindow;
    await expect
      .poll(() => physical.installed() || physical.reason?.(), { timeout: 15000 })
      .toBe(true);
    const live = physical.resident();
    assert(live, JSON.stringify(status.dataset));
    expect(live.centre).toEqual(house.cell);
    expect(status.dataset.frontierUnits).toBe("25");
    expect(delivered.length).toBeGreaterThanOrEqual(25);
    expect(
      delivered.every(
        ([x, z]) => Math.abs(x - house.cell[0]) <= 2 && Math.abs(z - house.cell[1]) <= 2,
      ),
    ).toBe(true);
    expect(
      new Set([...batches.values()].flatMap((batch) => batch.parts.map(({ owner }) => owner))),
    ).toEqual(new Set([null, a.owner, b.owner]));
    const nativeScene = physics.mock.contexts.find(
      (s): s is Scene =>
        s instanceof Scene && s !== scene && s.getPhysicsEngine()?.getPluginVersion() === 2,
    );
    assert(nativeScene);
    const ray = createSolidRayQuery(nativeScene, () => live.ground.current(), 10, 0.001);
    for (const cell of [...road, house]) {
      const stock = cell.indexed;
      assert(stock);
      const { positions: p, indices } = stock.near.collision;
      let highest = 0,
        hit: Vec3 | undefined;
      for (let k = 0; k < indices.length; k += 3) {
        const a = Number(indices[k]) * 3,
          b = Number(indices[k + 1]) * 3,
          c = Number(indices[k + 2]) * 3;
        const n =
          (Number(p[b + 2]) - Number(p[a + 2])) * (Number(p[c]) - Number(p[a])) -
          (Number(p[b]) - Number(p[a])) * (Number(p[c + 2]) - Number(p[a + 2]));
        const y = (Number(p[a + 1]) + Number(p[b + 1]) + Number(p[c + 1])) / 3;
        if (n > 0.0001 && y > highest) {
          highest = y;
          hit = [
            (Number(p[a]) + Number(p[b]) + Number(p[c])) / 3,
            y,
            (Number(p[a + 2]) + Number(p[b + 2]) + Number(p[c + 2])) / 3,
          ];
        }
      }
      assert(hit);
      const [ox, oz] = frontierOrigin(field.plan, cell.cell),
        x = hit[0] + (ox - live.origin[0]),
        z = hit[2] + (oz - live.origin[1]);
      expect(
        ray({ ...live.ground.current(), from: [x, hit[1] + 0.2, z], to: [x, hit[1] - 0.09, z] }),
      ).toMatchObject({ kind: "Hit", owner: cell.asset.owner });
    }
    // This is the signed terrain's station-centre cut, half a station
    // from the nominal chunk-edge grid. The same live Havok owner holds
    // at both approaches within 15 mm of the authentic internal seam.
    const [first, second] = road;
    assert(first && second);
    const along = first.cell[0] === second.cell[0] ? 1 : 0;
    const seam =
      frontierOrigin(field.plan, first.cell)[along] -
      live.origin[along] +
      (field.plan.cellSize * (frontierSide + 1)) / 2;
    for (const offset of [-0.015, 0.015]) {
      const xz: [number, number] = [
        first.asset.pose.position[0] - live.origin[0],
        first.asset.pose.position[2] - live.origin[1],
      ];
      xz[along] = seam + offset;
      const contact = ray({
        ...live.ground.current(),
        from: [xz[0], 0.25, xz[1]],
        to: [xz[0], 0.04, xz[1]],
      });
      assert(contact.kind === "Hit");
      expect(contact.owner).toBe(first.asset.owner);
      expect(contact.position[1]).toBeCloseTo(0.125, 4);
    }
    expect(resumed.journal.snapshot()).toStrictEqual(inert);
    expect(world.captureRootCheckpoint()).toStrictEqual(saved);
    flight.close();
    scope.abort();
    expect(physical.resident()).toBeUndefined();
    await expect(
      prepareCompanionPage(field, house.cell, page, 1024 * 1024, signal),
    ).rejects.toThrow("Unverified page");
  } finally {
    flight?.close();
    scope.abort();
    lane.pool.dispose();
    vi.unstubAllGlobals();
    physics.mockRestore();
    scene.dispose();
    engine.dispose();
    telemetry.finish(span, "ok");
  }
}, 85000);
