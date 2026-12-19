import {
  LIMITS, openVectorGeneration, type Context, type Instance, type Page, type ResolveRequest, type VectorMap,
} from "@scenurgy/generation-pack";
import { panelDoors } from "@scenurgy/generation-pack/providers";
import { expect, it } from "vitest";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";

function zone(id: string, context: Context, r: number) {
  return { id, kind: "area" as const, role: "context" as const, context, points: [
    { x: -r, z: -r }, { x: r, z: -r }, { x: r, z: r }, { x: -r, z: r },
  ] };
}

const template = russiaWorldExamples.find(e => e.map.seed === 176)?.map;
const ring = zone("periphery", { centrality: 0 }, 220);
const left = { x: -1, z: 0 };

async function stock(seed: number, page: Page, features: VectorMap["features"], patch?: Context) {
  if (!template) throw Error("Missing seeded estate");
  const session = openVectorGeneration({
    ...template, seed, features, context: { ...template.context, ...patch },
  });
  const result = await session.page({ page, lod: 1 });
  expect(result.issues).toEqual([]);
  const stamp = { page, lod: 1, epoch: 1, revision: 1 } as const;
  const bytes = packetBytes(readPacket({ result, stamp, elapsedMs: 0 }, stamp));
  expect(bytes).toBeLessThanOrEqual(LIMITS.pageBytes);
  const rows = result.instances;
  const buildings = rows.filter(i => ["house", "apartment", "commercial"].includes(i.classId));
  console.log("Ward", JSON.stringify({ seed, page, bytes, rows: buildings.map(i =>
    [i.id.slice(-23), i.providerId, i.params?.floors, i.at.x, i.at.z, i.yaw]) }));
  return {
    rows, buildings, houses: buildings.filter(i => i.classId === "house"),
    streets: rows.filter(i => ["road", "junction", "bridge", "interchange"].includes(i.classId))
      .map(i => [i.id, i.at, i.yaw]),
  };
}

// The narrow first tread is checked against the actual installed floor,
// not a box under the reserved address. No implicit terrain fallback.
function served(rows: readonly Instance[], blocks: readonly Instance[]) {
  const grid = new SurfaceGrid({ min: { x: -256, z: -128 }, max: { x: 128, z: 256 } });
  for (const i of rows) for (const m of i.meshes) Array.from(grid.add(i, m));
  let visits = 0;
  for (const i of blocks) {
    const request: ResolveRequest = {
      id: i.id, lod: 1, seed: 176, classId: i.classId, providerId: i.providerId,
      ...(i.params && { params: i.params }),
    };
    const doors = panelDoors(request);
    if (!doors) continue;
    for (const { approach: [u, v] } of doors) {
      const c = Math.cos(i.yaw), s = Math.sin(i.yaw);
      for (const side of [-0.6, 0, 0.6]) for (const distance of [0.07, 0.41, 0.88]) {
        const p = grid.sample(i.at.x + c * (u + side) + s * (v + distance),
          i.at.z - s * (u + side) + c * (v + distance));
        expect(p?.kind, i.id).toBe("walk");
        expect(p?.y).toBeCloseTo(i.at.y, 2);
        visits++;
      }
    }
  }
  expect(visits).toBeGreaterThanOrEqual(18);
  console.log("DoorHits", visits);
}

it("respects dense outer wards, without changing the streets or filling a sparse district", async () => {
  const before = await stock(176, left, [ring]);
  expect(before.houses).toHaveLength(4);
  expect(before.streets.length).toBeGreaterThan(0);
  for (const features of [
    [ring, zone("housing", { density: 0.85 }, 146)],
    [zone("housing", { density: 0.95, centrality: 0 }, 146)],
  ]) {
    const now = await stock(176, left, features);
    expect(now.streets).toEqual(before.streets);
    const ids = new Set(before.houses.map(i => i.id));
    const replacements = now.buildings.filter(i => ids.has(i.id));
    expect(replacements.length).toBeGreaterThanOrEqual(3);
    expect(replacements.every(i => i.classId === "apartment")).toBe(true);
    served(now.rows, replacements);
  }
  const minor = await stock(176, left, [ring, zone("housing", { density: 0.24 }, 146)]);
  expect(minor.houses).toHaveLength(1);
  const empty = await stock(176, left, [ring, zone("housing", { density: 0 }, 146)]);
  expect(empty.buildings).toHaveLength(0);
}, 24000);

it("keeps the true rural fringe, unedited settlement and mixed-style exclusion", async () => {
  const authored = [ring, zone("housing", { density: 0.85 }, 146)];
  const other = await stock(424, { x: 0, z: 0 }, authored);
  expect(other.houses).toHaveLength(3);
  const rural = await stock(176, { x: -3, z: 0 }, [], { density: 0.95, centrality: 0 });
  expect(rural.houses).toHaveLength(4);
  const original = await stock(176, left, []);
  expect(original.buildings.filter(i => i.classId === "apartment")).toHaveLength(7);
  const us = await stock(176, left, [...authored, zone("mixed", { region: "american" }, 139)]);
  expect(us.buildings.some(i => i.providerId.startsWith("russia."))).toBe(false);
}, 22000);
