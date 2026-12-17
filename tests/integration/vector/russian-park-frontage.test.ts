import {
  openVectorGeneration, owner, pageBounds, type Area, type Instance,
  type Page, type VectorMap, type XZ,
} from "@scenurgy/generation-pack";
import { caveReservations, surfaceFor } from "@scenurgy/generation-pack/terrain";
import { streets } from "@scenurgy/generation-pack/urban";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { ResidentGround } from "../../../apps/client/games/drive/ground";
import { prepareMap } from "../../../asset-packs/generation/core/prepare";
import { parkCourses, parkLayout } from "../../../asset-packs/generation/urban/park-walk-paving";
import type { AccessCurve } from "../../../asset-packs/generation/urban/quay-access-paving";
import { expect, it } from "vitest";

const north = { x: 2, z: 1 }, south = { x: 2, z: 0 };
const isPark = (i: Instance) => i.source === "River-park" && i.params?.layout === parkLayout;

function parkTown(seed = 23041): VectorMap {
  const town = russiaWorldExamples.find((item) => item.map.seed === 23041)?.map;
  if (!town) throw Error("Editable River Town plan is missing");
  return { ...town, seed };
}

const square = (x0: number, z0: number, x1: number, z1: number) => [
  { x: x0, z: z0 }, { x: x1, z: z0 }, { x: x1, z: z1 }, { x: x0, z: z1 },
];

function surveyFaces(source: VectorMap, page: Page) {
  const prepared = prepareMap(source).prepared;
  if (!prepared) throw Error("Park drawing failed vector admission");
  const map = prepared.forPage(page), field = surfaceFor(map);
  return streets({
    map, bounds: pageBounds(page), contextAt: prepared.contextAt,
    reservations: caveReservations(map, field),
  }, field).pieces.filter((i) => i.classId === "road");
}

function namedNorthRun(source: VectorMap) {
  // The actual pre-existing authored survey run, not a nearest-looking road.
  const key = JSON.stringify(["streets", "River-town", "edge", 5, 0, "north"]);
  return surveyFaces(source, north).filter((p) => {
    const id: unknown = JSON.parse(p.id);
    return p.source === "River-town" && Array.isArray(id) && id[1] === key;
  });
}

const world = (i: Instance, p: XZ): XZ => ({
  x: i.at.x + p.x * Math.cos(i.yaw) + p.z * Math.sin(i.yaw),
  z: i.at.z - p.x * Math.sin(i.yaw) + p.z * Math.cos(i.yaw),
});

async function native(source: VectorMap, pages: readonly Page[]) {
  const session = openVectorGeneration(source);
  const result = new Map<string, Instance>(), foreground = new Map<string, Instance>();
  for (const page of pages) {
    const packet = await session.page({ page, lod: 1 });
    expect(packet.issues).toEqual([]);
    for (const item of packet.instances) {
      foreground.set(item.id, item);
      if (!isPark(item) && item.classId !== "road") continue;
      expect(result.has(item.id)).toBe(false);
      if (isPark(item)) expect(owner(item.at)).toEqual(page);
      result.set(item.id, item);
    }
  }
  return { rows: result, foreground: [...foreground.values()] };
}

function courses(instance: Instance) {
  const p = instance.params;
  if (!p) throw Error("Native path must carry its dimensions");
  const side = p.side, station = p.parkStation;
  if ((side !== -1 && side !== 0 && side !== 1) || typeof station !== "number") throw Error("Invalid park stock");
  const curve: AccessCurve = [
    { x: Number(p.ax), z: Number(p.az) }, { x: Number(p.bx), z: Number(p.bz) },
    { x: Number(p.cx), z: Number(p.cz) }, { x: Number(p.dx), z: Number(p.dz) },
  ];
  return parkCourses(curve, side, station);
}

function checkPhysicalNorth(path: Instance, scene: ReadonlyMap<string, Instance>, foreground: readonly Instance[]) {
  const id: unknown = JSON.parse(path.id);
  if (!Array.isArray(id) || typeof id[3] !== "string" || typeof id[5] !== "string")
    throw Error("Park stock is missing the signed roads at each end");
  const a = scene.get(id[3]), b = scene.get(id[5]);
  if (!a || !b) throw Error("Both physical approach owners must actually be loaded");
  expect([a.source, b.source].sort()).toEqual(["River-town", "West-quay-road"]);
  // Use the very same whole signed-page contact admission as AutoSim.
  // Import complete owning packets (including the adjacent page when carried),
  // never manufacture a non-native grid or skip meshes to fit its budget.
  const runtime = new ResidentGround({ center: north, radius: 0, instances: [...foreground] });
  expect(runtime.stats.faces).toBeGreaterThan(0);
  // Cross-check provenance separately: the 13 inner courses must belong
  // to the native path itself; the mouths beyond it to the two real roads.
  const deck = new SurfaceGrid(pageBounds(north)), streets = new SurfaceGrid(pageBounds(north));
  for (const m of path.meshes) Array.from(deck.add(path, m));
  for (const i of [a, b]) for (const m of i.meshes) Array.from(streets.add(i, m));
  const rows = courses(path);
  expect(rows).toHaveLength(13);
  function check(stock: SurfaceGrid, p: XZ, y: number) {
    const at = world(path, p);
    for (const sample of [stock.sample(at.x, at.z), runtime.sample(at.x, at.z)]) {
      expect(sample?.kind).toBe("walk");
      expect(sample?.y).toBeCloseTo(y, 3);
    }
  }
  for (const [j, q] of rows.entries()) {
    check(deck, q, path.at.y + q.y);
    check(deck, { x: q.x + .7 * q.side.x, z: q.z + .7 * q.side.z }, path.at.y + q.y);
    const near = j === 0 ? rows[1] : j === rows.length - 1 ? rows.at(-2) : undefined;
    if (!near) continue;
    const run = Math.hypot(q.x - near.x, q.z - near.z);
    for (const d of [.06, .40]) check(streets, {
      x: q.x + d * (q.x - near.x) / run,
      z: q.z + d * (q.z - near.z) / run,
    }, 5.23);
  }
}

it("restores the northern real park shortcut without inventing a host in another seed", async () => {
  const source = parkTown();
  const { rows, foreground } = await native(source, [north, south]);
  const northern = [...rows.values()].filter((i) => isPark(i) && i.at.z > 128);
  expect(northern).toHaveLength(1);
  const path = northern[0];
  if (!path) throw Error("Northern route not emitted");
  const hosts: unknown = JSON.parse(path.id);
  if (!Array.isArray(hosts)) throw Error("Missing signed parkside addresses");
  const host = namedNorthRun(source).find((p) => p.id === hosts[3] || p.id === hosts[5]);
  const link = host?.route.links[0];
  if (!link?.walks) throw Error("Signed regional host never acquired a real parkside walk");
  expect(link.walks[0]).toBeGreaterThanOrEqual(1.08);
  expect(link.walks[1]).toBeGreaterThanOrEqual(1.08);
  expect(link.walks[0] + link.walks[1]).toBeLessThanOrEqual(3.3);
  checkPhysicalNorth(path, rows, foreground);

  const southern = [...rows.values()].filter((i) => isPark(i) && i.at.z < 128);
  expect(southern).toHaveLength(1);
  expect(southern[0]?.at.z).toBeGreaterThan(10);
  expect(southern[0]?.at.z).toBeLessThan(42);

  // The editor's ordinary seed change really removes the northern host.
  // Don't forcibly preserve one sketch's alley or invent a new road.
  const reseeded = parkTown(23043);
  expect(namedNorthRun(reseeded)).toHaveLength(0);
  expect([...(await native(reseeded, [north])).rows.values()].some(isPark)).toBe(false);
}, 22_000);

it("does not paint a forbidden sidewalk, and legacy American roads ignore a Russian park opt-in", async () => {
  const map = parkTown();
  const closed: Area = { kind: "area", role: "context", id: "North-bank-no-walk", priority: 2,
    context: { walkRightDemand: 0 }, points: square(289, 179, 314, 267) };
  const altered: VectorMap = { ...map, features: [...map.features, closed] };
  const blocked = namedNorthRun(altered);
  expect(blocked.length).toBeGreaterThan(0);
  for (const segment of blocked) expect(segment.route.links[0]?.walks?.[1]).toBe(0);
  expect([...(await native(altered, [north])).rows.values()].some(isPark)).toBe(false);
  const a: VectorMap = { ...map, context: { ...map.context, region: "american" } };
  const without = { ...a, features: a.features.map((f) =>
    f.id === "River-park" ? { ...f, context: { ...f.context, parkPaths: 0 } } : f) };
  expect(surveyFaces(a, north)).toEqual(surveyFaces(without, north));
}, 12_000);
