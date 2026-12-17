import { expect, it } from "vitest";
import { openVectorGeneration, owner, pageBounds, type Instance, type Page, type VectorMap, type XZ } from "@scenurgy/generation-pack";
import { streets, type RoadPiece } from "@scenurgy/generation-pack/urban";
import { caveReservations, surfaceFor } from "@scenurgy/generation-pack/terrain";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
// eslint-disable-next-line no-restricted-imports -- Use the same signed source window and lane details as the worker.
import { prepareMap } from "../../../asset-packs/generation/core/prepare";
// eslint-disable-next-line no-restricted-imports -- Verify the lane's physical section instead of visually comparing widths.
import { allocate } from "../../../asset-packs/generation/urban/projection";
// eslint-disable-next-line no-restricted-imports -- The signed native road bed is the reference for sampled contacts.
import { streetGrade } from "../../../asset-packs/generation/urban/street-lift";

const address: Page = { x: 2, z: -2 };
const other: Page = { x: 2, z: -1 };
const site = '["streets","[\\"streets\\",\\"Kama\\",\\"passage\\",\\"terrace\\",1,-5,1,1]","289156500:-255148878","276348270:-200506838"]';
/** @param suffix - Name of a real editable stock scenario. @returns Its unmodified authored map. */
function example(suffix: string) {
  const e = russiaWorldExamples.find((v) => v.name.endsWith(suffix));
  if (!e) throw new Error("Missing editable street witness: " + suffix);
  return e.map;
}
/** @param source - The admitted Director map. @param page - Signed physical owner/observer window.
 * @returns Its absolute road plan and actual terrace height evaluator. */
function plan(source: VectorMap, page: Page) {
  const { prepared, issues } = prepareMap(source);
  expect(issues).toEqual([]);
  if (!prepared) throw new Error("Street witness does not validate.");
  const crop = prepared.forPage(page), surface = surfaceFor(crop), bounds = pageBounds(page);
  return {
    rows: streets({ bounds, map: crop, contextAt: prepared.contextAt, reservations: caveReservations(crop, surface) }, surface).pieces,
    grade: streetGrade(crop, surface),
  };
}
/** @param rows - Native signed route descriptions. @returns The positive terrace run or a hard fixture error. */
function required(rows: readonly RoadPiece[]) {
  const match = rows.find(p => p.id === site);
  if (!match) throw Error("Verified signed terrace passage disappeared.");
  return match;
}
/** @param row - The actual emitted route. @param x - Signed lateral metres.
 * @param z - Signed travel metres. @returns Real absolute sample position. */
function world(row: RoadPiece, x: number, z: number): XZ {
  const c = Math.cos(row.yaw), s = Math.sin(row.yaw);
  return { x: row.at.x + c * x + s * z, z: row.at.z - s * x + c * z };
}

it("widens the higher-demand Kama bank but preserves the original transit and terrace reservations", () => {
  const map = example("Kama hillside gardens");
  const { rows } = plan(map, address);
  const road = required(rows), link = road.route.links[0];
  expect(road.classId).toBe("road");
  expect(owner(road.at)).toEqual(address);
  expect(link?.width).toBe(8.8);
  expect(link?.walks).toEqual([1.8, 1.4]);
  if (!link) throw Error("Mapped section is missing.");
  const { laneWidth, lanes, walkLeft, walkRight, shoulder } = allocate(link, map.context);
  expect(lanes).toBe(2);
  expect(laneWidth).toBeCloseTo(2.55, 12);
  expect(laneWidth * lanes + (walkLeft ?? 0) + (walkRight ?? 0) + 2 * (shoulder ?? 0)).toBeCloseTo(8.8, 12);
  expect(required(plan(map, other).rows).route).toEqual(road.route);
  const main = plan(map, other).rows.filter(p => p.source === "North-road" && p.classId === "road");
  expect(main.length).toBeGreaterThan(0);
  for (const p of main) expect(p.route.links.every(l => l.width === 18 && l.walks === undefined)).toBe(true);
});

it("keeps actual wheel support and both walking banks across the native hillside geometry", async () => {
  const map = example("Kama hillside gardens"), { rows, grade } = plan(map, address);
  if (!grade) throw Error("The automated test lost its actual hillside.");
  const road = required(rows), [a, b] = road.route.nodes;
  if (!a || !b) throw Error("Native road lost its signed ends.");
  const publicWorld = openVectorGeneration(map);
  const lo = { x: Math.floor((road.at.x - 75) / 8) * 8, z: Math.floor((road.at.z - 75) / 8) * 8 };
  const hi = { x: lo.x + 160, z: lo.z + 160 };
  const samples = [0, 0.05, 0.23, 0.5, 0.77, 0.95, 1] as const;
  for (const lod of [0, 1, 2] as const) {
    const page = await publicWorld.page({ page: address, lod });
    expect(page.issues).toEqual([]);
    const instance = page.instances.find(i => i.id === road.id);
    if (!instance) throw Error("Street plan is not native output.");
    const effective = new SurfaceGrid({ min: lo, max: hi });
    for (const m of instance.meshes) Array.from(effective.add(instance, m));
    // -2.83 m lies in the additional occupied-side paving, not the old curb.
    for (const f of samples) for (const [x, mode] of [[-3.65, "walk"], [-2.83, "walk"], [-1.42, "road"],
      [1.42, "road"], [3.65, "walk"]] as const) {
      const p = world(road, x, a.z + f * (b.z - a.z));
      const hit = effective.sample(p.x, p.z);
      expect(hit?.kind, JSON.stringify({ f, x, lod, p, hit })).toBe(mode);
      expect(Math.abs((hit?.y ?? Infinity) - (grade.at(p) + (mode === "walk" ? 5.23 : 5.08)))).toBeLessThan(0.026);
    }
  }
});

interface JunctionMouth {
  readonly hub: RoadPiece;
  readonly station: number;
  readonly intoRoad: -1 | 1;
}

/** @param rows - Signed geometry survey from the same measured owner and neighbor.
 * @param road - The exact inferred terrace run, not an invented test centreline.
 * @returns Both real trimmed junction mouths and the longitudinal direction back into the road. */
function adjoiningSockets(rows: readonly RoadPiece[], road: RoadPiece): JunctionMouth[] {
  const [a, b] = road.route.nodes;
  if (!a || !b || a.z >= b.z) throw Error("The terrace does not have two signed road ports.");
  const endpoints = [[a, 1], [b, -1]] as const;
  return endpoints.map(([node, intoRoad]) => {
    const tip = world(road, node.x, node.z);
    const mouths = rows.flatMap(hub => {
      if (hub.classId !== "junction") return [];
      return hub.route.links.flatMap(link => {
        const socket = hub.route.nodes[link.to];
        if (!socket || link.from !== 0 || link.deck || link.transitOnly) return [];
        const end = world(hub, socket.x, socket.z);
        return Math.hypot(end.x - tip.x, end.z - tip.z) < 0.0002 ? [hub] : [];
      });
    });
    expect(mouths.length, JSON.stringify({ road: road.id, tip, intoRoad })).toBe(1);
    const hub = mouths[0];
    if (!hub) throw Error("Expected one surveyed real receiving junction.");
    return { hub, station: node.z, intoRoad };
  });
}

it("preserves both native junction seams and walking/tyre support either side of each terrace socket", async () => {
  const map = example("Kama hillside gardens"), primary = plan(map, address);
  const { grade } = primary;
  if (!grade) throw Error("The automated test lost its real hillside.");
  const road = required(primary.rows), sites = new Map(primary.rows.map(r => [r.id, r]));
  for (const r of plan(map, other).rows) if (!sites.has(r.id)) sites.set(r.id, r);
  const mouths = adjoiningSockets([...sites.values()], road);
  const needed = new Map<string, Page>();
  for (const piece of [road, ...mouths.map(x => x.hub)]) {
    const at = owner(piece.at);
    needed.set(at.x + ":" + at.z, at);
  }
  const publicWorld = openVectorGeneration(map);
  const lo = { x: Math.floor((road.at.x - 75) / 8) * 8, z: Math.floor((road.at.z - 75) / 8) * 8 };
  const hi = { x: lo.x + 160, z: lo.z + 160 };
  const probes = [[-3.65, "walk"], [-2.83, "walk"], [-1.42, "road"],
    [1.42, "road"], [3.65, "walk"]] as const;
  for (const lod of [0, 1, 2] as const) {
    const emitted = new Map<string, Instance>();
    for (const at of needed.values()) {
      const page = await publicWorld.page({ page: at, lod });
      for (const piece of [road, ...mouths.map(x => x.hub)]) {
        const physicalOwner = owner(piece.at);
        if (physicalOwner.x !== at.x || physicalOwner.z !== at.z) continue;
        const meshOwner = page.instances.find(i => i.id === piece.id);
        if (!meshOwner) throw Error("Missing installed " + piece.classId + " at " + piece.id);
        expect(meshOwner.classId).toBe(piece.classId);
        expect(owner(meshOwner.at)).toEqual(at);
        emitted.set(piece.id, meshOwner);
      }
    }
    /** @param item - Ordinary provider output for one owner.
     * @returns A sampler containing only that owner, so the other side cannot mask a missing seam. */
    const separate = (item: Instance) => {
      const grid = new SurfaceGrid({ min: lo, max: hi });
      for (const part of item.meshes) Array.from(grid.add(item, part));
      return grid;
    };
    const built = emitted.get(road.id);
    if (!built) throw Error("Required terrace piece is not in the actual owner packet.");
    const roadOnly = separate(built);
    for (const { hub, station, intoRoad } of mouths) {
      const builtHub = emitted.get(hub.id);
      if (!builtHub) throw Error("Required adjoining hub is not in the actual owner packet.");
      const hubOnly = separate(builtHub);
      for (const [x, kind] of probes) {
        for (const along of [0.12, 0.28, 0.42]) {
          const roadPosition = world(road, x, station + intoRoad * along);
          const hubPosition = world(road, x, station - intoRoad * along);
          const roadContact = roadOnly.sample(roadPosition.x, roadPosition.z);
          const hubContact = hubOnly.sample(hubPosition.x, hubPosition.z);
          const seamLabel = JSON.stringify({ hub: hub.id, station, x, along, lod, roadContact, hubContact });
          expect(roadContact?.kind, seamLabel).toBe(kind);
          expect(hubContact?.kind, seamLabel).toBe(kind);
          const step = (roadContact?.y ?? Infinity) - (hubContact?.y ?? -Infinity);
          const terrainStep = grade.at(roadPosition) - grade.at(hubPosition);
          expect(Math.abs(step - terrainStep), seamLabel).toBeLessThan(0.026);
        }
      }
    }
  }
});

it("does not infer this profile for a flat service approach, American hillside or explicit demand", () => {
  const service = example("Tram service yard");
  const serviceRoads = [{ x: 7, z: -2 }, { x: 7, z: -1 }].flatMap(page => plan(service, page).rows)
    .filter(r => r.source === "Workshop-access" && r.classId === "road");
  expect(serviceRoads.length).toBeGreaterThan(0);
  for (const r of serviceRoads) expect(r.route.links.every(l => l.width === 9 && l.walks === undefined)).toBe(true);
  const american = plan(example("Western hillside quarter"), { x: -3, z: 1 }).rows
    .filter(r => r.source === "Western-courts" && r.classId === "road");
  expect(american.length).toBeGreaterThan(0);
  expect(american.every(r => r.route.links.every(l => l.walks === undefined))).toBe(true);
  const kama = example("Kama hillside gardens");
  const veto: VectorMap = { ...kama, context: { ...kama.context, walkLeftDemand: 0 } };
  expect(required(plan(veto, address).rows).route.links[0]?.walks).toBeUndefined();
});
