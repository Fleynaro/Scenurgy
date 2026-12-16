import {
  openVectorGeneration, owner, LIMITS, type Instance, type VectorMap,
} from "@scenurgy/generation-pack";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { it, expect } from "vitest";

function district(seed: number): VectorMap {
  return { version: 1, mode: "exterior", seed,
    context: { region: "russia", era: "modern", density: 0.47, urbanDetail: 0.91, cost: 0.36 },
    features: [{ id: "Ural", kind: "area", role: "settlement", points: [
      { x: -174, z: -166 }, { x: 310, z: -166 }, { x: 310, z: 306 }, { x: -174, z: 306 },
    ] }] };
}

/** Survey actual panel vertices on each side of the generated door. A
 * narrow unobstructed path cannot be inferred from two slot IDs alone.
 * The second wing may be across a signed worker page seam. */
async function fit(seed: number, lod: 0 | 1 | 2) {
  const run = openVectorGeneration(district(seed));
  const pages = new Map<string, Instance>();
  const known = new Set<string>();
  async function read(page: { x: number; z: number }) {
    const name = JSON.stringify(page);
    if (known.has(name)) return;
    known.add(name);
    const result = await run.page({ page, lod });
    expect(result.issues).toEqual([]);
    const stamp = { page, lod, epoch: 1, revision: 1 };
    expect(packetBytes(readPacket({ stamp, result, elapsedMs: 0 }, stamp))).toBeLessThanOrEqual(LIMITS.pageBytes);
    for (const row of result.instances) pages.set(row.id, row);
  }
  for (const x of [0, -1]) await read({ x, z: 0 });
  const paths = [...pages.values()].filter(i => i.params?.layout === "gate-path");
  expect(paths).toHaveLength(seed === 138 ? 39 : 20);
  const pairs: string[] = [];
  const finishes = new Set();
  let narrow = Infinity;
  for (const path of paths) {
    const key = path.id.slice(0, -":gate-path".length);
    const c = Math.cos(path.yaw), s = Math.sin(path.yaw);
    const band = Number(path.params?.end) - 1.29;
    const sides = [-1, 1].map(sign => sign < 0 ? key + ":gate-west" : key + ":gate-east");
    // 12–37 m surveyed frontages: 2 through 11 m reach brackets all
    // legal panel centres. Resolve only neighbouring owners when needed.
    for (const x of [-11, -2, 2, 11])
      await read(owner({ x: path.at.x + c * x + s * band, z: path.at.z - s * x + c * band }));
    const [west, east] = sides.map(id => pages.get(id));
    if (!west && !east) continue;
    if (!west || !east) throw Error("Unpaired garden fence " + key);
    expect(west.params).toEqual(east.params);
    expect(west.params?.gate).toBe(false);
    finishes.add(west.params?.picketStock);
    for (const row of [west, east]) {
      expect(row.classId).toBe("fence");
      expect(row.yaw).toBe(path.yaw);
      const sign = row === west ? -1 : 1;
      const dx = row.at.x - path.at.x, dz = row.at.z - path.at.z;
      const center = c * dx - s * dz, along = s * dx + c * dz;
      let nearest = Infinity, farthest = 0;
      for (const mesh of row.meshes) {
        for (const i of mesh.indices) {
          const x = (center + Number(mesh.positions[i * 3])) * sign;
          const z = along + Number(mesh.positions[i * 3 + 2]);
          if (Math.abs(z - band) > 0.161) throw Error("Paling in public way " + row.id);
          nearest = Math.min(nearest, x);
          farthest = Math.max(farthest, x);
        }
      }
      expect(nearest).toBeGreaterThanOrEqual(1.01 - 0.001);
      expect(nearest).toBeLessThan(1.25);
      expect(farthest - nearest).toBeGreaterThan(4.2);
      narrow = Math.min(narrow, nearest - Number(path.params?.width) / 2);
    }
    pairs.push(key);
  }
  expect(narrow).toBeGreaterThan(0.15);
  expect(finishes).toEqual(new Set(["wood","metal"]));
  expect(pairs.length).toBeGreaterThan(5);
  expect(pairs.length).toBeLessThan(paths.length);
  console.log("FittedFences", JSON.stringify({ seed, lod, gap: narrow, paths: paths.length, pairs: pairs.length }));
  return pairs.sort();
}

it("keeps matched timber and sheet runs on either side of private gate openings", async () => {
  const fitted = await fit(138, 1);
  expect(await fit(138, 0)).toEqual(fitted);
  expect(await fit(138, 2)).toEqual(fitted);
  expect(await fit(909, 1)).not.toEqual(fitted);
}, 35000);

it("retains a panel touched only by its outer post, not every neighbouring lane", async () => {
  const run = openVectorGeneration(district(138));
  const page = { x: 0, z: 0 }, lod = 1;
  const source = await run.page({ page, lod });
  expect(source.issues).toEqual([]);
  const runEnds = source.instances.filter(i => i.id.endsWith(":gate-east"));
  const row = runEnds[0];
  if (!row) throw Error("Expected a fence in the native owner");
  expect(runEnds.length).toBeGreaterThan(1);
  const c = Math.cos(row.yaw), s = Math.sin(row.yaw);
  let tip: {x:number; z:number} | undefined;
  let extreme = 0;
  for (const mesh of row.meshes) {
    for (const i of mesh.indices) {
      const dx = Number(mesh.positions[i * 3]), dz = Number(mesh.positions[i * 3 + 2]);
      if (dx <= extreme) continue;
      extreme = dx;
      tip = { x: row.at.x + c * dx + s * dz, z: row.at.z - s * dx + c * dz };
    }
  }
  if (!tip) throw Error("No outside corner");
  const crop = { min: { x: tip.x - 0.01, z: tip.z - 0.01 }, max: { x: tip.x + 0.01, z: tip.z + 0.01 } };
  const clipped = await run.page({ page, lod, crop });
  expect(clipped.issues).toEqual([]);
  const panels = clipped.instances.filter(i => i.id.endsWith(":gate-east"));
  expect(panels.map(i => i.id)).toEqual([row.id]);
  expect(panels[0]?.meshes[0]?.positions).toEqual(row.meshes[0]?.positions);
}, 10000);
