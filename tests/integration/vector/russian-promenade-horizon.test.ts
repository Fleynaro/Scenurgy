import { LIMITS, openVectorGeneration, owner } from "@scenurgy/generation-pack";
import { growth, treePortrait } from "@scenurgy/nature-pack/trees";
import { expect, it } from "vitest";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";

it("keeps each fitted avenue tree, including secondary nursery stock, in the owner skyline", async () => {
  const map = russiaWorldExamples.find(e => e.map.seed === 176)?.map;
  if (!map) throw Error("Missing panel-estate example");
  const engine = openVectorGeneration(map);
  const page = { x: 0, z: 0 }, lod = 2;
  const h = await engine.page({ page, lod, horizon: true });
  const near = await engine.page({ page, lod });
  expect([...near.issues, ...h.issues]).toEqual([]);
  const stamp = { page, lod, revision: 1, epoch: 1, horizon: true } as const;
  expect(packetBytes(readPacket({ result: h, stamp, elapsedMs: 0 }, stamp))).toBeLessThanOrEqual(LIMITS.pageBytes);
  const trees = near.instances.filter(i => i.classId === "tree" && i.id.includes('"promenade"'));
  expect(trees.length).toBeGreaterThan(1);
  expect(trees.some(t => Number(t.params?.radius) <= 1.5)).toBe(true);
  const batch = h.instances.find(i => owner(i.at).x === page.x && owner(i.at).z === page.z);
  const mesh = batch?.meshes.find(m => m.part === "horizon");
  if (!batch || !mesh) throw Error("Missing owner skyline");
  const parts = (mesh.surfaces ?? []).filter(s => s.part.includes('"promenade"') && s.indexCount > 0);
  expect(parts.map(p => p.part).sort()).toEqual(trees.map(t => t.id).sort());
  for (const tree of trees) {
    const part = parts.find(p => p.part === tree.id);
    if (!part || !tree.params) throw Error("Missing fitted planting");
    // Exact live stock values, not a radius proxy or a count of arbitrary
    // low-poly canopies. Assert topology and orientation at the actual root.
    const source = treePortrait(growth({ ...tree.params, seed: Number(tree.params.seed) }), true);
    expect(part.indexCount).toBe(source.indices.length);
    const c = Math.cos(tree.yaw), s = Math.sin(tree.yaw);
    for (const [i, index] of source.indices.entries()) {
      const out = Number(mesh.indices[part.firstIndex + i]) * 3;
      const x = Number(source.positions[index * 3]), y = Number(source.positions[index * 3 + 1]);
      const z = Number(source.positions[index * 3 + 2]);
      expect(mesh.positions[out]).toBeCloseTo(tree.at.x - batch.at.x + c * x + s * z, 4);
      expect(mesh.positions[out + 1]).toBeCloseTo(tree.at.y + y, 4);
      expect(mesh.positions[out + 2]).toBeCloseTo(tree.at.z - batch.at.z - s * x + c * z, 4);
    }
  }
}, 25_000);
