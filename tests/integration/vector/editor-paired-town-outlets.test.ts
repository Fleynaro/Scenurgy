import assert from "node:assert/strict";
import { it } from "vitest";
import { openVectorGeneration, type Area, type Bounds, type Line, type VectorMap, type XZ } from "@scenurgy/generation-pack";
import { owner, validateMap } from "@scenurgy/generation-pack/authoring";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { prepareMap } from "../../../asset-packs/generation/core/prepare";
import { pointInPolygon } from "../../../asset-packs/generation/core/geometry";
import { publicTownPorts } from "../../../asset-packs/generation/core/road-ports";
import { caveReservations, surfaceFor } from "../../../asset-packs/generation/terrain";
import { distance, heading, interpolate, offset } from "../../../asset-packs/generation/urban/metric";

const prefix = "~auto:rural-road:town-pair:";
const id = ({ x, z }: XZ) => x + ":" + z;
const cases = [
  { seed: 149, a: { x: -338, z: -158 }, b: { x: 268, z: 260 },
    west: [227, 227, 0], east: [299, 291, 0], region: "russia" },
  { seed: 120, a: { x: -338, z: -158 }, b: { x: 224, z: 260 },
    west: [227, 227, 0], east: [299, 291, 0], region: "american" },
] as const;

/** @param at - World centre. @param size - Width, depth and yaw (m, m, rad).
 * @returns An ordinary editor polygon snapped to the supported metre grid. */
function plot(at: XZ, size: readonly [number, number, number]) {
  const [width, depth, yaw] = size;
  const mm = (n: number) => Math.round(n * 1000) / 1000 || 0;
  return [[-width / 2, -depth / 2], [width / 2, -depth / 2], [width / 2, depth / 2], [-width / 2, depth / 2]]
    .map(([x, z]) => {
      const p = offset(at, yaw, x!, z!);
      return { x: mm(p.x), z: mm(p.z) };
    });
}

/** @param w - Different scale, orientation and regional town placements.
 * @returns Exactly two signed towns, no user-drawn link to relocate. */
function drawing(w: typeof cases[number]) {
  const west: Area = { kind: "area", role: "settlement", id: "west-village",
    points: plot(w.a, w.west), context: { region: "russia", density: .53 } };
  const east: Area = { kind: "area", role: "city", id: "east-town",
    points: plot(w.b, w.east), context: { region: w.region, density: .66 } };
  const map: VectorMap = { version: 1, mode: "exterior", seed: w.seed,
    context: { region: "russia", era: "modern", density: .55, urbanDetail: .68 }, features: [west, east] };
  return { west, east, map };
}

/** @param map - World Editor input. @returns Its admitted planning revision. */
function prepare(map: VectorMap) {
  const result = prepareMap(map);
  assert.deepEqual(result.issues, []);
  assert(result.prepared);
  return result.prepared;
}

/** @param map - Admitted editor view. @returns Only the additive mutual outlets. */
function pairs(map: VectorMap): Line[] {
  return map.features.filter((f): f is Line => f.kind === "line" && f.id.startsWith(prefix));
}

for (const w of cases) it("joins both built town networks over the editor's rural gap, seed " + w.seed, async () => {
  const { east, west, map } = drawing(w);
  const prepared = prepare(map), routes = pairs(prepared.forPage(owner(w.a)));
  assert.deepEqual(prepared.map.features, validateMap(map).map?.features);
  assert.equal(routes.length, 1);
  const route = routes[0]!, [start, end] = [route.points[0]!, route.points.at(-1)!];
  assert(pointInPolygon(start, east.points) && pointInPolygon(end, west.points));
  assert(route.points.some((p) => ![east, west].some((town) => pointInPolygon(p, town.points))));
  assert(distance(start, end) >= 350 && distance(start, end) <= 600);
  assert.equal(prepared.contextAt(start).region, w.region);
  assert.equal(prepared.contextAt(end).region, "russia");

  // An exact original street port is the target, not a polygon centre or
  // an arbitrary marker reached by a second straight procedural extension.
  const survey = (bounds: Bounds) => {
    const admitted = prepared.featuresFor(bounds);
    const bare = { ...admitted, features: admitted.features.filter((f) => f.id !== route.id) };
    const surface = surfaceFor(bare);
    return { map: bare, bounds, surface, contextAt: prepared.contextAt,
      reservations: caveReservations(bare, surface) };
  };
  const receivers = ([[east,start], [west,end]] as const).map(([town, terminal]) => {
    const port = publicTownPorts(town, survey, undefined, true).find(({ at }) => distance(at, terminal) < .00002);
    assert(port?.approaches.length);
    return { town, terminal, exits: port.approaches.length + 1 };
  });

  const tyres: XZ[] = [];
  const roadPages = new Map<string, XZ>();
  for (const [n, p] of route.points.entries()) {
    const next = route.points[n + 1];
    roadPages.set(id(owner(p)), owner(p));
    if (!next) continue;
    const yaw = heading(p, next), length = distance(p, next), steps = Math.ceil(length / .85);
    for (let i = 0; i <= steps; i++) for (const x of [-1.97, -.53, .53, 1.97]) {
      const station = length * i / steps;
      // At a junction a driver steers into the receiver, not straight
      // across the mathematical centre with a fixed lateral offset.
      if ((n === 0 && station < 10) || (n === route.points.length - 2 && length - station < 10)) continue;
      const sample = offset(p, yaw, x, station), page = owner(sample);
      tyres.push(sample);
      roadPages.set(id(page), page);
    }
  }
  const scope = {
    min: { x: Math.min(...tyres.map((p) => p.x)) - 64, z: Math.min(...tyres.map((p) => p.z)) - 64 },
    max: { x: Math.max(...tyres.map((p) => p.x)) + 64, z: Math.max(...tyres.map((p) => p.z)) + 64 },
  };
  const min = { x: 8 * Math.floor(scope.min.x / 8), z: 8 * Math.floor(scope.min.z / 8) };
  const span = 8 * Math.ceil(Math.max(scope.max.x - min.x, scope.max.z - min.z) / 8);
  const grid = new SurfaceGrid({ min, max: { x: min.x + span, z: min.z + span } });
  const session = openVectorGeneration(map);
  const reversedMap = prepare({ ...map, features: [...map.features].reverse() });
  const seen = new Set<string>(), reached = new Set<string>();
  for (const page of [...roadPages.values()].reverse()) {
    assert.deepEqual(pairs(reversedMap.forPage(page)), [route], "same corridor regardless of source or owner order");
    const lod = 2;
    const packet = await session.page({ page, lod, crop: scope });
    assert.deepEqual(packet.issues, []);
    for (const item of packet.instances) {
      if (item.providerId !== "routes:network") continue;
      assert(!seen.has(item.id), "native route has more than one owner");
      seen.add(item.id);
      if (item.source === route.id)
        assert(!item.id.includes("approach"), "the signed native mouth must meet directly, without an extra road");
      for (const mesh of item.meshes)
        if (mesh.material === "routes:road") Array.from(grid.add(item, mesh));
      for (const { town, terminal, exits } of receivers) {
        if (item.classId === "junction" && distance(item.at, terminal) < .003) {
          assert.equal(item.params?.exits, exits, "An established local street arm must survive the new mouth");
          reached.add(town.id);
        }
      }
    }
  }
  assert(roadPages.size > 4, "both endpoints and actual country road are on different owner pages");
  assert.equal(reached.size, 2, "physical junction is present at each receiver");
  for (const p of tyres) {
    const sample = grid.sample(p.x, p.z);
    assert(sample?.kind === "road" && sample.y >= 5.065 && sample.y <= 5.105,
      "Both tyres in both directions must stay on actual carriageway: " + JSON.stringify(p));
  }
}, 30_000);

it("refuses a pair if a drawn route serves a town or the grade fan would consume a signed lot or lake", () => {
  const w = cases[1], { west, east, map } = drawing(w);
  const mid = interpolate(w.a, w.b, .5), yaw = heading(w.a, w.b) + Math.PI / 2;
  const land = { kind: "area", id: "keep-the-corridor" } as const;
  const noDensity: Area = { ...east, context: { ...east.context, density: 0 } };
  const lake: Area = { ...land, role: "lake", points: plot(mid, [125, 870, yaw]) };
  const lot: Area = { ...land, role: "district", context: { landUse: "industrial" },
    points: plot(mid, [119, 870, yaw]) };
  const drawn: Line = { kind: "line", role: "road", id: "drawn-collector", width: 11.4,
    points: [{ x: w.a.x, z: w.a.z - 174 }, { x: w.a.x - 15, z: w.a.z + 75 }] };
  for (const features of [[west,east,drawn], [west,east,lake], [west,east,lot], [west,noDensity]]) {
    const given = { ...map, features }, p = prepare(given);
    assert.deepEqual(p.map.features.filter((feature) => !feature.id.startsWith("~auto:")),
      validateMap(given).map?.features);
    for (const at of [w.a, mid, w.b]) assert.deepEqual(pairs(p.forPage(owner(at))), []);
  }
});
