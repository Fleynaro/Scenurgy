import {
  LIMITS,
  openVectorGeneration,
  pageBounds,
  type Lod,
  owner,
  type Instance,
  type VectorMap,
} from "@scenurgy/generation-pack";
import { projectStreet, streets, type RoadPiece } from "@scenurgy/generation-pack/urban";
import { expect, it } from "vitest";
import { surfaceFor } from "@scenurgy/generation-pack/terrain";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
// eslint-disable-next-line no-restricted-imports -- probe the actual grade fit with isolated crossfall.
import { streetGrade } from "../../../asset-packs/generation/urban/street-lift";

const mat = (i: Pick<Instance, "meshes">, key: string) =>
  i.meshes.find((m) => m.material === "routes:" + key);
const regionRoadMap: VectorMap = {
  version: 1,
  mode: "exterior",
  seed: 19757,
  context: { density: 0, era: "modern", region: "russia", roadWear: 1, wetness: 1 },
  features: [
    {
      id: "Restored",
      kind: "area",
      role: "context",
      points: [
        { x: -121, z: -92 },
        { x: -5, z: -92 },
        { x: -5, z: -11 },
        { x: -121, z: -11 },
      ],
      context: { roadWear: 0, wetness: 0 },
    },
    {
      id: "Original-style",
      kind: "area",
      role: "context",
      points: [
        { x: 8, z: 8 },
        { x: 127, z: 8 },
        { x: 127, z: 107 },
        { x: 8, z: 107 },
      ],
      context: { region: "american", roadWear: 0, wetness: 0 },
    },
    {
      id: "Dry-survey",
      kind: "line",
      role: "road",
      width: 10,
      points: [
        { x: -118, z: -44 },
        { x: -14, z: -44 },
      ],
    },
    {
      id: "Wet-survey",
      kind: "line",
      role: "road",
      width: 10,
      points: [
        { x: -118, z: 41 },
        { x: -14, z: 41 },
      ],
    },
    {
      id: "Original-survey",
      kind: "line",
      role: "road",
      width: 10,
      points: [
        { x: 17, z: 54 },
        { x: 121, z: 54 },
      ],
    },
  ],
};

function stock(items: readonly Instance[], source: string) {
  const roads = items.filter((m) => m.classId === "road" && m.source === source);
  expect(roads).toHaveLength(1);
  const piece = roads[0];
  if (!piece) throw Error("No owned road for " + source);
  return piece;
}

it("uses admitted nested exposure and country independently on actual signed road owners", async () => {
  const world = openVectorGeneration(regionRoadMap);
  const south = { x: -1, z: -1 },
    north = { x: -1, z: 0 },
    east = { x: 0, z: 0 };
  const observed = [];
  for (const page of [north, east, south]) {
    const result = await world.page({ page, lod: 0 });
    expect(result.issues).toEqual([]);
    observed.push(result);
  }
  const all = observed.flatMap((result) => result.instances);
  const dry = stock(all, "Dry-survey"),
    wet = stock(all, "Wet-survey"),
    original = stock(all, "Original-survey");
  expect([owner(wet.at), owner(original.at), owner(dry.at)]).toEqual([north, east, south]);
  expect(dry.context).toMatchObject({ region: "russia", roadWear: 0, wetness: 0 });
  expect(wet.context).toMatchObject({ region: "russia", roadWear: 1, wetness: 1 });
  expect(original.context).toMatchObject({ region: "american", roadWear: 0, wetness: 0 });
  expect(mat(wet, "divider")?.color).toEqual(mat(wet, "paint")?.color);
  expect(mat(dry, "divider")?.color).toEqual(mat(dry, "paint")?.color);
  expect(mat(original, "divider")?.color).not.toEqual(mat(original, "paint")?.color);
  expect(mat(wet, "road")?.roughness).toBeLessThan(mat(dry, "road")?.roughness ?? 0);
  expect(mat(wet, "fracture")).toBeDefined();
  expect(mat(wet, "puddle")).toBeDefined();
  for (const clean of [dry, original])
    for (const finish of ["fracture", "repair", "puddle"])
      expect(mat(clean, finish)).toBeUndefined();

  // A different observer request order must not reseed, warp or recolour
  // the same occurrence. Preserve actual vertex bytes, not just the count.
  const reverse = openVectorGeneration(regionRoadMap);
  await reverse.page({ page: south, lod: 0 });
  const repeated = stock((await reverse.page({ page: north, lod: 0 })).instances, "Wet-survey");
  expect(repeated).toEqual(wet);
}, 35000);

it("retains the usual untinted tram and omits only standing water after a terrain fit", () => {
  const route: RoadPiece["route"] = {
    nodes: [
      { x: 0, y: 0, z: 0 },
      { x: 0, y: 0, z: 104 },
    ],
    links: [{ from: 0, to: 1, width: 10 }],
  };
  const context = { era: "modern", wetness: 1, roadWear: 1 };
  const at = { x: -193.4, z: -47.125, yaw: 0.397 };
  const wet = projectStreet(route, context, 0, undefined, { seed: 19757, routeTransform: at });
  const lifted = projectStreet(route, context, 0, undefined, {
    seed: 19757,
    routeTransform: { ...at, verticalPostfit: true },
  });
  expect(mat(wet, "puddle")).toBeDefined();
  expect(mat(lifted, "puddle")).toBeUndefined();
  expect(lifted.contact).toEqual(wet.contact);
  expect(lifted.ports).toEqual(wet.ports);
  expect(mat(lifted, "fracture")).toEqual(mat(wet, "fracture"));
  expect(mat(lifted, "road")).toEqual(mat(wet, "road"));
  const tram = {
    ...route,
    tram: [
      {
        id: "rail",
        a: { x: 0, z: 0 },
        b: { x: 0, z: 104 },
        width: 10,
        height: 0,
        length: 104,
        start: 0,
        end: 104,
      },
    ],
  };
  const original = projectStreet(tram, {}, 0);
  expect(projectStreet(tram, context, 0, undefined, { seed: 19757, routeTransform: at })).toEqual(
    original,
  );
});

const west = { x: -1, z: 0 };

/** @param map - Authoring input. @param lod - Requested native tier.
 * @returns The exact owner's validated, budgeted result, not preview metadata. */
async function exposed(map: VectorMap, lod: Lod) {
  const result = await openVectorGeneration(map).page({ page: west, lod });
  expect(result.issues).toEqual([]);
  const stamp = { page: west, lod, revision: 1, epoch: 1 };
  const bytes = packetBytes(readPacket({ result, stamp, elapsedMs: 0 }, stamp));
  expect(bytes).toBeLessThanOrEqual(LIMITS.pageBytes);
  return { bytes, road: stock(result.instances, "Wet-survey") };
}

/** @param road - Native signed road. Verify actual pool fan centres against
 * the tyres' indexed bed. A wet material does not constitute a depression. */
function inspectPools(road: Instance) {
  const pool = mat(road, "puddle");
  if (!pool || !pool.indices.length) throw Error("Missing water on an untouched wet road");
  const grid = new SurfaceGrid(pageBounds(west));
  for (const m of road.meshes) Array.from(grid.add(road, m));
  const c = Math.cos(road.yaw), s = Math.sin(road.yaw);
  for (let i = 0; i < pool.indices.length; i += 3) {
    const j = Number(pool.indices[i]) * 3;
    const x = Number(pool.positions[j]), z = Number(pool.positions[j + 2]);
    const y = Number(pool.positions[j + 1]);
    const bed = grid.sample(road.at.x + c * x + s * z, road.at.z - s * x + c * z);
    if (bed?.kind !== "road") throw Error("Pool has no matching roadway");
    expect(y).toBeLessThan(-0.0049);
    expect(road.at.y + y - bed.y).toBeGreaterThan(0.03);
    for (let k = i; k < i + 3; k++) {
      const vertex = 3 * Number(pool.indices[k]);
      expect(pool.positions[vertex + 1]).toBe(y);
      const a = Number(pool.positions[vertex]), b = Number(pool.positions[vertex + 2]);
      // Compare the installed triangle edges to actual tyre contact, not
      // to an assumed planar rim or to the water draw itself.
      const support = grid.sample(road.at.x + c * a + s * b, road.at.z - s * a + c * b);
      expect(support?.kind).toBe("road");
      expect(road.at.y + y - Number(support?.y)).toBeGreaterThan(0.0005);
    }
  }
  return pool;
}

it("keeps filled ruts over unchanged asphalt when relief is enabled elsewhere", async () => {
  const relief: VectorMap = { ...regionRoadMap, context: { ...regionRoadMap.context, urbanRelief: 1 } };
  const district = { id: "West", kind: "area", role: "context", points: [
    { x: -122, z: 10 }, { x: -6, z: 10 }, { x: -6, z: 105 }, { x: -122, z: 105 },
  ] } as const;
  const localDry: VectorMap = { ...relief, features: [...relief.features,
    { ...district, context: { wetness: 0 } }] };
  const hill: VectorMap = { ...relief, features: [...relief.features, { ...district, role: "city" }] };
  const initial = await exposed(regionRoadMap, 0);
  const pool = inspectPools(initial.road);
  expect(pool.indices.length / 3).toBe(7 * 12);
  for (const lod of [2, 1, 0] as const) {
    const wet = await exposed(relief, lod), dry = await exposed(localDry, lod);
    expect(dry.road.context).toMatchObject({ roadWear: 1, wetness: 0 });
    expect(mat(dry.road, "puddle")).toBeUndefined();
    expect(wet.road.at).toEqual(initial.road.at);
    expect(wet.road.params).toEqual(initial.road.params);
    expect(mat(wet.road, "road")?.positions).toEqual(mat(initial.road, "road")?.positions);
    expect(mat(wet.road, "road")?.indices).toEqual(mat(initial.road, "road")?.indices);
    if (lod === 0) {
      expect(mat(wet.road, "road")).toEqual(mat(initial.road, "road"));
      expect(mat(wet.road, "fracture")).toEqual(mat(initial.road, "fracture"));
    }
    const resident = inspectPools(wet.road);
    expect(resident.positions).toEqual(pool.positions);
    expect(resident.indices).toEqual(pool.indices);
    if (lod === 0) expect(resident).toEqual(pool);
    for (const mesh of dry.road.meshes) {
      const matching = wet.road.meshes.find((m) => m.material === mesh.material);
      expect(matching?.positions).toEqual(mesh.positions);
      expect(matching?.indices).toEqual(mesh.indices);
    }
    expect(wet.bytes - dry.bytes).toBeLessThanOrEqual(10000);
    console.log("Road packet", { lod, wet: wet.bytes, dry: dry.bytes, water: pool.indices.length / 3 });
  }
  const tilted = await exposed(hill, 0);
  expect(Number(tilted.road.params?.grade)).toBeGreaterThan(0.016);
  expect(mat(tilted.road, "fracture")).toBeDefined();
  expect(mat(tilted.road, "puddle")).toBeUndefined();
  // A local 0 for moisture cancels rain, not wear. Compare the same
  // actual sloping triangles, not just the retained owner's width.
  const dryHill = await exposed({ ...hill, context: { ...hill.context, wetness: 0 } }, 0);
  expect(tilted.road.params).toEqual(dryHill.road.params);
  expect(mat(tilted.road, "road")?.positions).toEqual(mat(dryHill.road, "road")?.positions);
}, 30000);

it("rejects shore, major, hub, deck and a tilted bed even with a level centre", () => {
  const map: VectorMap = { ...regionRoadMap, context: { ...regionRoadMap.context, urbanRelief: 1 } };
  const terrain = surfaceFor(map);
  const piece: RoadPiece = {
    classId: "road", at: { x: 0, y: 5.08, z: 0 }, yaw: 0, id: "span", source: "road",
    route: {
      nodes: [{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 104 }],
      links: [{ from: 0, to: 1, width: 10 }],
    },
  };
  const native = projectStreet(piece.route, map.context ?? {}, 0, undefined, {
    seed: map.seed, routeTransform: { x: 0, z: 0, yaw: 0, verticalPostfit: true, verifyLevelBed: true },
  });
  expect(mat(native, "puddle")).toBeDefined();
  // All stations on the centre line and their first derivative are zero.
  // Only a probe that includes the full cross-section can reject this.
  Object.assign(terrain, { urbanLiftAt: ({ x }: { x: number }) => Math.max(0, x - 2) * 0.03 });
  const grade = streetGrade(map, terrain);
  if (!grade) throw Error("Missing active fit");
  expect(grade.localBed(piece)).toBe(true);
  expect(grade.at(piece.at)).toBe(0);
  const fitted = grade.fit(piece, native.meshes);
  expect(fitted.grade).toBeGreaterThan(0);
  expect(mat(fitted, "road")?.positions).not.toEqual(mat(native, "road")?.positions);
  expect(mat(fitted, "puddle")).toBeUndefined();
  for (const classId of ["bridge", "junction", "interchange"] as const)
    expect(grade.localBed({ ...piece, classId })).toBe(false);
  const kama = russiaWorldExamples.find((e) => e.name === "Russian city · Kama hillside gardens")?.map;
  if (!kama) throw Error("Missing hillside example");
  const field = surfaceFor(kama);
  const plan = streets({ map: kama, bounds: pageBounds(west), reservations: [] }, field);
  expect(plan.issues).toEqual([]);
  const major = plan.pieces.find((p) => p.source === "North-road" && p.classId === "road");
  if (!major) throw Error("Missing surveyed major road");
  expect(major.route.links[0]?.width).toBeGreaterThanOrEqual(17);
  expect(streetGrade(kama, field)?.localBed(major)).toBe(false);
  Object.assign(terrain, { wetDistance: () => 33 });
  expect(grade.localBed(piece)).toBe(false);
});
