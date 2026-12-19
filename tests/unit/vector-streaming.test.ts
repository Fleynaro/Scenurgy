import { parseLocalId } from "@scenurgy/contracts";
import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Scene } from "@babylonjs/core/scene";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { Material } from "@babylonjs/core/Materials/material";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { RawTexture } from "@babylonjs/core/Materials/Textures/rawTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import type { Instance } from "@scenurgy/generation-pack";
import { hasVertexAlpha, prepareChannels } from "../../apps/client/generation/channels";
import { LIMITS, pageBounds } from "@scenurgy/generation-pack/authoring";
import { readPacket, packetBytes } from "../../apps/client/generation/packet";
import { WindowStream, install } from "../../apps/client/generation/residency";
import { follow, surveyRunway } from "../../apps/client/generation/follow";
import type { FrameData } from "../../apps/client/generation/gateway";
import { surfaces } from "../../apps/client/generation/materials";
import { foliageTextures } from "../../apps/client/generation/foliage-textures";
import { sampling } from "../../apps/client/gallery/rendering/quality";

let engine: NullEngine | undefined;
afterEach(() => {
  engine?.dispose();
  engine = undefined;
  vi.restoreAllMocks();
});

function item(id: string, x: number, meshes?: readonly GalleryMesh[]): Instance {
  return {
    id,
    classId: "deck",
    providerId: "test.deck",
    yaw: 0,
    at: { x, y: 0, z: 0 },
    meshes: meshes ?? [
      {
        part: id,
        material: "stone",
        color: [0.4, 0.3, 0.2],
        positions: new Float32Array([0, 0, 0, 2, 0, 0, 0, 0, 2]),
        indices: new Uint16Array([0, 2, 1]),
      },
    ],
  };
}

function frame(x: number, instances: Instance[]): FrameData {
  return {
    center: { x, z: 0 },
    radius: 1,
    lod: 2,
    hour: 11,
    instances,
    map: { version: 1, mode: "exterior", seed: 321, features: [] },
    stats: {
      workers: 1,
      epoch: x + 2,
      revision: 1,
      pages: 9,
      cacheHits: 6,
      wallMs: 42,
      workerMs: 37,
      owners: 0,
      bytes: 0,
    },
  };
}

function sceneForTest() {
  engine = new NullEngine();
  const scene = new Scene(engine);
  // NullEngine does not run the GPU compilation queue. Use real Babylon
  // transforms, buffers, leases and disposal, controlling only readiness.
  const readiness = vi.spyOn(Mesh.prototype, "isReady").mockReturnValue(true);
  const create = surfaces(scene, sampling("hd", engine.getCaps(), 600, 400, 1));
  // Let each pump do exactly one indivisible operation, without timers.
  let time = 0;
  const now = () => (time += 4);
  const stream = new WindowStream(create, now);
  const common = item("middle", 40);
  const duplicate = item("second", 60, common.meshes);
  const old = install(frame(-1, [item("old", -160), common, duplicate]), create);
  const next = frame(0, [common, duplicate, item("new", 160), item("later", 165)]);
  const lookup = (name: string) => scene.meshes.find((m) => m.name === name);
  const drain = (n = 24) => {
    for (let i = 0; i < n; i++) stream.pump();
  };
  return { create, now, stream, scene, old, next, lookup, drain, readiness };
}

/** A native woodland chart with independent position, colour and UV streams. */
function leafDraw(rgba = new Uint8Array(256 * 256 * 4)): GalleryMesh {
  return {
    part: "tree",
    material: "bark-and-sprays",
    color: [0.7, 0.6, 0.5],
    positions: new Float32Array([0, 0, 0, 0, 2, 0, 1, 0, 0]),
    indices: new Uint16Array([0, 1, 2]),
    surfaceMap: { width: 256, height: 256, rgba, uv: new Float32Array(6), alpha: true, alphaCutoff: 0.34 },
  };
}

function requireLeafMap(part: GalleryMesh) {
  if (!part.surfaceMap) throw Error("Missing foliage chart");
  return part.surfaceMap;
}

describe("scene-local foliage atlas ownership", () => {
  it("uses the hash only as an index, rejects sampler/role mismatches, and bounds live keys", () => {
    const cache = foliageTextures();
    const a = leafDraw();
    const original = requireLeafMap(a);
    const b = leafDraw(original.rgba.slice());
    const key = cache.image(a);
    expect(cache.image(b)).toBe(key);
    const altered = original.rgba.slice();
    altered[5] = 17; // The second 32-bit word is outside the sparse lookup sample.
    expect(cache.image(leafDraw(altered))).not.toBe(key);
    expect(cache.image({ ...a, part: "wall" })).toBe(original.rgba);
    expect(cache.image({ ...a, surfaceMap: { ...original, repeatV: true } })).toBe(original.rgba);
    expect(cache.image({ ...a, surfaceMap: { ...original, alpha: false } })).toBe(original.rgba);
    expect(cache.image({ ...a, surfaceMap: { ...original, grain: 0.5 } })).toBe(original.rgba);
    expect(cache.image({ ...a, surfaceMap: { ...original, emissionMask: true } })).toBe(original.rgba);
    expect(cache.image({ ...a, surfaceMap: { ...original, width: 512, height: 128 } })).toBe(original.rgba);
    expect(cache.image({ ...a, surfaceMap: { ...original, alphaCutoff: 0.4 } })).not.toBe(key);
    const keep = Array.from({ length: 64 }, (_, n) => {
      const draw = leafDraw();
      requireLeafMap(draw).rgba[0] = n + 1;
      return cache.image(draw);
    });
    expect(new Set(keep).size).toBe(64);
    // Capacity loss only removes discovery of an old key; held leases keep it.
    expect(cache.image(a)).toBe(key);
    expect(cache.image(leafDraw(original.rgba.slice()))).not.toBe(key);
    cache.clear();
    expect(cache.image(a)).not.toBe(key);
  });

  it("charges shared mips once, rebuilds the exact source, and retires only with the last draw", async () => {
    const { create, stream, scene, drain } = sceneForTest();
    if (!engine) throw Error("Missing engine");
    const first = leafDraw();
    const firstMap = requireLeafMap(first);
    firstMap.rgba[11] = 151;
    const second = { ...leafDraw(firstMap.rgba.slice()), color: [0.3, 0.4, 0.8] as const };
    const secondMap = requireLeafMap(second);
    secondMap.uv[0] = 0.25;
    const otherRole: GalleryMesh = {
      ...first, part: "wall", material: "paint", surfaceMap: { ...firstMap, alpha: false, repeatV: true },
    };
    const a = item("tree-west", 34, [first]), b = item("tree-east", 41, [second]);
    const old = install(frame(-1, [a, b]), create);
    const mip = 349524;
    expect(old.surfaceTextureBytes).toBe(mip);
    expect(old.reusedFoliageTextureBytes).toBe(mip);
    const aMesh = old.templates.get(first), bMesh = old.templates.get(second);
    const firstMaterial = aMesh?.material, secondMaterial = bMesh?.material;
    if (!(firstMaterial instanceof PBRMaterial) || !(secondMaterial instanceof PBRMaterial))
      throw Error("Missing tree material");
    const texture = firstMaterial.albedoTexture;
    if (!(texture instanceof RawTexture)) throw Error("Missing native atlas");
    expect(secondMaterial.albedoTexture).toBe(texture);
    expect(firstMaterial.albedoColor).not.toEqual(secondMaterial.albedoColor);
    expect(bMesh?.getVerticesData("uv")?.[0]).toBe(0.25);
    expect(firstMaterial.transparencyMode).toBe(Material.MATERIAL_ALPHATEST);
    expect(firstMaterial.alphaCutOff).toBe(0.34);
    expect(texture.gammaSpace).toBe(true);
    expect(texture.wrapV).toBe(Texture.CLAMP_ADDRESSMODE);
    expect(texture.hasAlpha).toBe(true);
    const wall = create(otherRole);
    const wallFinish = wall.material;
    if (!(wallFinish instanceof PBRMaterial)) throw Error("Missing unrelated wall material");
    const wallTexture = wallFinish.albedoTexture;
    expect(wallTexture).not.toBe(texture);
    expect(wallTexture?.hasAlpha).toBe(false);
    expect(wallTexture?.wrapV).toBe(Texture.WRAP_ADDRESSMODE);
    wall.dispose();
    // Drain every incremental disposal before inspecting the surviving texture.
    Array.from(create.sweep());

    const raw = texture.getInternalTexture();
    if (!raw) throw Error("Missing internal texture");
    const upload = vi.spyOn(engine, "createRawTexture");
    // Run Babylon's Raw reconstruction, not a synthetic data copy. The real
    // WebGL context event remains a browser diagnostic, not a NullEngine test.
    raw._rebuild();
    expect(upload).toHaveBeenCalledTimes(1);
    expect(upload.mock.calls[0]?.[0]).toBe(firstMap.rgba);
    expect(texture.getInternalTexture()).toBe(raw);
    expect(secondMaterial.albedoTexture).toBe(texture);
    expect(secondMap.rgba === firstMap.rgba).toBe(false);
    expect(Buffer.compare(secondMap.rgba, firstMap.rgba)).toBe(0);

    const dispose = vi.spyOn(texture, "dispose");
    // A transfer in a later window owns a fresh mesh and view. It must not
    // charge or allocate a second texture while the old two draws are still live.
    upload.mockClear();
    const arrival = leafDraw(secondMap.rgba.slice());
    const shifted = frame(0, [item("tree-arrival", 128, [arrival])]);
    const next = stream.prepare(Promise.resolve(shifted), old);
    await Promise.resolve();
    drain(40);
    expect(await next).toBe(shifted);
    const retained = stream.commit(shifted);
    drain(40);
    expect(retained.surfaceTextureBytes).toBe(mip);
    expect(retained.reusedFoliageTextureBytes).toBe(0);
    const arrivalMaterial = retained.templates.get(arrival)?.material;
    if (!(arrivalMaterial instanceof PBRMaterial)) throw Error("Missing incoming tree");
    expect(arrivalMaterial.albedoTexture).toBe(texture);
    expect(upload).not.toHaveBeenCalled();
    // Distinct new mesh storage: position, computed normal, index and UV.
    expect(stream.stats?.overlapBytes).toBe(old.bytes + 36 + 36 + 6 + 24);
    expect(dispose).not.toHaveBeenCalled();
    const empty = frame(1, [item("after-trees", 160)]);
    const depart = stream.prepare(Promise.resolve(empty), retained);
    await Promise.resolve();
    drain(40);
    expect(await depart).toBe(empty);
    stream.commit(empty);
    drain(40);
    expect(dispose).toHaveBeenCalledTimes(1);
    scene.dispose();
  });
});

describe("staged flight projection", () => {
  it("splits uploads and retirement while keeping one active origin, shadow extent and pick table", async () => {
    const { stream, scene, old, next, lookup, drain } = sceneForTest();
    const middle = lookup("middle");
    const request = stream.prepare(Promise.resolve(next), old);
    await Promise.resolve();
    stream.pump();
    expect(lookup("new")?.isEnabled()).toBe(false);
    expect(lookup("later")).toBeUndefined();
    expect(old.binding.size).toBe(2);
    expect(lookup("old")?.isEnabled()).toBe(true);
    expect(() => stream.commit(next)).toThrow(/not ready/u);
    drain();
    expect(await request).toBe(next);
    expect(() => stream.commit({ ...next })).toThrow(/not ready/u);
    expect(middle?.position.x).toBe(0);
    const current = stream.commit(next);
    expect(current.retained).toBe(1);
    // The single and two-copy meshes use 78 and 206 bytes. The retained
    // two-copy mesh must not be charged twice between leases.
    expect(old.bytes).toBe(284);
    expect(current.bytes).toBe(362);
    expect(stream.stats?.overlapBytes).toBe(440);
    expect(stream.stats?.slices).toBeGreaterThan(1);
    expect(stream.stats?.largestBytes).toBe(78);
    if (!middle) throw Error("Missing retained mesh");
    expect(current.binding.get(middle)?.instances.map((i) => i.id)).toEqual(["middle", "second"]);
    expect(current.origin).toEqual([64, 64]);
    expect(middle.position.x).toBe(-128);
    expect(middle.getWorldMatrix().getTranslation().x).toBe(-128);
    expect(lookup("new")?.isEnabled()).toBe(true);
    expect(lookup("old")?.isEnabled()).toBe(false);
    expect(scene.meshes).toHaveLength(4);
    expect(current.center.x - current.size.x / 2).toBeCloseTo(40 - 64);
    expect(current.center.x + current.size.x / 2).toBeCloseTo(165 + 2 - 64);
    drain();
    expect(scene.meshes).toHaveLength(3);
    expect(lookup("old")).toBeUndefined();
    expect(scene.meshes.every((m) => current.binding.has(m))).toBe(true);
  });

  it("accounts once for a shared mip chain and refuses the next upload before overcommit", async () => {
    const { create, stream, scene, old, next, drain } = sceneForTest();
    const base = item("sample", 30);
    const part = base.meshes[0];
    if (!part) throw Error("Missing fixture");
    const surfaceMap = {
      rgba: new Uint8Array(32),
      width: 4,
      height: 2,
      uv: new Float32Array(6),
    };
    const images = install(
      frame(-1, [
        item("deck", 50, [
          { ...part, surfaceMap },
          { ...part, part: "trim", surfaceMap },
        ]),
      ]),
      create,
    );
    // One shared 4x2 + 2x1 + 1x1 image; each mesh has three UV pairs.
    expect(images.bytes).toBe(44 + (78 + 24) * 2);
    const request = stream.prepare(Promise.resolve(next), {
      ...old,
      bytes: 2 * LIMITS.residentBytes,
    });
    await Promise.resolve();
    drain();
    await expect(request).rejects.toThrow(/overlap budget/u);
    expect(scene.meshes).toHaveLength(4);
    expect(scene.meshes.every((m) => m.isEnabled())).toBe(true);
  });

  it("cancels arrivals before and after generation, midway through upload, and after speculative preparation", async () => {
    const { stream, scene, old, next, drain } = sceneForTest();
    for (const slices of [-1, 0, 1, 2, 20]) {
      const request = stream.prepare(Promise.resolve(next), old);
      if (slices >= 0) await Promise.resolve();
      drain(slices);
      stream.cancel();
      if (slices < 20) await expect(request).rejects.toMatchObject({ name: "AbortError" });
      else expect(await request).toBe(next);
      drain();
      expect(() => stream.commit(next)).toThrow();
      expect(scene.meshes).toHaveLength(2);
      expect(scene.meshes.every((m) => m.isEnabled() && old.binding.has(m))).toBe(true);
    }
  });

  it("keeps the previous lease after allocation failure and drains it before a retry", async () => {
    const { create, now, scene, old, next } = sceneForTest();
    const failing = Object.assign(
      (mesh: GalleryMesh) => {
        if (mesh.part === "later") throw Error("upload failed");
        return create(mesh);
      },
      {
        sweep: create.sweep,
        surfaceImage: create.surfaceImage,
        setQuality: create.setQuality,
        periodFlame: create.periodFlame,
        entryLens: create.entryLens,
        entryAtlasCount: create.entryAtlasCount,
      },
    );
    const stream = new WindowStream(failing, now);
    const request = stream.prepare(Promise.resolve(next), old);
    await Promise.resolve();
    stream.pump();
    stream.pump();
    await expect(request).rejects.toThrow("upload failed");
    expect(scene.meshes).toHaveLength(3);
    const retried = stream.prepare(Promise.resolve(frame(0, [item("retry", 150)])), old);
    await Promise.resolve();
    stream.pump();
    expect(scene.meshes).toHaveLength(2);
    expect(scene.meshes.every((m) => m.isEnabled())).toBe(true);
    for (let n = 0; n < 8; n++) stream.pump();
    expect(stream.commit(await retried).binding.size).toBe(1);
  });

  it("does not move the real flight guard or expose a partial candidate while shaders are pending", async () => {
    const { stream, old, next, drain, readiness } = sceneForTest();
    let warmed = false;
    readiness.mockImplementation(() => warmed);
    let active = old;
    const flight = follow({ position: [0, 10, 0], yaw: 0, pitch: 0 }, { x: -1, z: 0 }, 1, {
      load: () => stream.prepare(Promise.resolve(next), active),
      cancel() {
        stream.cancel();
      },
      replace(data) {
        active = stream.commit(data);
      },
      notice() {},
    });
    const forward = () => flight.project([24, 10, 64], [3, 0]).origin;
    expect(forward()).toEqual([-64, 64]);
    await Promise.resolve();
    drain();
    await Promise.resolve();
    expect(flight.status()).toBe("loading");
    expect(stream.canUseSpareTime).toBe(false);
    expect(flight.guard([226, 64])).toEqual([128, 64]);
    expect(forward()).toEqual([-64, 64]);
    warmed = true;
    drain();
    await new Promise<void>((resolve) => {
      queueMicrotask(resolve);
    });
    expect(forward()).toEqual([64, 64]);
    expect(flight.guard([226, 64])).toEqual([226, 64]);
    expect(active).not.toBe(old);
    flight.close();
  });
});

it("computes vertex alpha in the transfer clone without mutating pinned template data", () => {
  const base = item("deck", 0);
  const mesh = base.meshes[0];
  if (!mesh) throw Error("Missing fixture");
  const colors = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0.5]);
  const part = { ...mesh, colors };
  const opaque = { ...mesh, colors: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1]) };
  const stamp = { revision: 1, epoch: 1, page: { x: 0, z: 0 }, lod: 2 as const };
  const packet = readPacket(
    {
      stamp,
      elapsedMs: 1,
      result: {
        version: 1,
        page: stamp.page,
        bounds: pageBounds(stamp.page),
        dependencies: [],
        issues: [],
        instances: [{ ...base, meshes: [part, opaque, part] }],
      },
    },
    stamp,
  );
  const copy = structuredClone(packet);
  prepareChannels(copy);
  const admitted = readPacket(copy, stamp, "frame");
  const meshes = admitted.result.instances[0]?.meshes;
  expect(meshes?.map(hasVertexAlpha)).toEqual([true, false, true]);
  expect(meshes?.[0]).toBe(meshes?.[2]);
  expect(part).not.toHaveProperty("vertexAlpha");
  expect(packetBytes(copy)).toBeGreaterThan(packetBytes(packet));
});

it("does no shader readiness queries behind an outstanding WebGL command fence", async () => {
  const { stream, old, next, readiness } = sceneForTest();
  const candidate = stream.prepare(Promise.resolve(next), old);
  await Promise.resolve();
  for (let i = 0; i < 50; i++) stream.pump(false, false);
  expect(stream.needsDrain).toBe(true);
  expect(stream.canUseSpareTime).toBe(false);
  expect(readiness).not.toHaveBeenCalled();
  for (let i = 0; i < 20; i++) stream.pump(false, true);
  expect(readiness).toHaveBeenCalledTimes(2);
  expect(stream.commit(await candidate).retained).toBe(1);
});

it("sets clearance from the actual roof of the full survey, never a clipped ring or the native fit alone", () => {
  const { create } = sceneForTest();
  const template = item("tower", 0);
  const outer = Array.from({ length: 40 }, (_, i) => ({
    ...template,
    at: { x: i * 128, y: 70 + i, z: 10 },
  }));
  const native = frame(0, [item("core", 0)]);
  const complete: FrameData = {
    ...native,
    horizon: 3,
    surround: outer,
    stats: {
      ...native.stats,
      horizon: { cells: 40, bytes: 1, hits: 0, sectors: 20, workerMs: 0, wallMs: 0 },
    },
  };
  const lease = install(complete, create);
  expect(lease.runway).toEqual({ reach: 320, height: 173 });
  expect(lease.center.y).toBeCloseTo(0);
  expect(surveyRunway({ ...complete, surround: outer.slice(1) }, 109)).toBeUndefined();
  expect(surveyRunway({ ...complete, radius: 0 }, 109)).toBeUndefined();
  expect(surveyRunway({ ...complete, stats: native.stats }, 109)).toBeUndefined();
});
/** Signed (-1,0) -> (0,0). Ordinary view culls the west side; the incoming
 * rank is deliberately in the opposite order to worker packet order. */
function previewFixture() {
  const { create, scene, stream, drain, lookup, readiness } = sceneForTest();
  const camera = new FreeCamera("flight", new Vector3(0, 4, 0), scene);
  camera.setTarget(new Vector3(220, 8, 0));
  const building = (id: string, x: number): Instance => {
    const part = (suffix: string): GalleryMesh => ({
      part: id + suffix,
      material: "masonry",
      color: [0.6, 0.6, 0.6],
      positions: new Float32Array([0, 0, -7, 0, 35, 0, 0, 0, 7]),
      indices: new Uint16Array([0, 1, 2]),
    });
    return {
      ...item(id, x, [part("-wall"), part("-glass")]),
      at: { x, y: 0, z: 64 },
      providerId: "buildings.house",
      classId: "house",
    };
  };
  const ids = ["street", "nearest", "tree", "west", "further"];
  const batch: GalleryMesh = {
    part: "horizon",
    material: "survey",
    color: [1, 1, 1],
    positions: new Float32Array([0, 0, 0, 0, 1, 0, 1, 0, 0]),
    indices: new Uint16Array(ids.flatMap(() => [0, 1, 2])),
    surfaces: ids.map((part, index) => ({
      part,
      slot: parseLocalId("survey", "owner"),
      firstIndex: index * 3,
      indexCount: 3,
    })),
  };
  const proxy = {
    ...item("old skyline", 120, [batch]),
    classId: "survey",
    providerId: "generation:horizon",
  };
  const lease = install(
    { ...frame(-1, [item("road", 10)]), surround: [proxy], horizon: 3 },
    create,
  );
  const next: FrameData = {
    ...frame(0, [
      item("late", 170),
      building("west", -320),
      building("further", 228),
      building("nearest", 130),
    ]),
    horizon: 3,
  };
  const draw = lease.templates.get(batch);
  if (!draw) throw Error("Missing old survey");
  const drawn = () =>
    draw.subMeshes.map((d) => [d.indexStart, d.indexCount]).sort(([a], [b]) => (a ?? 0) - (b ?? 0));
  return { lookup, draw, drawn, lease, next, stream, drain, readiness };
}

describe("nearest signed façade previews", () => {
  it("shows whole owners nearest first while another shader is pending; restores precise ranges after reversal", async () => {
    const { lookup, draw, drawn, lease, next, stream, drain, readiness } = previewFixture();
    const calls: string[] = [];
    readiness.mockImplementation(function (this: Mesh) {
      calls.push(this.name);
      return this.name !== "late" && this.name !== "further-glass";
    });
    const original = draw.getIndices();
    const request = stream.prepare(Promise.resolve(next), lease);
    await Promise.resolve();
    drain(35);
    expect(calls.slice(0, 2)).toEqual(["nearest-wall", "nearest-glass"]);
    expect(lookup("nearest-wall")?.isEnabled()).toBe(true);
    expect(lookup("nearest-glass")?.isPickable).toBe(false);
    expect(lookup("nearest-wall")?.getWorldMatrix().getTranslation().x).toBe(194);
    expect(lookup("west-wall")?.isEnabled()).toBe(false);
    expect(lookup("further-wall")?.isEnabled()).toBe(false);
    expect(drawn()).toEqual([
      [0, 3],
      [6, 9],
    ]);
    expect(draw.getIndices()).toBe(original);
    expect(lease.origin).toEqual([-64, 64]);
    expect(lease.binding.size).toBe(2);
    expect(() => stream.commit(next)).toThrow(/not ready/u);
    stream.cancel();
    expect(drawn()).toEqual([[0, 15]]);
    expect(lookup("nearest-wall")?.isEnabled()).toBe(false);
    await expect(request).rejects.toMatchObject({ name: "AbortError" });
    drain();
    expect(lookup("nearest-wall")).toBeUndefined();
  });
  it("restores publication space and picking exactly once, even after a partial shader pass", async () => {
    const { lookup, draw, drawn, lease, next, stream, drain, readiness } = previewFixture();
    readiness.mockImplementation(function (this: Mesh) {
      return this.name !== "late";
    });
    const request = stream.prepare(Promise.resolve(next), lease);
    await Promise.resolve();
    drain(30);
    expect(drawn()).toEqual([
      [0, 3],
      [6, 6],
    ]);
    const preview = lookup("nearest-glass");
    readiness.mockReturnValue(true);
    drain();
    const current = stream.commit(await request);
    expect(draw.isEnabled()).toBe(false);
    expect(current.origin).toEqual([64, 64]);
    expect(preview?.getWorldMatrix().getTranslation().x).toBe(66);
    expect(preview?.isPickable).toBe(true);
    expect(preview?.isEnabled()).toBe(true);
    expect(stream.stats?.facades).toBe(2);
    expect(stream.stats?.firstFacadeMs).toBeLessThan(stream.stats?.elapsedMs ?? 0);
  });
  it("skips oversized or shared owner draws without suppressing an unrelated proxy", async () => {
    const { lookup, drawn, lease, next, stream, drain } = previewFixture();
    const revised = {
      ...next,
      instances: next.instances.flatMap((i) => {
        if (i.id === "further") return [i, { ...i, id: "other" }];
        if (i.id !== "nearest") return [i];
        return [{ ...i, meshes: i.meshes.map((m) => ({ ...m, indices: new Uint16Array(96003) })) }];
      }),
    };
    const ready = stream.prepare(Promise.resolve(revised), lease);
    await Promise.resolve();
    drain(35);
    await ready;
    expect(stream.previewCount).toBe(0);
    expect(drawn()).toEqual([[0, 15]]);
    expect(lookup("nearest-glass")?.isEnabled()).toBe(false);
    expect(lookup("further-wall")?.isEnabled()).toBe(false);
    stream.cancel();
  });
  it("does not preview a different revision or leave a cutout if late warming fails", async () => {
    const { lookup, drawn, lease, next, stream, drain, readiness } = previewFixture();
    const changed = { ...next, stats: { ...next.stats, revision: 2 } };
    const stale = stream.prepare(Promise.resolve(changed), lease);
    await Promise.resolve();
    drain(30);
    await stale;
    expect(drawn()).toEqual([[0, 15]]);
    stream.cancel();
    drain();
    readiness.mockImplementation(function (this: Mesh) {
      if (this.name === "late") throw Error("refused shader");
      return true;
    });
    const failed = stream.prepare(Promise.resolve(next), lease);
    await Promise.resolve();
    drain(32);
    await expect(failed).rejects.toThrow(/refused shader/u);
    expect(drawn()).toEqual([[0, 15]]);
    expect(lookup("nearest-glass")?.isEnabled()).not.toBe(true);
  });
});

it("reuses untouched draws only at the identical occupied placement and replaces the pick owner",async()=>{
 const {create,stream,drain,scene}=sceneForTest();
 const glass=item("glass",0).meshes;
 const source={...item("masonry",1),params:{interior:true}};
 const wall=source.meshes[0];
 if(!wall)throw Error("Missing test wall");
 const first={...source,meshes:[...glass,wall]};
 const original=install(frame(0,[first]),create);
 const draw=original.templates.get(wall);
 if(!draw)throw Error("No masonry");
 const damaged={...first,meshes:[wall]};
 const candidate=frame(0,[damaged]);
 const ready=stream.prepare(Promise.resolve(candidate),original);
 await Promise.resolve();
 drain();
 const updated=stream.commit(await ready);
 expect(updated.templates.get(wall)).toBe(draw);
 expect(updated.binding.get(draw)?.instances[0]).toBe(damaged);
 expect(original.binding.get(draw)?.instances[0]).toBe(first);
 expect(stream.stats?.overlapBytes).toBe(original.bytes);
 drain();
 const moved=frame(0,[{...damaged,yaw:1}]);
 const pending=stream.prepare(Promise.resolve(moved),updated);
 await Promise.resolve();
 drain();
 const rotated=stream.commit(await pending);
 expect(rotated.templates.get(wall)).not.toBe(draw);
 drain();
 expect(draw.isDisposed()).toBe(true);
 scene.dispose();
});

it("starts an interactive replacement immediately but still respects the draw fence",async()=>{
 const {stream,old,next,readiness,lookup}=sceneForTest();
 const ready=stream.prepare(Promise.resolve(next),old,true);
 await Promise.resolve();
 // The deterministic clock charges four milliseconds per operation.
 // One immediate slice can allocate the first draw but never warm it.
 expect(stream.canUseSpareTime).toBe(true);
 expect(lookup("new")?.isEnabled()).toBe(false);
 expect(readiness).not.toHaveBeenCalled();
 for(let i=0;i<32;i++)stream.pump(false,false);
 expect(stream.needsDrain).toBe(true);
 expect(readiness).not.toHaveBeenCalled();
 for(let i=0;i<32;i++)stream.pump(false,true);
 stream.commit(await ready);
 expect(readiness).toHaveBeenCalledTimes(2);
 expect(stream.stats?.slices).toBeGreaterThan(1);
});
