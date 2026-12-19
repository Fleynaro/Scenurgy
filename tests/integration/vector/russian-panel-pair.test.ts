import {
  LIMITS, openVectorGeneration, owner, type Context, type Instance, type Page, type ResolveRequest, type XZ,
} from "@scenurgy/generation-pack";
import { panelDoors } from "@scenurgy/generation-pack/providers";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { expect, it } from "vitest";

/** @returns Native local metric chart, independent of provider materials. */
function at(p: XZ, yaw: number, x: number, z: number): XZ {
  return {
    x: p.x + Math.cos(yaw) * x + Math.sin(yaw) * z,
    z: p.z - Math.sin(yaw) * x + Math.cos(yaw) * z,
  };
}
const local = (i: Instance, p: XZ) => at({ x: 0, z: 0 }, -i.yaw, p.x - i.at.x, p.z - i.at.z);

async function collect(seed: number, pages: readonly Page[], patch?: Context, lod: 0 | 1 | 2 = 1) {
  const example = russiaWorldExamples.find((i) => i.map.seed === seed);
  if (!example) throw Error("Missing authored reference town");
  const map = patch ? { ...example.map, context: { ...example.map.context, ...patch } } : example.map;
  const session = openVectorGeneration(map);
  const result = new Map<string, Instance>();
  for (const page of pages) {
    const data = await session.page({page, lod});
    expect(data.issues).toEqual([]);
    const stamp = { page, lod, revision: 1, epoch: 1 } as const;
    expect(packetBytes(readPacket({result: data, stamp, elapsedMs: 0}, stamp))).toBeLessThanOrEqual(LIMITS.pageBytes);
    for (const i of data.instances) {
      expect(result.has(i.id)).toBe(false);
      if (i.id.includes(":panel-court:")) expect(owner(i.at)).toEqual(page);
      result.set(i.id, i);
    }
  }
  return [...result.values()];
}

/** @param rows - Native frontage, both apartments and the actual road owner.
 * @param position - A search key only: the verified route is read from meshes. */
function inspect(rows: readonly Instance[], position: XZ) {
  const walk = rows.find((i) => i.id.endsWith(":panel-court:walk") &&
    Math.hypot(i.at.x - position.x, i.at.z - position.z) < 5);
  if (!walk) throw Error("Missing common neighbourhood footway");
  const group = walk.id.slice(0, -4);
  const garden = rows.find((i) => i.id === walk.id + "-beds");
  if (!garden) throw Error("Missing understorey in summer");
  expect(garden.classId).toBe("grass");
  expect(garden.meshes).toHaveLength(1);
  expect(garden.at).toEqual(walk.at);
  expect(garden.yaw).toEqual(walk.yaw);
  expect(Number(garden.params?.shrubs)).toBeGreaterThan(5);
  expect(Number(garden.params?.fans)).toBeGreaterThan(8);
  const support = rows.filter((i) => i.providerId === "base.public-paving" && i.id.startsWith(group));
  expect(support.length).toBeGreaterThanOrEqual(8);
  const radius = Math.hypot(Number(walk.params?.depth), Number(walk.params?.width)) / 2;
  let nearest = Infinity, reach = 0;
  for (const m of garden.meshes) {
    expect(m.indices.length / 3).toBeLessThan(3000);
    for (let j = 0; j < m.positions.length; j += 3) {
      const x = Number(m.positions[j]), z = Number(m.positions[j + 2]);
      const p = at(garden.at, garden.yaw, x, z);
      reach = Math.max(reach, Math.hypot(x, z));
      for (const i of support) {
        const q = local(i, p);
        nearest = Math.min(nearest, Math.max(Math.abs(q.x) - Number(i.params?.width) / 2,
          Math.abs(q.z) - Number(i.params?.depth) / 2));
      }
    }
  }
  expect(nearest).toBeGreaterThan(0.05);
  expect(reach).toBeLessThan(radius);
  const apron = rows.find((i) => i.id === group + "street");
  const blocks = rows.filter((i) => i.classId === "apartment" && i.id.startsWith(group + "block"));
  expect(blocks).toHaveLength(2);
  if (!apron || !blocks[0] || !blocks[1]) throw Error("The full housing and street plan is indivisible.");
  const edge = local(walk, apron.at).z + Number(apron.params?.depth) / 2;
  const start = -Number(walk.params?.depth) / 2 + 0.03;
  const left = Math.floor((walk.at.x - 32) / 8) * 8, south = Math.floor((walk.at.z - 32) / 8) * 8;
  const grid = new SurfaceGrid({ min: { x: left, z: south }, max: { x: left + 64, z: south + 64 } });
  for (const item of rows)
    for (const m of item.meshes) Array.from(grid.add(item, m));
  const y = blocks[0].at.y;
  const dry = (x: number, z: number) => {
    const p = at(walk.at, walk.yaw, x, z), hit = grid.sample(p.x, p.z);
    expect(hit?.kind).toBe("walk");
    expect(hit?.y).toBeCloseTo(y, 2);
  };
  for (let z = start; z <= edge + 0.65; z += 0.08) dry(0, z);
  for (const block of blocks) {
    const wb = local(walk, block.at);
    const request: ResolveRequest = {
      id: block.id, lod: 1, seed: 1, classId: block.classId, providerId: block.providerId,
      ...(block.params && { params: block.params }),
    };
    const doors = panelDoors(request);
    expect(doors).toHaveLength(2);
    const normal = Math.sin(block.yaw - walk.yaw);
    expect(normal).toBeCloseTo(-Math.sign(wb.x));
    for (const door of doors ?? []) {
      const end = local(walk, at(block.at, block.yaw, ...door.approach));
      for (let k = 0; k <= 12; k++) dry(end.x * k / 12, end.z);
    }
  }
  return Math.abs(local(walk, blocks[0].at).z - local(walk, blocks[1].at).z);
}

it("connects the inward-facing doors on signed pages and varies stagger by actual city layout", async () => {
  const a = await collect(138, [{ x: 0, z: 0 }]);
  const b = await collect(176, [{ x: -1, z: 0 }, { x: -2, z: 0 }]);
  const offset = inspect(a, { x: 81.3, z: 114.7 });
  const straight = inspect(b, { x: -111, z: 54.1 });
  expect(offset).toBeGreaterThan(4);
  expect(straight).toBeCloseTo(0, 5);
}, 28_000);

it("does not replace ordinary housing when the authored detail axis is zero", async () => {
  const rows = await collect(176, [{ x: -1, z: 0 }], { urbanDetail: 0 });
  expect(rows.some((i) => i.classId === "apartment")).toBe(true);
  expect(rows.some((i) => i.id.includes(":panel-court:"))).toBe(false);
}, 12_000);

it("omits summer ground foliage at Far or in a covered court, retaining the shared walk", async () => {
  const page = { x: 0, z: 0 };
  const winter = await collect(138, [page], { winter: 1, snow: 0.9 });
  const far = await collect(138, [page], undefined, 2);
  for (const rows of [winter, far]) {
    expect(rows.some((i) => i.id.endsWith(":panel-court:walk"))).toBe(true);
    expect(rows.some((i) => i.providerId === "generation:panel-garden")).toBe(false);
  }
}, 20_000);
