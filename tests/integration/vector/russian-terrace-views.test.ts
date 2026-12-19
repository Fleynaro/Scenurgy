import { createHash } from "node:crypto";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Scene } from "@babylonjs/core/scene";
import { openVectorGeneration, type Instance, type Lod, type ProjectedMesh } from "@scenurgy/generation-pack";
import { expect, it, vi } from "vitest";
import { sampling } from "../../../apps/client/gallery/rendering/quality";
import { prepareChannels } from "../../../apps/client/generation/channels";
import type { FrameData } from "../../../apps/client/generation/gateway";
import { surfaces } from "../../../apps/client/generation/materials";
import { buffers, packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { install, WindowStream } from "../../../apps/client/generation/residency";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { terraceViews } from "../../../apps/client/generation/terrace-views";

const page = { x: 1, z: 1 };

function signature(draws: readonly ProjectedMesh[]) {
  const digest = createHash("sha256");
  for (const m of draws) {
    if (m.groundProfile !== "sod") continue;
    if (!m.normals || !m.colors || !m.surfaceMap || !m.surfaces) throw Error("Missing streams");
    for (const [j, n] of m.indices.entries()) {
      const face = m.surfaces.find(s => j >= s.firstIndex && j < s.firstIndex + s.indexCount);
      if (!face) throw Error("Unpickable sod");
      const { firstIndex, ...semantic } = face;
      digest.update(JSON.stringify([semantic, j - firstIndex, m.material, m.color, m.roughness, m.metallic]));
      digest.update(m.positions.subarray(3*n, 3*n+3)).update(m.normals.subarray(3*n, 3*n+3));
      digest.update(m.colors.subarray(4*n, 4*n+4)).update(m.surfaceMap.uv.subarray(2*n, 2*n+2));
    }
  }
  return digest.digest("hex");
}

async function exercise(owners: Instance[], lod: Lod, fixture: FrameData) {
  const engine = new NullEngine(), scene = new Scene(engine);
  const ready = vi.spyOn(Mesh.prototype, "isReady").mockReturnValue(true);
  try {
    const create = surfaces(scene, sampling("standard", engine.getCaps(), 600, 400, 1));
    // A preview without the signed owner suffix submits stock in its original order.
    const control = install({ ...fixture, instances: owners.map(i => ({...i, id: i.id + ":stock"})) }, create);
    const packed = install(fixture, create);
    expect(packed.triangles).toBe(control.triangles);
    expect(packed.bytes).toBeLessThanOrEqual(control.bytes);
    expect(packed.images).toEqual(control.images);
    for (const key of ["center", "size"] as const)
      for (const axis of ["x","y","z"] as const)
        expect(packed[key][axis]).toBeCloseTo(control[key][axis], 5);
    const count = control.binding.size - packed.binding.size;
    console.log("BedDraws", JSON.stringify({ lod, sites: owners.length, before: control.binding.size,
      after: packed.binding.size, count, triangles: packed.triangles, bytes:[control.bytes,packed.bytes] }));
    if (lod === 2) { expect(count).toBe(0); return; }
    if (count < owners.length) {
      const item = owners[0], m = item?.meshes.find(t=>t.groundProfile==="sod");
      console.log("Guard", item?.classId, item?.context?.region, !!item?.contact, m && Object.keys(m), m?.part,
        m?.surfaces?.length,m?.positions.length,m?.indices.length,m?.surfaceMap?.repeatV);
    }
    expect(count).toBeGreaterThanOrEqual(owners.length);
    expect(control.casters.length - packed.casters.length).toBe(count);
    for (const owner of owners) {
      const native = owner.meshes;
      const draws = packed.terraceViews?.get(native);
      if (!draws) throw Error("No registered bed pair");
      // All range owners are resolved by face index just as in viewer.ts.
      expect(signature(draws)).toBe(signature(native));
      expect(draws.filter(m => m.groundProfile !== "sod")).toEqual(native.filter(m => m.groundProfile !== "sod"));
      const joined = draws.find(m => m.part === "terrace-sod-pair");
      if (!joined) throw Error("No paired surface");
      const first = native.find(m => m.part === joined.surfaces?.[0]?.part);
      const mesh = packed.templates.get(joined), reference = first && control.templates.get(first);
      if (!mesh || !reference) throw Error("No actual native draw");
      expect(packed.binding.get(mesh)?.instances[0]).toBe(owner);
      expect(mesh.material).toBe(reference.material);
      expect(mesh.receiveShadows && mesh.isPickable && packed.casters.includes(mesh)).toBe(true);
      expect(mesh.getWorldMatrix().asArray()).toEqual(reference.getWorldMatrix().asArray());
      expect(joined.surfaceMap?.rgba).toBe(first?.surfaceMap?.rgba);
    }
    const sample = owners[0];
    if (!sample) throw Error("Missing sampled crop");
    const pair = sample.meshes.filter(m => m.groundProfile === "sod").slice(0, 2);
    const a = pair[0], b = pair[1];
    if (!a || !b?.surfaceMap) throw Error("No signed pair");
    expect(terraceViews({...sample, meshes: pair}, new Map())).toHaveLength(1);
    const alternate = { ...b.surfaceMap, rgba: b.surfaceMap.rgba.slice() };
    for (const other of [{...b, opacity: .6}, {...b, surfaceMap: alternate},
      {...b, unlit: true}, {...b, roughness: .5}, {...b, surfaces: []}]) {
      const crop = [a, other];
      expect(terraceViews({...sample, meshes: crop}, new Map())).toBe(crop);
    }
    const alone = [a];
    expect(terraceViews({...sample, meshes: alone}, new Map())).toBe(alone);

    if (lod !== 1) return;
    const stream = new WindowStream(create, () => 0);
    const move = async (next: FrameData, previous: typeof packed) => {
      const request = stream.prepare(Promise.resolve(next), previous);
      await Promise.resolve();
      for (let i=0; i<40; i++) stream.pump();
      expect(await request).toBe(next);
      return stream.commit(next);
    };
    const same = await move({...fixture, center: {x: 2, z: 1}}, packed);
    expect(same.retained).toBe(packed.binding.size);
    expect(same.terraceViews?.get(sample.meshes)).toBe(packed.terraceViews?.get(sample.meshes));
    const part = same.terraceViews?.get(sample.meshes)?.find(m => m.part === "terrace-sod-pair");
    const mesh = part && same.templates.get(part);
    if (!mesh) throw Error("Missing retained draw");
    expect(mesh.getWorldMatrix().getTranslation().x).toBeCloseTo(sample.at.x - 320, 4);
    const remaining = await move({...fixture, instances: owners.slice(1)}, same);
    expect(remaining.terraceViews?.has(sample.meshes)).toBe(false);
    expect(remaining.binding.has(mesh) || mesh.isEnabled()).toBe(false);
    for (let i=0; i<40; i++) stream.pump();
    expect(mesh.isDisposed()).toBe(true);
  } finally {
    ready.mockRestore();
    engine.dispose();
  }
}

it("preserves signed lawn faces, material, shadow fit and lease bounds across terrace rebases", async () => {
  const map = russiaWorldExamples.find(e => e.map.seed === 30691 && e.map.features.some(f => f.id === "Kama"))?.map;
  if (!map) throw Error("Missing hillside case");
  const gen = openVectorGeneration(map);
  for (const lod of [1,0,2] as const) {
    const result = await gen.page({ page, lod });
    expect(result.issues).toEqual([]);
    const stamp = {page,lod,epoch:1,revision:1};
    const packet = readPacket(structuredClone({result,stamp,elapsedMs:0}),stamp);
    prepareChannels(packet);
    const owners = packet.result.instances.filter(i => i.id.endsWith(":terrace") && i.params?.frontWalk);
    expect(owners.length).toBeGreaterThan(1);
    const snapshot = () => {
      const hash = createHash("sha256");
      for (const data of buffers(packet)) hash.update(new Uint8Array(data));
      return { bytes: packetBytes(packet), fingerprint: hash.digest("hex") };
    };
    const before = snapshot();
    await exercise(owners, lod, { map, center:page, instances:owners, lod, hour:15, radius:1,
      stats:{workers:1,epoch:1,revision:1,pages:1,cacheHits:0,wallMs:0,workerMs:0,owners:0,bytes:before.bytes} });
    expect(snapshot()).toEqual(before);
  }
},26000);
