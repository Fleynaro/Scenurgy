import {
  createResolver,
  LIMITS,
  openVectorGeneration,
  owner,
  type Instance,
  type Lod,
  type XZ,
} from "@scenurgy/generation-pack";
import { routeProviders } from "@scenurgy/generation-pack/urban";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { expect, it } from "vitest";

function world(i: Instance, x: number, z: number): XZ {
  const s = Math.sin(i.yaw), c = Math.cos(i.yaw);
  return { x: i.at.x + c * x + s * z, z: i.at.z - s * x + c * z };
}
const rows = (i: Instance) => i.meshes.flatMap((m) =>
  Array.from({ length: m.positions.length / 3 }, (_, j) => ({
    ...world(i, Number(m.positions[3 * j]), Number(m.positions[3 * j + 2])),
    y: i.at.y + Number(m.positions[3 * j + 1]),
  })));

it("joins the actual 138 courtyard with no step and houses a board bench without occupying the door walks", async () => {
  const example = russiaWorldExamples.find((e) => e.map.seed === 138);
  if (!example) throw Error("Missing seeded Russian preset");
  const stream = openVectorGeneration(example.map);
  const page = { x: 0, z: 0 }, lod = 1;
  const result = await stream.page({ page, lod });
  expect(result.issues).toEqual([]);
  const stamp = { page, lod, revision: 1, epoch: 1 } as const;
  expect(packetBytes(readPacket({ result, stamp, elapsedMs: 0 }, stamp))).toBeLessThanOrEqual(LIMITS.pageBytes);
  const walk = result.instances.find((i) =>
    i.id.endsWith(":panel-court:walk") && Math.hypot(i.at.x - 81.3, i.at.z - 114.7) < 5);
  if (!walk) throw Error("Missing reviewed pair footway");
  const stem = walk.id.slice(0, -4);
  const rest = result.instances.find((i) => i.id === stem + "rest");
  if (!rest) throw Error("Missing rounded end on the reviewed lot");
  expect(owner(rest.at)).toEqual(page);
  const seat = result.instances.find((i) => i.id === stem + "rest-seat");
  if (!seat) throw Error("Missing measured bench");
  expect(seat.params?.shell).toBe("wood");
  expect(seat.params?.places).toBe(3);
  const buildings = result.instances.filter((i) => i.classId === "apartment" && i.id.startsWith(stem + "block"));
  expect(buildings).toHaveLength(2);
  const grid = new SurfaceGrid(result.bounds);
  for (const i of [rest, walk]) for (const mesh of i.meshes) Array.from(grid.add(i, mesh));
  const deck = rest.at.y + 0.23;
  const exact = (x: number, z: number) => {
    const p = world(rest, x, z);
    const hit = grid.sample(p.x, p.z);
    expect(hit?.kind).toBe("walk");
    expect(hit?.y).toBeCloseTo(deck, 5);
  };
  for (const x of [-1.27, -0.7, 0, 0.7, 1.27])
    for (const z of [1.36, 1.39, 1.4, 1.41, 1.45]) exact(x, z);
  for (const p of rows(seat)) {
    const hit = grid.sample(p.x, p.z);
    expect(hit?.kind).toBe("walk");
    expect(hit?.y).toBeCloseTo(seat.at.y, 5);
  }
  // Mesh rather than slot bounds: new paving can only flare into land
  // beyond the end of the actual adjacent block, not into its stair wing.
  for (const b of buildings) {
    const c = Math.cos(b.yaw), s = Math.sin(b.yaw);
    const local = (p: XZ) => ({x: c * (p.x - b.at.x) - s * (p.z - b.at.z),
      z: s * (p.x - b.at.x) + c * (p.z - b.at.z)});
    const land = rows(b).filter((p) => p.y < b.at.y + 1.2).map(local);
    const minX = Math.min(...land.map((p) => p.x)), minZ = Math.min(...land.map((p) => p.z)),
      maxX = Math.max(...land.map((p) => p.x)), maxZ = Math.max(...land.map((p) => p.z));
    expect(rows(rest).map(local).every((p) =>
      p.x < minX + 0.025 || p.x > maxX - 0.025 || p.z < minZ + 0.025 || p.z > maxZ - 0.025)).toBe(true);
  }
  for (const shrub of result.instances.filter((i) => i.id.startsWith(stem + "rest-border"))) {
    expect(shrub.classId).toBe("shrub");
    expect(rows(shrub).every((p) => !grid.sample(p.x, p.z))).toBe(true);
  }
}, 14000);

it("makes a clipped tapered arc, leaves the same width in snow and rejects out-of-context shapes", async () => {
  const resolve = createResolver(routeProviders, { domain: "exterior" });
  const stock = { layout: "panel-court-rest", width: 5.7, depth: 2.8, rise: 0.23, side: -1, opening: 0.43 };
  const context = { region: "russia", era: "modern" } as const;
  const make = (lod: Lod) => ({
    id: "apron", classId: "public-paving", providerId: "base.public-paving",
    seed: 4, context, lod, params: stock,
  });
  const r = await resolve(make(1));
  if (r.issue || !r.asset.meshes[0]) throw Error("Rest stock was not available");
  const a = r.asset.meshes[0];
  expect(a.positions[0]).toBeCloseTo(-1.375);
  expect(a.positions[3]).toBeCloseTo(1.375);
  expect(Number(a.positions[72 + 3]) - Number(a.positions[72])).toBeLessThan(1);
  expect(Math.min(...Array.from(a.positions).filter((_, i) => i % 3 === 0))).toBeLessThan(-1.7);
  for (const lod of [0, 1, 2] as const) {
    const w = await resolve({ ...make(lod), context: { ...context, snow: 0.76, winter: 1 } });
    expect(w.issue).toBeUndefined();
    expect(w.asset?.meshes[0]?.positions).toEqual(a.positions);
    expect(Number(w.asset?.meshes[0]?.color[0])).toBeGreaterThan(a.color[0]);
  }
  for (const bad of [{ context: { ...context, region: "american" as const } },
    { context: { ...context, era: "medieval" } }, { params: { ...stock, opening: Infinity } }])
    expect((await resolve({ ...make(1), ...bad })).issue).toBeDefined();
});
