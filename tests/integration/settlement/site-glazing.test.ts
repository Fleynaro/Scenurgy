import { assert, expect, it, vi } from "vitest";
import { author, parseDurableId, parseWorldSeed, type Vec3 } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import {
  siteRangeBehavior,
  sitePartAtFace,
  type Cell,
  type SiteBatch,
  type SiteMaterial,
  type SiteGeometry,
  type SitePartRange,
} from "@scenurgy/settlement-pack";
import {
  installSiteProviders,
  restoreSite,
  siteDraft,
  siteGeneration,
} from "@scenurgy/settlement-pack/specialists";
import { readFile } from "node:fs/promises";
import { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";
import { Ray } from "@babylonjs/core/Culling/ray";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
import "@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { SubMesh } from "@babylonjs/core/Meshes/subMesh";
import { Scene } from "@babylonjs/core/scene";
import { Telemetry } from "@scenurgy/telemetry";
import { materializeSite, siteOutputBytes } from "../../../apps/client/compute/site";
import { createSolidRayQuery } from "../../../apps/client/physics/physical-ray";
import { SolarLight } from "../../../apps/client/rendering/atmosphere/solar-light";
import { sizeShadows } from "../../../apps/client/rendering/atmosphere/shadow-volume";
import { upload } from "../../../apps/client/rendering/site/batch-upload";
import { openFrontier } from "../../../apps/client/rendering/site/frontier-range";
import { glassCoverage, retainedGlass } from "../../../apps/client/rendering/site/glass-ranges";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { inspectResident } from "../../../apps/client/rendering/site/resident-sight";
import { signedSections } from "../../../apps/client/rendering/site/signed-sections";
import { signedShadows } from "../../../apps/client/rendering/site/signed-shadows";
import type { ResidentWindow } from "../../../apps/client/rendering/site/walk-window";
import { transport } from "../assets/site-transport";
import levels from "@scenurgy/levels-pack/site-stock";
import { mirroredFurniture } from "@scenurgy/furniture-pack/site-mirror";

const signal = new AbortController().signal;
async function restored() {
  const kit = await installSiteProviders([levels, mirroredFurniture]);
  const root = {
    world: parseDurableId("finish:building", ""),
    timeline: parseDurableId("finish:root", ""),
    seed: parseWorldSeed(387),
    catalog: kit.metadata.lock,
    writerEpoch: 1,
    revision: 0,
    nextSequence: 1,
  };
  const journal = new WorldJournal(root);
  const raw = siteDraft(root, {
    size: 22,
    cellSize: 3,
    style: { richness: 0.63, hue: 9, period: 0.61 },
    samples: [],
    vegetation: 0,
    relief: 0,
    rivers: 0,
    lakes: 0,
    links: [{ kind: "connect", from: "venue", to: "supply", distance: 1 }],
    items: [
      { id: "venue", form: "rooms:Interior", floors: 2 },
      { id: "silver", form: "furnish:DressingTable" },
      { id: "supply", form: "well" },
    ],
  });
  const command = {
    ...raw,
    constraints: [
      ...raw.constraints,
      author.require("inside", "site:servedBy", author.ref("venue"), author.ref("silver")),
    ],
  };
  const result = await (
    await siteGeneration(journal, undefined, { installation: kit })
  ).handle(command, signal);
  expect(result, JSON.stringify(result)).toMatchObject({ kind: "Committed" });
  const cold = WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint()));
  const installed = await installSiteProviders([mirroredFurniture, levels]);
  expect(installed.metadata.lock).toBe(root.catalog);
  expect(root.catalog).toBe("0a2dda046b2999290fe76d750e0dfc85ad3bc196c52b11b0d074eb6ebb35c37e");
  return { cold, seed: root.seed, kit: installed };
}

/** Ray at an actual, non-reversed glazed face. Keep the tip inside
 * the panel to exclude a second face or any opaque wall behind it. */
function lens(batch: SiteBatch, owner: string) {
  const v = (i: number) => Vector3.FromArray(batch.positions, 3 * Number(batch.indices[i]));
  let best = 0,
    chosen: { point: Vector3; normal: Vector3; slot: SitePartRange } | undefined;
  for (const slot of batch.parts) {
    if (
      slot.owner !== owner ||
      slot.part.startsWith("outer.") ||
      !siteRangeBehavior(batch, slot).solid
    )
      continue;
    for (let k = 3 * slot.firstFace; k < 3 * (slot.firstFace + slot.faceCount); k += 3) {
      const a = v(k),
        b = v(k + 1),
        c = v(k + 2);
      const normal = Vector3.Cross(b.subtract(a), c.subtract(a)),
        area = normal.lengthSquared();
      if (area <= best || Math.abs(normal.y) > 1e-6) continue;
      best = area;
      chosen = {
        point: a
          .add(b)
          .add(c)
          .scale(1 / 3),
        normal: normal.normalize(),
        slot,
      };
    }
  }
  assert(chosen);
  const { point, normal, slot } = chosen;
  const segment = ([x, z]: Cell) => {
    const centre = point.subtract(new Vector3(x, 0, z));
    const tuple = (p: Vector3): Vec3 => [p.x, p.y, p.z];
    const from = tuple(centre.add(normal.scale(0.04))),
      to = tuple(centre.subtract(normal.scale(0.001)));
    return { from, to, ray: [from, tuple(normal.negate()), 0.041] as const };
  };
  return { slot, segment };
}

function carriers(mesh: SiteGeometry) {
  const glass = mesh.batches.find(
    (b) => b.material === "glass" && b.parts.some((p) => p.owner === "silver"),
  );
  assert(glass);
  const mirror = lens(glass, "silver"),
    window = lens(glass, "venue");
  expect(mirror.slot.part).toBe("mirror.silver");
  expect(window.slot.part.endsWith(".glass")).toBe(true);
  expect(siteRangeBehavior(glass, mirror.slot)).toEqual({ opaque: true, solid: true });
  expect(siteRangeBehavior(glass, window.slot)).toEqual({ opaque: false, solid: true });
  return { glass, mirror, window };
}

it("preserves a working window and a coated drawer mirror across the actual signed daylight handoff", async () => {
  const { cold, kit, seed } = await restored();
  const beforeFlight = cold.head();
  const telemetry = new Telemetry("test.site.silver", false);
  const span = telemetry.start("retained.silver");
  const trace = telemetry.inject(span);
  const lane = transport(telemetry, await installSiteProviders([levels, mirroredFurniture]));
  const engine = new NullEngine(),
    scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  const physics = vi.spyOn(Scene.prototype, "enablePhysics");
  let flight: ResidentWindow | undefined;
  try {
    async function render(detail: "near" | "far") {
      const { plan, request, readback } = await restoreSite(cold, undefined, kit, undefined, {
        detail,
        maxBytes: siteOutputBytes,
        signal,
      });
      expect(plan.placed.find((p) => p.id === "silver")?.bay).toMatchObject({
        owner: "venue",
        dependency: "site:Storage",
      });
      assert(readback);
      const original = await materializeSite(
        lane.pool,
        request,
        plan,
        telemetry,
        trace,
        signal,
        detail,
        kit.metadata.lock,
        undefined,
        readback,
      );
      const { glass, mirror, window } = carriers(original);
      const surfaces = await readSiteSurfaces(original, plan, signal);
      if (detail === "far") expect(surfaces).toBeUndefined();
      else {
        assert(surfaces);
        expect(surfaces.inspect(...mirror.segment([0, 0]).ray)).toEqual(mirror.slot);
        expect(surfaces.inspect(...window.segment([0, 0]).ray)).toBeNull();
      }
      return { plan, request, original, glass, mirror, window };
    }
    // Far is a second independently issued material stream, never a grant
    // to replace the player's mechanical surface with cheaper triangles.
    await render("far");
    const { plan, request, original, glass, mirror, window } = await render("near");
    const size: Vec3 = [plan.size * plan.cellSize, 12, plan.size * plan.cellSize];
    const volume = { center: Vector3.Zero(), span: size[0] };
    new ArcRotateCamera("observer", 1, 1, 18, Vector3.Zero(), scene);
    const sun = new SolarLight("sun", new Vector3(0.2, -0.8, 0.4).normalize(), scene);
    const shadows = new ShadowGenerator(1024, sun);
    sizeShadows(sun, shadows, volume, size);
    const map = shadows.getShadowMap();
    assert(map);
    const batches = new Map<AbstractMesh, SiteBatch>(),
      materials = new Map<SiteMaterial, PBRMaterial>();
    const retained: Mesh[] = [],
      sections: ((active: boolean) => void)[] = [];
    const fresh = () => {
      const m = new PBRMaterial("glass", scene);
      glassCoverage(m, false);
      return m;
    };
    const material = (slot: SiteMaterial) => {
      let m = materials.get(slot);
      if (!m) {
        m = slot === "glass" ? fresh() : new PBRMaterial(slot, scene);
        materials.set(slot, m);
      }
      return m;
    };
    const coating = retainedGlass(original.batches);
    expect(coating.extra).toBeGreaterThan(0);
    for (const b of original.batches) {
      const m = new Mesh(b.material, scene);
      upload(m, b, material(b.material));
      coating.apply(b, m, fresh);
      const section = signedSections(m, b);
      if (section) sections.push(section);
      batches.set(m, b);
      shadows.addShadowCaster(m);
      retained.push(m);
    }
    const carrier = retained.find((m) => batches.get(m) === glass);
    assert(carrier);
    const survey = map.renderList;
    // Observe Babylon's actual depth submissions after its material sort and
    // before shader compilation. NullEngine cannot stand in for GPU pixels.
    const draws: SubMesh[] = [];
    shadows.customAllowRendering = (section) => {
      if (section.getMesh() === carrier) draws.push(section);
      return false;
    };
    const inspect = (origin: Cell) => {
      scene.onBeforeRenderObservable.notifyObservers(scene);
      sun.project(volume, 0);
      expect(scene.shadowsEnabled).toBe(true);
      expect(map.renderList?.includes(carrier)).toBe(true);
      draws.length = 0;
      // Babylon ignores subdraws already dispatched for this render ID.
      scene.incrementRenderId();
      map.render(false);
      for (const pane of [mirror, window]) {
        const {
          ray: [from, axis, range],
        } = pane.segment(origin);
        const opaque = pane === mirror;
        expect(inspectResident(batches, from, axis, range)).toEqual(opaque ? pane.slot : null);
        const hit = scene.pickWithRay(new Ray(new Vector3(...from), new Vector3(...axis), range));
        assert(hit?.hit && hit.pickedMesh === carrier);
        const section: SubMesh | undefined = carrier.subMeshes[hit.subMeshId];
        assert(section);
        expect(sitePartAtFace(glass, hit.faceId)?.owner).toBe(pane.slot.owner);
        expect(section.getMaterial()?.needAlphaBlendingForMesh(carrier)).toBe(!opaque);
        expect(draws.includes(section)).toBe(opaque);
      }
    };
    inspect([0, 0]);
    const present = signedShadows(scene, sun, shadows, volume, size, batches);
    const wasm = await readFile("node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm");
    vi.stubGlobal("fetch", (url: unknown) => {
      if (!String(url).endsWith("/HavokPhysics.wasm")) throw Error(String(url));
      return Promise.resolve(
        new Response(new Uint8Array(wasm), { headers: { "Content-Type": "application/wasm" } }),
      );
    });
    vi.stubGlobal("window", { setTimeout });
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
      queueMicrotask(() => {
        cb(performance.now());
      });
    });
    const status = { dataset: {} } as HTMLElement;
    const opened = await openFrontier({
      kit,
      catalog: kit.metadata.lock,
      seed,
      request,
      plan,
      stock: kit.stock,
      pool: lane.pool,
      telemetry,
      trace,
      status,
      scene,
      original,
      batches,
      material,
      upload,
      present(origin) {
        present(origin ? opened.footprint : undefined);
        for (const section of sections) section(!!origin);
        const [x, z] = origin ?? [0, 0];
        for (const m of retained) {
          m.unfreezeWorldMatrix();
          m.position.set(-x, 0, -z);
          m.freezeWorldMatrix();
        }
      },
      current: () => true,
    });
    flight = opened.expand({ position: [0, 30, 0], yaw: 0, pitch: 0 }) as ResidentWindow;
    await expect
      .poll(() => flight?.installed() || flight?.reason?.(), { timeout: 15000 })
      .toBe(true);
    const resident = flight.resident();
    assert(resident, JSON.stringify(status.dataset));
    expect(status.dataset.frontierUnits).toBe("25");
    const native = physics.mock.contexts.find(
      (s): s is Scene =>
        s instanceof Scene && s !== scene && s.getPhysicsEngine()?.getPluginVersion() === 2,
    );
    assert(native);
    const cast = createSolidRayQuery(native, () => resident.ground.current(), 1, 0.001);
    for (const pane of [mirror, window]) {
      const { from, to } = pane.segment(resident.origin);
      const hit = cast({ ...resident.ground.current(), from, to });
      expect(hit).toMatchObject({ kind: "Hit", owner: "site:" + String(pane.slot.owner) });
    }
    expect(resident.origin).not.toEqual([0, 0]);
    inspect(resident.origin);
    // A switched-on transparent pass would also submit clear windows. A
    // stale owner must not inherit permission merely by carrying the same
    // array. Even an offset into the right mesh must not cast the next
    // subdraw. All mismatches disable the complete bounded depth map.
    const slice = carrier.subMeshes[0];
    assert(slice);
    const start = slice.indexStart;
    for (const drift of ["transparent", "source", "material", "range"] as const) {
      const before = carrier.material;
      if (drift === "transparent") shadows.transparencyShadow = true;
      if (drift === "source") batches.set(carrier, { ...glass });
      if (drift === "range") slice.indexStart += 3;
      if (drift === "material") carrier.material = material("glass");
      present(opened.footprint);
      scene.onBeforeRenderObservable.notifyObservers(scene);
      expect(scene.shadowsEnabled).toBe(false);
      expect(map.renderList).toHaveLength(0);
      shadows.transparencyShadow = false;
      batches.set(carrier, glass);
      carrier.material = before;
      slice.indexStart = start;
      present(opened.footprint);
      inspect(resident.origin);
    }
    flight.close();
    flight = undefined;
    inspect([0, 0]);
    expect(map.renderList).toBe(survey);
    expect(cold.head()).toEqual(beforeFlight);
    expect(lane.detached()).toBe(true);
  } finally {
    flight?.close();
    physics.mockRestore();
    vi.unstubAllGlobals();
    engine.dispose();
    lane.pool.dispose();
    telemetry.finish(span, "ok");
  }
}, 30000);
