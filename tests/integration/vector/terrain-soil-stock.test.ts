import { createHash } from "node:crypto";
import { once } from "node:events";
import { MessageChannel } from "node:worker_threads";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { Scene } from "@babylonjs/core/scene";
import { LIMITS, openVectorGeneration, type PageResult } from "@scenurgy/generation-pack";
import { expect, it, vi } from "vitest";
import { sampling } from "../../../apps/client/gallery/rendering/quality";
import { prepareChannels } from "../../../apps/client/generation/channels";
import type { FrameData } from "../../../apps/client/generation/gateway";
import { surfaces } from "../../../apps/client/generation/materials";
import { buffers, packetBytes, readPacket, type Packet } from "../../../apps/client/generation/packet";
import { install } from "../../../apps/client/generation/residency";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
// eslint-disable-next-line no-restricted-imports -- Exercise the leaf that certifies generated stock.
import { aggregate, sharePageSoil } from "../../../asset-packs/generation/terrain/aggregate";

const page = { x: 0, z: 0 };
const stockBytes = 128 * 128 * 4;
const stockMipCharge = 87_380; // 4 * (128² + 64² + … + 1)
const map = russiaWorldExamples.find(x => x.name === "Russian city · Capital avenue")?.map;

/** The real native terrain, not another lawn or a pre-rendered texture. */
function ground(result: PageResult) {
  const instance = result.instances.find(i => i.providerId === "generation:relief" && i.classId === "terrain");
  const mesh = instance?.meshes[0];
  if (!instance || !mesh?.surfaceMap) throw Error("No native stock terrain");
  return { instance, mesh, rgba: mesh.surfaceMap.rgba };
}

/** @returns Pavement uses of the same pixels, not other same-size lawn recipes. */
function matches(result: PageResult) {
  const { rgba } = ground(result);
  return result.instances.filter(i => i.providerId === "base.public-paving").flatMap(instance =>
    instance.meshes.filter(m => m.surfaceMap?.rgba === rgba).map(mesh => ({ instance, mesh })));
}

/** Recreate the actual old two-image shape at this signed control page
 * without undoing any provider, physical contact or regulator change. */
function separateStock(result: PageResult): PageResult {
  const { rgba } = ground(result), duplicate = rgba.slice();
  return { ...result, instances: result.instances.map(item =>
    item.providerId !== "base.public-paving" ? item : {
      ...item, meshes: item.meshes.map(mesh => {
        const surfaceMap = mesh.surfaceMap;
        return surfaceMap?.rgba !== rgba ? mesh : { ...mesh, surfaceMap: { ...surfaceMap, rgba: duplicate } };
      }),
    },
  ) };
}

function pixels(image: Uint8Array) {
  return createHash("sha256").update(image).digest("hex");
}

it("transfers one identical soil stock through a real message port and retains page-local ownership", async () => {
  if (!map) throw Error("Missing Capital fixture");
  const run = openVectorGeneration(map), lod = 0;
  const stamp = { page, lod, revision: 1, epoch: 1 } as const;
  const result = await run.page({ page, lod });
  expect(result.issues).toEqual([]);
  expect(matches(result).length).toBeGreaterThan(2);
  const known = pixels(ground(result).rgba);
  function stage(content: PageResult) {
    const packet = structuredClone(readPacket({ stamp, result: content, elapsedMs: 0 }, stamp));
    prepareChannels(packet);
    return packet;
  }
  const combined = stage(result), split = stage(separateStock(result));
  const shared = buffers(combined), separate = buffers(split);
  const transferred = (all: ArrayBuffer[]) => all.reduce((n, b) => n + b.byteLength, 0);
  expect(transferred(separate) - transferred(shared)).toBe(stockBytes);
  expect(separate.length - shared.length).toBe(1);
  expect(packetBytes(split) - packetBytes(combined)).toBe(stockBytes + 24);
  expect(packetBytes(combined)).toBeLessThan(LIMITS.pageBytes);
  const { port1, port2 } = new MessageChannel();
  try {
    const receive = once(port2, "message");
    port1.postMessage(combined, shared);
    const received: unknown[] = await receive;
    expect(shared.every(b => b.byteLength === 0)).toBe(true);
    const decoded = readPacket(received[0] as Packet, stamp, "frame");
    const terrain = ground(decoded.result);
    expect(pixels(terrain.rgba)).toBe(known);
    const lawn = matches(decoded.result);
    expect(lawn).toHaveLength(matches(result).length);
    expect(buffers(decoded).filter(b => b === terrain.rgba.buffer)).toHaveLength(1);
    expect(new Set(lawn.map(m => m.mesh.surfaceMap?.uv)).size).toBe(lawn.length);
    // A receiving tool can dispose or alter its own storage without affecting
    // either the runner's raw result or another generation demand.
    terrain.rgba.fill(0);
    expect(pixels(ground(result).rgba)).toBe(known);
    const again = await run.page({ page, lod });
    expect(pixels(ground(again).rgba)).toBe(known);
    expect(ground(again).rgba).not.toBe(ground(result).rgba);
    expect(matches(again)).toHaveLength(lawn.length);
  } finally {
    port1.close();
    port2.close();
  }
}, 18_000);

it("uses one Babylon albedo texture and charges one mip chain without dropping a draw", async () => {
  if (!map) throw Error("Missing Capital fixture");
  const lod = 1;
  const result = await openVectorGeneration(map).page({ page, lod });
  const control = separateStock(result), terrain = ground(result);
  const lawn = matches(result)[0];
  if (!lawn) throw Error("No native compatible lawn");
  const ready = vi.spyOn(Mesh.prototype, "isReady").mockReturnValue(true);
  const admittedMap = map;
  try {
    function inspect(content: PageResult) {
      // Only the two witnessed submissions: their UVs and independent PBR
      // material IDs survive; object/ground geometry and input view are equal.
      const native = ground(content), paving = content.instances.find(i => i.id === lawn?.instance.id);
      const blade = paving?.meshes.find(m => m.part === lawn?.mesh.part);
      if (!paving || !blade) throw Error("Missing observed terrain pair");
      const engine = new NullEngine(), scene = new Scene(engine);
      try {
        const frame: FrameData = {
          map: admittedMap, center: page, lod, hour: 15, radius: 1,
          instances: [native.instance, { ...paving, meshes: [blade] }],
          stats: { workers: 1, epoch: 1, revision: 1, pages: 1, cacheHits: 0, wallMs: 0, workerMs: 0, owners: 0, bytes: 0 },
        };
        const lease = install(frame, surfaces(scene, sampling("standard", engine.getCaps(), 320, 180, 1)));
        const materials = [native.mesh, blade].map(part => lease.templates.get(part)?.material);
        if (!materials.every(m => m instanceof PBRMaterial)) throw Error("No admitted PBR terrain pair");
        const images = materials.map(m => m.albedoTexture);
        const mipmaps = images.map(m => m?.getInternalTexture()?.generateMipMaps);
        return {
          bytes: lease.bytes,
          images: lease.images.size,
          textures: new Set(images).size,
          triangles: lease.triangles,
          draws: lease.templates.size,
          mipmaps,
        };
      } finally {
        scene.dispose();
        engine.dispose();
      }
    }
    const before = inspect(control), after = inspect(result);
    expect(before).toMatchObject({ images: 2, textures: 2, draws: 2, mipmaps: [true, true] });
    expect(after).toMatchObject({ images: 1, textures: 1, draws: 2, mipmaps: [true, true] });
    expect(after.triangles).toBe(before.triangles);
    expect(before.bytes - after.bytes).toBe(stockMipCharge);
    expect(ground(control).rgba).toBe(terrain.rgba);
  } finally {
    ready.mockRestore();
  }
}, 12_000);

it("declines unrelated, incompatible, or independently changed pixels", async () => {
  if (!map) throw Error("Missing Capital fixture");
  const result = await openVectorGeneration(map).page({ page, lod: 2 });
  expect(result.issues).toEqual([]);
  expect(matches(result)).toHaveLength(0);
  const rock = aggregate("rock", [0, 0]);
  const stock = aggregate("soil", [0, 0]);
  const changed = aggregate("soil", [0, 0]);
  const sample = changed.rgba[37];
  if (sample === undefined) throw Error("Missing soil control pixel");
  changed.rgba[37] = 211 ^ sample;
  const raw = result.instances.find(i => i.providerId === "base.public-paving");
  const original = raw?.meshes[0];
  if (!raw || !original) throw Error("Missing real paving prototype");
  const clamp = { width: stock.width, height: stock.height, rgba: stock.rgba, uv: stock.uv };
  for (const surfaceMap of [
    rock, changed, { ...stock, rgba: stock.rgba.slice() }, clamp,
    { ...stock, grain: .7 }, { ...stock, alpha: true },
  ]) {
    const occurrence = { ...raw, meshes: [{ ...original, surfaceMap }] };
    expect(sharePageSoil(stock, [occurrence])[0]).toBe(occurrence);
  }
  const intact = aggregate("soil", [0.2, 0.6]);
  const occurrence = { ...raw, meshes: [{ ...original, surfaceMap: intact }] };
  const shared = sharePageSoil(stock, [occurrence])[0]?.meshes[0]?.surfaceMap;
  expect(shared?.rgba).toBe(stock.rgba);
  expect(shared?.uv).toBe(intact.uv);
  expect(occurrence.meshes[0]?.surfaceMap.rgba).toBe(intact.rgba);
}, 10_000);
