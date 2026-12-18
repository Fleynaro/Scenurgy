import { strict as assert } from "node:assert";
import { it } from "vitest";
import {
  LIMITS, openVectorGeneration, owner, type Instance, type Lod, type ProjectedMesh, type XZ,
} from "@scenurgy/generation-pack";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { pitch, SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { address, offset, relative } from "../../../asset-packs/generation/urban/metric";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";

const scenes = [
  { name: "American and Russian districts", seed: 30691, page: { x: -2, z: 0 },
    id: address("Border-towns", "parcel", -3, -1, "n", 1), seats: 3 },
  { name: "River town", seed: 23041, page: { x: -1, z: 0 },
    id: address("River-town", "parcel", -1, 0, "e", 0), seats: 2 },
] as const;

function rectangle(mesh: ProjectedMesh) {
  const face = mesh.surfaces?.find(s => s.part.endsWith(".walk"));
  assert(face && face.indexCount >= 6, "not a physical walking surface");
  const vertices: XZ[] = [];
  for (let a = face.firstIndex; a < face.firstIndex + face.indexCount; a++) {
    const k = 3 * mesh.indices[a]!;
    assert.equal(mesh.positions[k + 1], 0, "a branch step differs from the original parish path");
    assert(mesh.normals && mesh.normals[k + 1]! > .99, "a walkway face is upside down");
    vertices.push({ x: mesh.positions[k]!, z: mesh.positions[k + 2]! });
  }
  return { x0: Math.min(...vertices.map(p => p.x)), x1: Math.max(...vertices.map(p => p.x)),
    z0: Math.min(...vertices.map(p => p.z)), z1: Math.max(...vertices.map(p => p.z)) };
}

function prove(items: readonly Instance[], scene: typeof scenes[number]) {
  const { id, page } = scene;
  const church = items.find(i => i.id === id), pad = items.find(i => i.id === id + ":paving");
  assert(church?.providerId === "russia.church" && pad?.providerId === "generation:parish-court");
  const front = items.filter(i => i.id.startsWith(id + ":parish:west-fence-"));
  assert.equal(front.length, 2);
  const grounds = items.filter(i => i.id.startsWith(id + ":parish:grounds:"));
  const rails = grounds.filter(i => i.classId === "fence"), seats = grounds.filter(i => i.classId === "bench");
  assert.equal(seats.length, scene.seats);
  assert.deepEqual([...new Set(rails.map(i => i.id.split(":").at(-2)))].sort(), ["east", "rear", "west"]);
  assert(rails.length >= 6);
  for (const i of grounds) assert.deepEqual(owner(i.at), page);

  const local = (p: XZ) => relative(church.at, church.yaw, p);
  const frontZ = local(front[0]!.at).z;
  for (const i of [...rails, ...front]) for (const m of i.meshes) for (let s = 0; s < m.indices.length; s += 3) {
    const xyz = [0, 1, 2].map(k => {
      const v = 3 * m.indices[s + k]!;
      return local(offset(i.at, i.yaw, m.positions[v]!, m.positions[v + 2]!));
    });
    if (Math.min(...xyz.map(p => p.z)) > frontZ + .25 ||
        Math.max(...xyz.map(p => p.z)) < frontZ - .25) continue;
    assert(xyz.every(p => p.x >= 1.37) || xyz.every(p => p.x <= -1.37),
      "perimeter enters the original clear pedestrian mouth");
  }

  function path(name: string) {
    const m = pad!.meshes.find(i => i.part === "parish-" + name);
    assert(m, "missing installed path: " + name);
    return rectangle(m);
  }
  const arm = path("flank-branch"), spine = path("flank-spine");
  const near = Math.min(Math.abs(arm.x0), Math.abs(arm.x1));
  assert(Math.abs(near - 1.4) < .004 && Math.abs(arm.z0 - spine.z1) < .004);
  assert(spine.x1 - spine.x0 > 1.43 && arm.z1 - arm.z0 > 1.43);
  assert(arm.z1 < frontZ - .21 && spine.z0 < arm.z0 - 7.0);
  const min = { x: Math.floor((church.at.x - 38) / pitch) * pitch,
    z: Math.floor((church.at.z - 38) / pitch) * pitch };
  const receiver = new SurfaceGrid({ min, max: { x: min.x + 80, z: min.z + 80 } });
  for (const m of pad.meshes) for (const _ of receiver.add(pad, m)) { /* real pad collision */ }
  for (const r of [arm, spine]) {
    for (const dx of [.08, .5, .92]) for (const dz of [.06, .5, .94]) {
      const p = offset(church.at, church.yaw, r.x0 + (r.x1 - r.x0) * dx, r.z0 + (r.z1 - r.z0) * dz);
      const hit = receiver.sample(p.x, p.z, church.at.y + .06);
      assert(hit && Math.abs(hit.y - church.at.y) < .006, "a bank walk is not physically supported");
    }
  }
  for (let j = 0; j < seats.length; j++) {
    const i = seats[j]!, b = path("flank-landing-" + j), anchor = local(i.at);
    assert(b.x0 < anchor.x && b.x1 > anchor.x && b.z0 < anchor.z && b.z1 > anchor.z);
    for (const m of i.meshes) for (let k = 0; k < m.positions.length; k += 3) {
      const p = local(offset(i.at, i.yaw, m.positions[k]!, m.positions[k + 2]!));
      assert(p.x >= b.x0 - .017 && p.x <= b.x1 + .017 && p.z >= b.z0 - .017 && p.z <= b.z1 + .017,
        "seat crosses its fitted landing");
      assert(p.x >= spine.x1 - .007 || p.x <= spine.x0 + .007, "seat blocks the continuous walk");
    }
  }
  return JSON.stringify(grounds.map(i => [i.id, i.at, i.yaw, i.params?.survey ?? null]));
}

for (const scene of scenes) it("has a complete, accessible parish room in " + scene.name, async () => {
  const map = russiaWorldExamples.find(e => e.name.endsWith(scene.name))?.map;
  assert(map?.seed === scene.seed);
  const world = openVectorGeneration(map);
  let layout: string | undefined;
  for (const lod of [2, 1, 0] as const satisfies readonly Lod[]) {
    const result = await world.page({ page: scene.page, lod });
    assert.deepEqual(result.issues, []);
    const current = prove(result.instances, scene);
    if (layout) assert.equal(current, layout, "a doorway or meeting place moved across LOD");
    else layout = current;
    const stamp = { page: scene.page, lod, epoch: 1, revision: 1 };
    assert(packetBytes(readPacket({ stamp, result, elapsedMs: 0 }, stamp)) < LIMITS.pageBytes);
  }
}, 120_000);

