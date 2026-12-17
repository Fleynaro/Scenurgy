import { expect, it } from "vitest";
import {
  LIMITS, openVectorGeneration, owner, pageBounds, type Context, type Instance,
  type Line, type Lod, type Page, type VectorMap, type XZ,
} from "@scenurgy/generation-pack";
import { caveReservations, surfaceFor } from "@scenurgy/generation-pack/terrain";
import { streets, type RoadPiece } from "@scenurgy/generation-pack/urban";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
// eslint-disable-next-line no-restricted-imports -- Use the same signed context as built owner pages.
import { prepareMap } from "../../../asset-packs/generation/core/prepare";
// eslint-disable-next-line no-restricted-imports -- Verify the unchanged physical traffic envelope.
import { allocate } from "../../../asset-packs/generation/urban/projection";

type Survey = ReturnType<typeof streets>;
const origin = { x: 0, z: 0 };
const layouts = [
  { seed: 185, across: false, neighbour: { x: -1, z: 0 } },
  { seed: 126, across: true, neighbour: { x: 1, z: 1 } },
] as const;

/** @param seed - Independent editable city seed. @param across - Alternate avenue bearing.
 * @param context - Optional Director changes. @returns Source and a separately authored avenue. */
function drawing(seed: number, across: boolean, context?: Context) {
  const map: VectorMap = {
    version: 1, mode: "exterior", seed,
    context: { region: "russia", era: "modern", density: 0.58, urbanDetail: 0.8, cost: 0.42, ...context },
    features: [{ id: "Home", kind: "area", role: "city", points: [
      { x: -360, z: -340 }, { x: 340, z: -340 }, { x: 340, z: 320 }, { x: -360, z: 320 },
    ] }],
  };
  const avenue: Line = {
    id: "Director-avenue", kind: "line", role: "road", width: 15,
    points: across ? [{ x: -420, z: 15 }, { x: 460, z: 56 }] : [{ x: 39, z: -430 }, { x: 55, z: 410 }],
  };
  return { map, avenue, withAvenue: { ...map, features: [...map.features, avenue] } };
}

/** @param map - Canonical source. @param page - Observer, which need not own either socket.
 * @returns The real signed network before native projection. */
function survey(map: VectorMap, page = origin) {
  const { prepared, issues } = prepareMap(map);
  if (!prepared) throw Error(JSON.stringify(issues));
  const local = prepared.forPage(page), ground = surfaceFor(local);
  const plan = streets({ map: local, bounds: pageBounds(page), contextAt: prepared.contextAt,
    reservations: caveReservations(local, ground) }, ground);
  expect(plan.issues).toEqual([]);
  return plan;
}

/** @param road - Signed real road. @param x - Lateral offset. @param z - Lengthwise offset.
 * @returns World coordinate, without affecting any mesh data. */
const world = (road: RoadPiece, x: number, z: number) => ({
  x: road.at.x + Math.cos(road.yaw) * x + Math.sin(road.yaw) * z,
  z: road.at.z - Math.sin(road.yaw) * x + Math.cos(road.yaw) * z,
});
const distance = (a: XZ, b: XZ) => Math.hypot(a.x - b.x, a.z - b.z);

/** @param base - Same city without the avenue. @param plan - Native roads after drawing it.
 * @returns Recovered feeders identified by their planner provenance and actual bearing.
 * Do not select by the result's sidewalk width, which would mask a missing one. */
function recovered(base: Survey, plan: Survey) {
  const originals = new Map(base.kept.map(p => [p.id, p]));
  return plan.pieces.flatMap(piece => {
    if (piece.classId !== "road" || piece.route.tram?.length || piece.route.links.length !== 1) return [];
    const link = piece.route.links[0];
    if (!link || link.deck || link.width !== 8.8) return [];
    const [, id] = JSON.parse(piece.id) as string[];
    if (!id?.startsWith("[")) return [];
    const [, original, tag] = JSON.parse(id) as string[];
    const before = original ? originals.get(original) : undefined;
    if (tag !== "feed" || !before?.walks) return [];
    const angle = Math.atan2(before.b.x - before.a.x, before.b.z - before.a.z);
    return [{ piece, before, walks: before.walks, link, direction: Math.cos(angle - piece.yaw) }];
  });
}

/** @param plan - Complete plan for the local owner and its halo. @param road - Recovered piece.
 * @returns Its two actual clipped hub mates, not a fixture intersection arithmetic. */
function mates(plan: Survey, road: RoadPiece): RoadPiece[] {
  return road.route.nodes.map(port => {
    const here = world(road, port.x, port.z);
    const hub = plan.pieces.find(item => item.classId === "junction" && item.route.nodes.some(
      p => distance(here, world(item, p.x, p.z)) < 0.0001));
    if (!hub) throw Error("Missing receiving junction at the end of a restored street");
    return hub;
  });
}

it("retains the originally surveyed bank in either recovered travel direction and every observer", () => {
  let forward = 0;
  // The shorter approach case also exercises a surviving A-side feeder.
  for (const { seed, across, neighbour } of [
    ...layouts, { seed: 138, across: false, neighbour: { x: -1, z: 0 } },
  ]) {
    const { map, withAvenue } = drawing(seed, across);
    const first = survey(map), result = survey(withAvenue), opposite = survey(withAvenue, neighbour);
    const items = recovered(first, result);
    expect(items.some(({ direction, walks, piece }) => direction < -0.999 && !Math.min(...walks) &&
      opposite.pieces.some(p => p.id === piece.id))).toBe(true);
    forward += items.filter(({ direction }) => direction > 0.999).length;
    for (const { direction, walks, piece, link } of items) {
      const same = opposite.pieces.find(p => p.id === piece.id);
      if (same) expect(same.route).toEqual(piece.route);
      expect(link.walks).toEqual(direction < 0 ? [walks[1], walks[0]] : walks);
      const stock = allocate({ from: 0, to: 1, width: link.width, walks });
      const result = allocate(link);
      expect([result.lanes, result.laneWidth, result.shoulder]).toEqual([
        stock.lanes, stock.laneWidth, stock.shoulder,
      ]);
    }
  }
  expect(forward).toBeGreaterThan(0);
});

it("retains explicit bank demand and does not change surveyed American or Director streets", () => {
  for (const region of ["russia", "american"] as const) {
    const { map, withAvenue, avenue } = drawing(138, false, {
      region, walkLeftDemand: region === "russia" ? 0 : 1, walkRightDemand: 0,
    });
    const plan = survey(withAvenue);
    const candidate = recovered(survey(map), plan).filter(({ direction }) => direction < -0.999);
    expect(candidate.length).toBeGreaterThan(0);
    for (const { link, walks } of candidate) {
      expect(link.walks).toEqual(region === "russia" ? [walks[1], walks[0]] : walks);
      if (!Math.min(...walks)) expect(Math.min(...(link.walks ?? []))).toBe(0);
    }
    const authored = plan.pieces.filter(p => p.source === avenue.id && p.classId === "road");
    expect(authored.length).toBeGreaterThan(0);
    for (const piece of authored) {
      const link = piece.route.links[0];
      expect(link?.width).toBe(avenue.width);
      expect(link?.walks).toBeUndefined();
      for (const n of piece.route.nodes) {
        const p = world(piece, n.x, n.z);
        // Both actual mouths stay on the Director's straight line.
        expect(Math.abs(p.x - 39 - (p.z + 430) * 16 / 840)).toBeLessThan(0.00001);
      }
    }
  }
});

/** @param source - Editable map. @param pieces - Exact feeder and both receiving hubs.
 * @param lod - Engine LOD. @returns Actual uniquely owned indexed native actors. */
async function built(source: VectorMap, pieces: readonly RoadPiece[], lod: Lod) {
  const session = openVectorGeneration(source);
  const pages = new Map<string, Page>();
  for (const p of pieces) {
    const page = owner(p.at);
    pages.set(JSON.stringify(page), page);
  }
  const requested = new Set(pieces.map(p => p.id)), seen: Instance[] = [];
  for (const page of pages.values()) {
    const result = await session.page({ page, lod });
    expect(result.issues).toEqual([]);
    const stamp = { page, lod, revision: 1, epoch: 1 };
    expect(packetBytes(readPacket({ result, stamp, elapsedMs: 0 }, stamp))).toBeLessThanOrEqual(LIMITS.pageBytes);
    for (const item of result.instances) {
      if (!requested.has(item.id)) continue;
      expect(owner(item.at)).toEqual(page);
      seen.push(item);
    }
  }
  expect(seen).toHaveLength(pieces.length);
  return seen;
}

it("carries the same real pedestrian bank and tyres over both mouths in all three LODs", async () => {
  for (const { seed, across, neighbour } of layouts) {
    const { map, withAvenue } = drawing(seed, across);
    const plan = survey(withAvenue), other = survey(withAvenue, neighbour);
    const witness = recovered(survey(map), plan).find(({ direction, walks, piece }) =>
      direction < -0.999 && !Math.min(...walks) && other.pieces.some(p => p.id === piece.id) &&
      mates(plan, piece).some(h => JSON.stringify(owner(h.at)) !== JSON.stringify(owner(piece.at))));
    if (!witness) throw Error("Missing a signed reversed single-bank connector");
    const { piece, walks, link } = witness, hubs = mates(plan, piece);
    const bank = walks[0] > 0 ? 1 : -1;
    console.log("Signed feeder", JSON.stringify({ seed, at: piece.at, yaw: piece.yaw, owner: owner(piece.at),
      original: walks, native: link.walks, hubs: hubs.map(p => ({ at: p.at, owner: owner(p.at) })) }));
    for (const lod of [0, 1, 2] as const) {
      const items = await built(withAvenue, [piece, ...hubs], lod);
      const { x, z } = piece.at, lo = { x: x - 68, z: z - 68 };
      const grid = new SurfaceGrid({ min: lo, max: { x: lo.x + 136, z: lo.z + 136 } });
      for (const item of items) for (const mesh of item.meshes) Array.from(grid.add(item, mesh));
      const half = link.width / 2;
      const walk = link.walks;
      if (!walk) throw Error("Missing signed walk allocation");
      const left = -half + walk[0], right = half - walk[1];
      for (const end of piece.route.nodes) for (const d of [-0.12, -0.03, 0.03, 0.12]) {
        // Sample an untouched wheel band, and the original full 1.75 m walk
        // up to both separately built mouths, including across page boundaries.
        for (const u of [0, 0.25, 0.5, 0.75, 1]) {
          const q = world(piece, left + 0.22 + u * (right - left - 0.44), end.z + d);
          const hit = grid.sample(q.x, q.z);
          expect(hit?.kind).toBe("road");
          expect(hit?.y).toBeCloseTo(5.08, 3);
        }
        const q = world(piece, bank * (half - 0.47), end.z + d);
        const hit = grid.sample(q.x, q.z);
        expect(hit?.kind).toBe("walk");
        expect(hit?.y).toBeCloseTo(5.23, 3);
        const gone = world(piece, -bank * (half - 0.47), end.z + d);
        expect(grid.sample(gone.x, gone.z)?.kind).toBe("road");
      }
    }
  }
}, 90_000);
