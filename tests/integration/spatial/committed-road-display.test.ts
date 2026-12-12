import { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";
import { Ray } from "@babylonjs/core/Culling/ray";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
import "@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { Scene } from "@babylonjs/core/scene";
import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { sitePartAtFace, type SiteBatch, type SiteMaterial } from "@scenurgy/settlement-pack";
import { restoreSite, siteDraft, siteGeneration } from "@scenurgy/settlement-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import { expect, it } from "vitest";
import { discoverInstalledRoadOutlets } from "../../../apps/client/composition/road-sources";
import { roadPageSite } from "../../../apps/client/composition/site-installation";
import {
  applyReviewedLayeredRoadCrossing,
  restoreInstalledRoadCrossing,
  reviewLayeredRoadCrossing,
  roadCrossingDraft,
} from "../../../apps/client/composition/transport/road-crossing";
import { materializeSite } from "../../../apps/client/compute/site";
import { sizeShadows } from "../../../apps/client/rendering/atmosphere/shadow-volume";
import { signedShadows } from "../../../apps/client/rendering/site/signed-shadows";
import { upload } from "../../../apps/client/rendering/site/batch-upload";
import { mountCommittedRoadDisplay } from "../../../apps/client/rendering/site/transport/committed-display";
import { transport } from "../assets/site-transport";

const id = (name: string) => parseDurableId("road-view:" + name, "");
const active = new AbortController().signal;

async function signedWorld() {
  const kit = await roadPageSite();
  const genesis = {
    world: id("world"),
    timeline: id("origin"),
    catalog: kit.metadata.lock,
    seed: parseWorldSeed(2597140),
    revision: 0,
    writerEpoch: 1,
    nextSequence: 1,
  };
  const root = new WorldJournal(genesis);
  const draft = siteDraft(genesis, {
    size: 19,
    cellSize: 6.25,
    relief: 0,
    style: { hue: 44, period: 0.7, richness: 0.42 },
    vegetation: 0,
    rivers: 0,
    lakes: 0,
    samples: [],
    items: [],
    links: [],
    courses: [
      {
        id: "avenue",
        layer: "road",
        vertices: [
          [11, 0],
          [11, 7],
        ],
      },
    ],
  });
  const site = await siteGeneration(root, undefined, { installation: kit });
  if ((await site.handle(canonicalJson(draft), active)).kind !== "Committed")
    throw Error("No natural signed survey");
  const discovered = await discoverInstalledRoadOutlets(root, active);
  const outlet = discovered.kind === "Discovered" ? discovered.outlets[0] : undefined;
  const road = outlet && roadCrossingDraft(root, outlet, id("approved"), 42);
  if (!outlet || !road) throw Error("No approved physical outlet");
  const reviewed = await reviewLayeredRoadCrossing(root, outlet, canonicalJson(road), active);
  if (reviewed.kind !== "Reviewed") throw Error(canonicalJson(reviewed));
  const result = await applyReviewedLayeredRoadCrossing(root, reviewed, active);
  if (result.kind !== "Committed") throw Error(canonicalJson(result));
  const saved = root.captureRootCheckpoint();
  const journal = WorldJournal.recover(genesis, saved).fork(id("read-only"));
  const head = journal.head();
  const scope = {
    world: head.world,
    timeline: head.timeline,
    catalog: head.catalog,
    owner: reviewed.sourceOwner,
    revision: head.revision,
    commandCursor: head.commandCursor,
  };
  const group = await restoreInstalledRoadCrossing(journal, scope, active);
  if (group.kind !== "Ready") throw Error(canonicalJson(group));
  return { journal, kit, group, scope };
}

async function view() {
  const { journal, kit, group, scope } = await signedWorld();
  const { request, plan } = await restoreSite(journal, undefined, kit);
  const log = new Telemetry("test.committed.road.display", false),
    span = log.start("test.road.attachment"),
    trace = log.inject(span),
    worker = transport(log);
  const engine = new NullEngine();
  const scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  new ArcRotateCamera("road inspection", 1, 1, 18, Vector3.Zero(), scene);
  new HemisphericLight("sky", Vector3.Up(), scene);
  const batches = new Map<AbstractMesh, SiteBatch>(),
    materials = new Map<SiteMaterial, PBRMaterial>();
  const status: { dataset: DOMStringMap } = { dataset: {} };
  const ctl = new AbortController();
  try {
    const original = await materializeSite(
      worker.pool,
      request,
      plan,
      log,
      trace,
      ctl.signal,
      "near",
      kit.metadata.lock,
    );
    const material = (slot: SiteMaterial) => {
      let m = materials.get(slot);
      if (!m) {
        m = new PBRMaterial("site-" + slot, scene);
        materials.set(slot, m);
      }
      return m;
    };
    for (const batch of original.batches) {
      const mesh = new Mesh(batch.material, scene);
      upload(mesh, batch, material(batch.material));
      batches.set(mesh, batch);
    }
    const receipt = { journal, kit, group };
    const host = {
      scene,
      plan,
      request,
      kit,
      catalog: kit.metadata.lock,
      original,
      batches,
      status,
      pool: worker.pool,
      telemetry: log,
      trace,
      current: () => !ctl.signal.aborted,
      material,
    };
    return {
      host,
      scope,
      receipt,
      ctl,
      status,
      batches,
      scene,
      dispose: () => {
        ctl.abort();
        engine.dispose();
        worker.pool.dispose();
        log.finish(span, "ok");
      },
    };
  } catch (error) {
    ctl.abort();
    engine.dispose();
    worker.pool.dispose();
    log.finish(span, "error");
    throw error;
  }
}

it("mounts the actor-free signed page and committed road in one existing native Site scene, then retires it on a changed writer", async () => {
  const { host, receipt, ctl, status, batches, scene, dispose } = await view();
  try {
    const retained = [...batches.keys()],
      before = receipt.journal.snapshot();
    const lease = await mountCommittedRoadDisplay(host, receipt, ctl.signal);
    const lane = receipt.group.stock.find((p) => p.kind === "lane");
    if (!lane) throw Error("Missing actual upper roadway");
    await expect(mountCommittedRoadDisplay(host, receipt, ctl.signal)).rejects.toThrow(
      "already owned",
    );
    expect(status.dataset.committedRoad).toBeUndefined();
    scene.render();
    expect(status.dataset.committedRoad).toBe("visible");
    expect(status.dataset.committedRoadOwners).toBe("3");
    expect(status.dataset.committedRoadOwner).toBe(lane.owner);
    expect(lease.bounds(lane.owner)).toEqual(lease.focus);
    expect(scene.getPhysicsEngine()).toBeUndefined();
    const x = (lease.focus.min[0] + lease.focus.max[0]) / 2,
      z = (lease.focus.min[2] + lease.focus.max[2]) / 2;
    const ray = new Ray(new Vector3(x + 0.1, lease.focus.max[1] + 2, z), Vector3.Down(), 12);
    const pick = (selector: (part: SiteBatch["parts"][number]) => boolean) => {
      const hit = scene.pickWithRay(ray, (mesh) => {
        const batch = batches.get(mesh);
        return !!batch?.parts.some(selector);
      });
      const batch = hit?.pickedMesh && batches.get(hit.pickedMesh);
      const part = batch && sitePartAtFace(batch, hit.faceId);
      if (!part || !hit.pickedPoint || !hit.pickedMesh) throw Error("Missing visible road surface");
      expect(selector(part)).toBe(true);
      expect(hit.pickedMesh.position.asArray()).toEqual([
        receipt.group.source.origin[0],
        0,
        receipt.group.source.origin[1],
      ]);
      return hit.pickedPoint.y;
    };
    const deck = pick((part) => part.owner === lane.owner && part.part === "pavement"),
      lower = pick((part) => part.owner === null && part.part === "path");
    expect(deck - lower).toBeGreaterThan(3);
    expect(receipt.journal.snapshot()).toEqual(before);
    receipt.journal.acquireWriter();
    scene.render();
    expect(lease.current()).toBe(false);
    expect(status.dataset.committedRoad).toBeUndefined();
    expect([...batches.keys()]).toEqual(retained);
    expect(receipt.journal.head().revision).toBe(before.head.revision);
    lease.dispose();
  } finally {
    dispose();
  }
});

it("refuses forged readback or a changed render stream before making any new owner visible", async () => {
  const { host, receipt, scope, ctl, status, batches, scene, dispose } = await view();
  try {
    const retained = [...batches.keys()];
    await expect(
      mountCommittedRoadDisplay(host, { ...receipt, group: { ...receipt.group } }, ctl.signal),
    ).rejects.toThrow("Foreign committed road display");
    const lane = receipt.group.stock.find((p) => p.kind === "lane");
    if (!lane) throw Error("No sealed lane bytes");
    lane.geometry.normals[0] = 4;
    await expect(mountCommittedRoadDisplay(host, receipt, ctl.signal)).rejects.toThrow(
      "Unverified committed road display geometry",
    );
    expect([...batches.keys()]).toEqual(retained);
    expect(scene.meshes).toEqual(retained);
    expect(status.dataset.committedRoad).toBeUndefined();

    // A new exact cold read, not the altered arrays, can still open this same Scene.
    const group = await restoreInstalledRoadCrossing(receipt.journal, scope, ctl.signal);
    if (group.kind !== "Ready") throw Error(canonicalJson(group));
    const lease = await mountCommittedRoadDisplay(host, { ...receipt, group }, ctl.signal);
    expect(lease.current()).toBe(true);
    ctl.abort();
    expect(lease.current()).toBe(false);
    expect([...batches.keys()]).toEqual(retained);
    expect(scene.meshes).toEqual(retained);
  } finally {
    dispose();
  }
});

it("lights a retained overpass with its actual casters and restores the old solar aperture on withdrawal", async () => {
  const { host, receipt, ctl, batches, scene, dispose } = await view();
  try {
    const sun = new DirectionalLight("site sun", new Vector3(0.4, -0.5, 0.3), scene);
    const shadow = new ShadowGenerator(1024, sun);
    const size = [119, 9, 119] as const;
    const volume = { center: Vector3.Zero(), span: 0 };
    sizeShadows(sun, shadow, volume, size);
    const map = shadow.getShadowMap();
    if (!map) throw Error("Missing real native depth map");
    for (const mesh of batches.keys()) shadow.addShadowCaster(mesh);
    const original = (map.renderList ?? []).map((mesh) => mesh.uniqueId);
    const originalFrustum = sun.shadowFrustumSize;
    const withShadows = {
      ...host,
      openShadows: () => signedShadows(scene, sun, shadow, volume, size, batches),
    };
    const mounted = await mountCommittedRoadDisplay(withShadows, receipt, ctl.signal);
    const ownRoad = [...batches].filter(([, batch]) =>
      batch.parts.some(({ owner }) => owner !== null),
    );
    const lower = [...batches].filter(
      ([mesh, batch]) =>
        !original.includes(mesh.uniqueId) &&
        batch.parts.length > 0 &&
        batch.parts.every(({ owner, part }) => owner === null && part === "path"),
    );
    expect(ownRoad.length).toBeGreaterThan(2);
    expect(lower.length).toBeGreaterThan(0);
    expect(map.renderList?.map((mesh) => mesh.uniqueId)).toEqual(original);
    scene.render();
    expect(scene.shadowsEnabled).toBe(true);
    expect(ownRoad.every(([mesh]) => map.renderList?.includes(mesh))).toBe(true);
    expect(lower.every(([mesh]) => mesh.receiveShadows && !map.renderList?.includes(mesh))).toBe(
      true,
    );

    // Independently measure the displayed indices through Babylon's actual world transforms.
    // The extra page translation must contribute; raw page-local bounds are not this aperture.
    const min = new Vector3(Infinity, Infinity, Infinity);
    const max = new Vector3(-Infinity, -Infinity, -Infinity);
    const point = Vector3.Zero();
    for (const [mesh, batch] of batches) {
      const world = mesh.getWorldMatrix();
      for (const corner of batch.indices) {
        Vector3.TransformCoordinatesFromFloatsToRef(
          Number(batch.positions[3 * corner]),
          Number(batch.positions[3 * corner + 1]),
          Number(batch.positions[3 * corner + 2]),
          world,
          point,
        );
        min.minimizeInPlace(point);
        max.maximizeInPlace(point);
      }
    }
    expect(volume.center.x).toBeCloseTo((min.x + max.x) / 2, 5);
    expect(volume.center.z).toBeCloseTo((min.z + max.z) / 2, 5);
    expect(sun.shadowFrustumSize).toBeCloseTo(max.subtract(min).length() * 1.13, 5);
    expect(sun.shadowFrustumSize).toBeGreaterThan(originalFrustum);
    receipt.journal.acquireWriter();
    scene.render();
    expect(mounted.current()).toBe(false);
    expect(map.renderList?.map((mesh) => mesh.uniqueId)).toEqual(original);
    expect(sun.shadowFrustumSize).toBe(originalFrustum);
    expect(volume.center.asArray()).toEqual([0, 0, 0]);
  } finally {
    dispose();
  }
});
