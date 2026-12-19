import { openVectorGeneration, owner, pageBounds, LIMITS, type Context, type Instance, type Lod,
  type Page, type VectorMap, type XZ } from "@scenurgy/generation-pack";
import { caveReservations, surfaceFor } from "@scenurgy/generation-pack/terrain";
import { streets, type RoadPiece } from "@scenurgy/generation-pack/urban";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { it, expect } from "vitest";
// eslint-disable-next-line no-restricted-imports -- same indexed context as the owner page.
import { prepareMap } from "../../../asset-packs/generation/core/prepare";

function district(seed: number, role: "settlement" | "city", local: Context = {}): VectorMap {
  return {
    version: 1, mode: "exterior", seed,
    context: { region: "russia", era: "modern", density: role === "city" ? 0.71 : 0.47,
      urbanDetail: 0.91, cost: 0.36, ...local },
    features: [{ id: "Ural", kind: "area", role,
      points: [{ x: -174, z: -166 }, { x: 310, z: -166 }, { x: 310, z: 306 }, { x: -174, z: 306 }] }],
  };
}

function survey(source: VectorMap, page: Page) {
  const { prepared, issues } = prepareMap(source);
  if (!prepared) throw Error(JSON.stringify(issues));
  const bounds = pageBounds(page), map = prepared.forPage(page), field = surfaceFor(map);
  const plan = streets({ bounds, map, contextAt: prepared.contextAt,
    reservations: caveReservations(map, field) }, field);
  expect(plan.issues).toEqual([]);
  return plan.pieces.filter((r) => r.source === "Ural");
}

const world = (at: XZ, yaw: number, x: number, z: number) => ({
  x: at.x + x * Math.cos(yaw) + z * Math.sin(yaw),
  z: at.z - x * Math.sin(yaw) + z * Math.cos(yaw),
});

function course(edge: RoadPiece) {
  const l = edge.route.links[0];
  if (!l?.walks) throw Error("Unsurveyed corridor");
  const [left, right] = l.walks;
  return left ? (right ? (left === right ? "paired" : "unequal") : "left") : right ? "right" : "shared";
}

const localRoads = (pieces: readonly RoadPiece[]) =>
  pieces.filter((p) => p.classId === "road" && p.route.links[0]?.walks);

// A city-centre page can own only the collector and its tram. Select a
// nearby ordinary two-ended residential reach and both physical hub owners.
// The selection is independent of the candidate widths or the actual meshes.
function townCourse(plan: RoadPiece[]): Page[] {
  const roads = plan.filter((item) => item.classId === "road" &&
    item.route.links[0]?.width === 8.8 && !item.route.tram && !item.route.links[0]?.deck);
  const distance = (item: RoadPiece) => Math.hypot(item.at.x - 64, item.at.z - 64);
  for (const street of roads.sort((a, b) => distance(a) - distance(b))) {
    const pages = new Map<string, Page>();
    const put = (item: RoadPiece) => {
      const page = owner(item.at);
      pages.set(JSON.stringify(page), page);
    };
    put(street);
    const hubs = street.route.nodes.map((socket) => {
      const end = world(street.at, street.yaw, socket.x, socket.z);
      return plan.find((piece) => piece.classId === "junction" &&
        piece.route.nodes.some((n) => {
          const tip = world(piece.at, piece.yaw, n.x, n.z);
          return Math.hypot(tip.x - end.x, tip.z - end.z) < 0.0001;
        }));
    });
    if (!hubs[0] || !hubs[1]) continue;
    put(hubs[0]);
    put(hubs[1]);
    console.log("Town reach", JSON.stringify({ id: street.id, at: street.at,
      yaw: street.yaw, pages: [...pages.values()] }));
    return [...pages.values()];
  }
  throw Error("No measured two-ended urban street");
}

it("keeps each walk attached to its physical bank across observer boundaries and explicit zero", () => {
  for (const seed of [30691, 138, 176, 909]) {
    const source = district(seed, "settlement");
    const first = localRoads(survey(source, { x: 0, z: 0 }));
    const second = new Map(localRoads(survey(source, { x: -1, z: 0 })).map((p) => [p.id, p.route]));
    const shared = first.filter((p) => second.has(p.id));
    expect(shared.length).toBeGreaterThan(2);
    for (const p of shared) expect(p.route).toEqual(second.get(p.id));
    console.log("Profiles", seed, Object.fromEntries([...new Set(first.map(course))].map((kind) =>
      [kind, first.filter((e) => course(e) === kind).length])));
  }
  const lane = (c: Context) => localRoads(survey(district(138, "settlement", c), { x: 0, z: 0 }))
    .filter((p) => p.route.links[0]?.width === 4.8);
  const forced = (walkLeftDemand: number, walkRightDemand: number) => {
    const roads = lane({ walkLeftDemand, walkRightDemand });
    expect(roads.length).toBeGreaterThan(2);
    return [...new Set(roads.map(course))];
  };
  expect(forced(0, 0)).toEqual(["shared"]);
  expect(forced(1, 0)).toEqual(["left"]);
  expect(forced(0, 1)).toEqual(["right"]);
  // The same signed decisions are now fed to the shared Routes builder
  // in an explicitly modern American region as well.
  expect(lane({ region: "american", walkLeftDemand: 1, walkRightDemand: 0 })
    .map(course).every((kind) => kind === "left")).toBe(true);
  expect(lane({ region: "american", walkLeftDemand: 1, walkRightDemand: 0 }).length).toBeGreaterThan(2);
  for (const c of [{ urbanDetail: 0 }, { urbanRelief: 1 }])
    expect(lane(c)).toHaveLength(0);
});

async function native(source: VectorMap, lod: Lod, pages: readonly Page[]) {
  const session = openVectorGeneration(source);
  const rows = new Map<string, Instance>();
  for (const page of pages) {
    const result = await session.page({ page, lod });
    expect(result.issues).toEqual([]);
    const stamp = { page, lod, revision: 1, epoch: 1 };
    const bytes = packetBytes(readPacket({ result, stamp, elapsedMs: 0 }, stamp));
    expect(bytes).toBeLessThanOrEqual(LIMITS.pageBytes);
    console.log("Packet", JSON.stringify({ seed: source.seed, page, lod, bytes,
      items: result.instances.length, triangles: result.instances.reduce((total, item) =>
        total + item.meshes.reduce((sum, mesh) => sum + mesh.indices.length / 3, 0), 0) }));
    for (const item of result.instances) {
      if (item.classId !== "road" && item.classId !== "junction") continue;
      expect(rows.has(item.id)).toBe(false);
      expect(owner(item.at)).toEqual(page);
      rows.set(item.id, item);
    }
  }
  return rows;
}

function verify(plan: RoadPiece[], rows: Map<string, Instance>, lod: Lod) {
  const grid = new SurfaceGrid({ min: { x: -224, z: -224 }, max: { x: 288, z: 288 } });
  for (const item of rows.values())
    for (const mesh of item.meshes) Array.from(grid.add(item, mesh));
  const roles = new Set<string>();
  let seams = 0, crossings = 0;
  for (const road of localRoads(plan)) {
    if (!rows.has(road.id)) continue;
    const link = road.route.links[0]!;
    const { width } = link;
    const [left, right] = link.walks!;
    const kind = course(road);
    if (!roles.has(kind)) console.log("Bank", JSON.stringify({ lod, kind, width, left, right, at: road.at, yaw: road.yaw }));
    roles.add(kind);
    const check = (x: number, z: number, walk: boolean) => {
      const q = world(road.at, road.yaw, x, z);
      const hit = grid.sample(q.x, q.z);
      if (hit?.kind !== (walk ? "walk" : "road") || Math.abs(hit.y - (walk ? 5.23 : 5.08)) > 0.001)
        throw Error("Unserved bank: " + JSON.stringify({ lod, kind, x, z, left, right, q, hit, id: road.id }));
    };
    for (const z of [-0.43, 0.43]) {
      const n = Math.ceil(width * 17);
      for (let i = 0; i < n; i++) {
        const t = width * (i + 0.5) / n;
        if (Math.min(Math.abs(t - left), Math.abs(width - t - right)) < 0.001) continue;
        check(t - width / 2, z, t < left || t > width - right);
      }
    }
    for (const socket of road.route.nodes) {
      const end = world(road.at, road.yaw, 0, socket.z);
      const hub = plan.find((p) => p.classId === "junction" && rows.has(p.id) &&
        p.route.nodes.some((m) => {
          const tip = world(p.at, p.yaw, m.x, m.z);
          return Math.hypot(tip.x - end.x, tip.z - end.z) < 0.0001;
        }));
      if (!hub) continue;
      seams++;
      if (owner(hub.at).x !== owner(road.at).x || owner(hub.at).z !== owner(road.at).z) crossings++;
      // Side labels swap on the opposite end. Check actual contact at
      // both sides of the join, including the exterior half of each walk.
      for (const dz of [-0.07, 0.07]) {
        const z = socket.z + dz;
        check(0, z, false);
        check(-width / 2 + 0.18, z, left > 0);
        check(width / 2 - 0.18, z, right > 0);
      }
    }
  }
  console.log("Coverage", { lod, seams, crossings, roles: [...roles] });
  expect(seams).toBeGreaterThan(1);
  return { roles, crossings };
}

it("measures real asphalt and raised strips at both sockets through signed pages and LOD", async () => {
  const pages = [{ x: 0, z: 0 }, { x: -1, z: 0 }];
  const source = district(138, "settlement");
  const plan = survey(source, pages[0]!);
  for (const lod of [1, 2, 0] as const) {
    const rows = await native(source, lod, pages);
    const result = verify(plan, rows, lod);
    expect(result.roles.size).toBeGreaterThan(1);
    expect(result.roles).toEqual(new Set(["left", "right", "shared", "unequal"]));
    expect(result.crossings).toBeGreaterThan(0);
  }
}, 30000);

it("retains both measured banks on a larger residential street", async () => {
  const source = district(176, "city");
  const page = { x: 0, z: 0 };
  const rows = await native(source, 1, townCourse(survey(source, page)));
  const result = verify(survey(source, page), rows, 1);
  expect(result.roles.has("unequal")).toBe(true);
  for (const r of localRoads(survey(source, page)))
    expect(Math.min(...r.route.links[0]!.walks!)).toBeGreaterThanOrEqual(1.4);
}, 20000);
