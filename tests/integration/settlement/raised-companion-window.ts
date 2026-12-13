import { readFile } from "node:fs/promises";
import { assert, expect, vi } from "vitest";
import { Ray } from "@babylonjs/core/Culling/ray";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { Scene } from "@babylonjs/core/scene";
import { applyPose } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import type { RouteMesh } from "@scenurgy/generation/routes/mesh";
import type { GroundViewpoint } from "@scenurgy/player-sdk";
import { sitePartAtFace, type Cell, type SiteBatch } from "@scenurgy/settlement-pack";
import {
  buildFrontierBlock,
  frontierOrigin,
  frontierSide,
} from "@scenurgy/settlement-pack/frontier";
import type { SiteInstallation } from "@scenurgy/settlement-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import type { SiteCompanionProjection } from "../../../apps/client/composition/site/companion-read";
import type { restoreRegionalRaisedPair } from "../../../apps/client/composition/site/regional-pair";
import { materializeSite } from "../../../apps/client/compute/site";
import { createSolidRayQuery } from "../../../apps/client/physics/physical-ray";
import { upload } from "../../../apps/client/rendering/site/batch-upload";
import {
  planCompanionField,
  prepareCompanionPage,
} from "../../../apps/client/rendering/site/companion-page";
import { openFrontier } from "../../../apps/client/rendering/site/frontier-range";
import type { ResidentWindow } from "../../../apps/client/rendering/site/walk-window";
import { transport } from "../assets/site-transport";

/** Pick the actual retained foundation's top, not the expected height of a recipe box. */
function topCentre(mesh: RouteMesh) {
  const { positions: p, indices } = mesh;
  // Choose a triangle interior and do not return a side or an underside.
  const vertex = (i: number): Vec3 => [Number(p[i]), Number(p[i + 1]), Number(p[i + 2])];
  let best: Vec3 | undefined;
  for (let k = 0; k < indices.length; k += 3) {
    const [ax, ay, az] = vertex(Number(indices[k]) * 3);
    const [bx, by, bz] = vertex(Number(indices[k + 1]) * 3);
    const [cx, cy, cz] = vertex(Number(indices[k + 2]) * 3);
    if ((bz - az) * (cx - ax) - (bx - ax) * (cz - az) <= 0.0001) continue;
    const midpoint: Vec3 = [(ax + bx + cx) / 3, (ay + by + cy) / 3, (az + bz + cz) / 3];
    if (!best || midpoint[1] > best[1]) best = midpoint;
  }
  assert(best);
  return best;
}

/** Production signed page transfer, PBR batches and Havok physics, as
 * used by G. Only the display engine and local Worker transport are headless. */
export async function inspectRaisedCompanionWindow(
  kit: SiteInstallation,
  projection: SiteCompanionProjection,
  bookmark: GroundViewpoint,
  seed: string,
  pair: NonNullable<Awaited<ReturnType<typeof restoreRegionalRaisedPair>>>,
) {
  const scope = new AbortController(),
    signal = scope.signal;
  const delivered: Cell[] = [];
  const telemetry = new Telemetry("test.signed-raised-window", false);
  const span = telemetry.start("verified.regional.window"),
    trace = telemetry.inject(span);
  const lane = transport(telemetry, kit, (reply) => {
    const collect = (row: unknown) => {
      if (
        row &&
        typeof row === "object" &&
        "cell" in row &&
        Array.isArray(row.cell) &&
        row.cell.length === 2
      )
        delivered.push([Number(row.cell[0]), Number(row.cell[1])]);
    };
    if (!reply || typeof reply !== "object" || !("value" in reply)) return;
    if (Array.isArray(reply.value)) reply.value.forEach(collect);
    else collect(reply.value);
  });
  const engine = new NullEngine(),
    scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  const physics = vi.spyOn(Scene.prototype, "enablePhysics");
  const batches = new Map<AbstractMesh, SiteBatch>();
  const materials = new Map<string, PBRMaterial>();
  const status = { dataset: {} } as HTMLElement;
  let flight: ReturnType<Awaited<ReturnType<typeof openFrontier>>["expand"]> | undefined;
  try {
    const home = projection.members.find(({ asset }) => asset.owner === pair.dwelling.asset.owner);
    const road = projection.members.filter(({ asset }) => asset.owner === pair.asset.owner);
    const retaining = pair.native.retaining;
    assert(home?.indexed && retaining);
    expect(road).toHaveLength(2);
    for (const tier of ["near", "far"] as const) {
      const { batches: visual, collision } = home.indexed[tier];
      expect(visual.flatMap(({ parts }) => parts.map(({ part }) => part))).toEqual(
        expect.arrayContaining(["retaining-foundation", "threshold-link"]),
      );
      const old = pair.native[tier];
      expect(collision.indices.length).toBe(
        old.contact.indices.length +
          old.join.collision.indices.length +
          retaining.plate.collision.indices.length,
      );
    }
    const field = planCompanionField(projection, kit);
    assert(field.kind === "Planned");
    for (const page of road) {
      const optical = buildFrontierBlock(field, page.cell, "far").geometry;
      assert(optical);
      const inspected = await prepareCompanionPage(
        field,
        page.cell,
        optical,
        2 * 1024 * 1024,
        signal,
      );
      assert(inspected);
      expect(await inspected.verify()).toBe(true);
      expect(new Set(inspected.contacts.map(({ owner }) => owner))).toEqual(
        new Set(
          page.cell.every((n, axis) => n === home.cell[axis])
            ? [pair.asset.owner, pair.dwelling.asset.owner]
            : [pair.asset.owner],
        ),
      );
    }
    const geometry = buildFrontierBlock(field, home.cell).geometry;
    assert(geometry?.batches[0]);
    const terrain = geometry.batches[0],
      moved = terrain.positions.slice();
    moved[1] = Number(moved[1]) + 0.0625;
    await expect(
      prepareCompanionPage(
        field,
        home.cell,
        {
          ...geometry,
          batches: [{ ...terrain, positions: moved }, ...geometry.batches.slice(1)],
        },
        2 * 1024 * 1024,
        signal,
      ),
    ).rejects.toThrow(/different signed page/u);
    const wasm = await readFile("node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm");
    vi.stubGlobal("fetch", (url: unknown) => {
      if (!String(url).endsWith("/HavokPhysics.wasm")) throw Error(String(url));
      return Promise.resolve(
        new Response(new Uint8Array(wasm), {
          headers: { "Content-Type": "application/wasm" },
        }),
      );
    });
    vi.stubGlobal("window", { setTimeout });
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
      queueMicrotask(() => {
        cb(performance.now());
      });
    });
    const { request, plan } = projection.site;
    const original = await materializeSite(
      lane.pool,
      request,
      plan,
      telemetry,
      trace,
      signal,
      "near",
      kit.metadata.lock,
    );
    const opened = await openFrontier({
      kit,
      catalog: kit.metadata.lock,
      seed,
      request,
      plan,
      companions: projection,
      saved: bookmark,
      stock: kit.stock,
      pool: lane.pool,
      telemetry,
      trace,
      status,
      scene,
      original,
      batches,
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
      current: () => projection.current(),
    });
    flight = opened.expand({ position: [0, 30, 0], yaw: 0, pitch: 0 });
    expect(flight.resume?.position).toEqual(bookmark.centre);
    const physical = flight as ResidentWindow;
    await expect
      .poll(() => physical.installed() || physical.reason?.(), { timeout: 15_000 })
      .toBe(true);
    const resident = physical.resident();
    assert(resident, JSON.stringify(status.dataset));
    expect(resident.centre).toEqual(home.cell);
    expect(status.dataset.frontierUnits).toBe("25");
    expect(new Set(delivered.map((cell) => cell.join(":"))).size).toBe(25);
    expect(
      delivered.every(
        ([x, z]) => Math.abs(x - home.cell[0]) <= 2 && Math.abs(z - home.cell[1]) <= 2,
      ),
    ).toBe(true);
    expect(
      new Set([...batches.values()].flatMap(({ parts }) => parts.map(({ owner }) => owner))),
    ).toEqual(new Set([null, pair.asset.owner, pair.dwelling.asset.owner]));

    const native = physics.mock.contexts.find(
      (s): s is Scene =>
        s instanceof Scene && s !== scene && s.getPhysicsEngine()?.getPluginVersion() === 2,
    );
    assert(native);
    const solidRay = createSolidRayQuery(native, () => resident.ground.current(), 10, 0.001);
    const ownerAt = (p: Vec3, owner: typeof home.asset.owner, gap: number) => {
      const [x, y, z] = p;
      const hit = solidRay({
        ...resident.ground.current(),
        from: [x, y + gap, z],
        to: [x, y - gap, z],
      });
      assert(hit.kind === "Hit");
      expect(hit.owner).toBe(owner);
      expect(hit.position[1]).toBeCloseTo(y, 4);
    };
    const abs = home.asset.pose,
      homePose = {
        ...abs,
        position: [
          abs.position[0] - resident.origin[0],
          0,
          abs.position[2] - resident.origin[1],
        ] as Vec3,
      };
    const from = pair.native.from,
      to = pair.native.near.target;
    const middle: Vec3 = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2];
    const [x, y, z] = applyPose(middle, homePose);
    ownerAt([x, y, z], home.asset.owner, 0.08);
    const pick = scene.pickWithRay(
      new Ray(new Vector3(x, y + 0.2, z), new Vector3(0, -1, 0), 0.3),
      (mesh) => batches.get(mesh)?.parts.some((part) => part.part === "threshold-link") ?? false,
    );
    const drawn = pick?.pickedMesh && batches.get(pick.pickedMesh);
    assert(pick?.hit && drawn);
    expect(sitePartAtFace(drawn, pick.faceId)).toMatchObject({
      part: "threshold-link",
      owner: home.asset.owner,
    });
    ownerAt(applyPose(topCentre(retaining.plate.collision), homePose), home.asset.owner, 0.025);

    const [low, high] = road;
    assert(low && high);
    const along = low.cell[0] === high.cell[0] ? 1 : 0;
    const seam =
      frontierOrigin(plan, low.cell)[along] -
      resident.origin[along] +
      (plan.cellSize * (frontierSide + 1)) / 2;
    for (const offset of [-0.015, 0.015]) {
      const xz: [number, number] = [
        pair.asset.pose.position[0] - resident.origin[0],
        pair.asset.pose.position[2] - resident.origin[1],
      ];
      xz[along] = seam + offset;
      ownerAt([xz[0], from[1], xz[1]], pair.asset.owner, 0.05);
    }
    flight.close();
    expect(physical.resident()).toBeUndefined();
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
}
