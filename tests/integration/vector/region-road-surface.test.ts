import {
  openVectorGeneration,
  owner,
  type Instance,
  type VectorMap,
} from "@scenurgy/generation-pack";
import { projectStreet, type RoadPiece } from "@scenurgy/generation-pack/urban";
import { expect, it } from "vitest";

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
