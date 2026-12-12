import fc from "fast-check";
import { parseDurableId } from "@scenurgy/contracts";
import { verifyLevelRoad } from "@scenurgy/generation/routes/ramp";
import { verifyRoadJunction } from "@scenurgy/generation/routes/road-junction";
import type { JunctionDemand } from "@scenurgy/generation/routes/road-junction";
import type { Point, RouteMesh } from "@scenurgy/generation/routes/mesh";
import { buildPlanarRoadDeck } from "@scenurgy/settlement-pack/transport/planar-deck";
import { expect, it } from "vitest";

const id = (name: string) => parseDurableId("test:" + name, "");
const frame = id("measured-avenues");

function trial(centreMm: Point, sideMm: number, token: string) {
  const [x, y, z] = centreMm;
  const half = sideMm / 2;
  const west = id(token + "-west"),
    east = id(token + "-east"),
    north = id(token + "-north");
  const demand: JunctionDemand = {
    frame,
    centreMm,
    sideMm,
    widthMm: sideMm / 2,
    headroomMm: 2700,
    ports: [
      { id: north, edge: "north", atMm: [x, y, z - half], traffic: "out" },
      { id: west, edge: "west", atMm: [x - half, y, z], traffic: "both" },
      { id: east, edge: "east", atMm: [x + half, y, z], traffic: "in" },
    ],
    required: [
      { from: west, to: north },
      { from: east, to: west },
    ],
  };
  const pad = buildPlanarRoadDeck({
    frame,
    fromMm: [x - half, y, z],
    toMm: [x + half, y, z],
    widthMm: sideMm,
    thicknessMm: 750,
  });
  return { pad, demand, west, east, north };
}

it("proves turns and passing on a bounded pad independently of arbitrary names or port order", () => {
  fc.assert(
    fc.property(
      fc.tuple(
        fc.integer({ min: -60, max: 60 }),
        fc.integer({ min: -8, max: 32 }),
        fc.integer({ min: -60, max: 60 }),
      ),
      fc.integer({ min: 8, max: 30 }),
      fc.integer({ min: 1, max: 5000 }),
      ([x, y, z], width, token) => {
        const { pad, demand } = trial(
          [x * 125, y * 125, z * 125],
          width * 500,
          "trial-" + String(token),
        );
        const result = { kind: "Verified", movements: demand.required };
        expect(verifyRoadJunction(pad, [], demand)).toEqual(result);
        expect(
          verifyRoadJunction(pad, [], { ...demand, ports: [...demand.ports].reverse() }),
        ).toEqual(result);
      },
    ),
    { seed: 1524557, numRuns: 88 },
  );
});

function slab(
  rectangles: readonly (readonly [x0: number, z0: number, x1: number, z1: number])[],
  y: number,
): RouteMesh {
  const vertices: number[] = [],
    triangles: number[] = [];
  for (const [x0, z0, x1, z1] of rectangles) {
    const n = vertices.length / 3;
    vertices.push(x0, y, z0, x0, y, z1, x1, y, z1, x1, y, z0);
    triangles.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  return { positions: new Float32Array(vertices), indices: new Uint16Array(triangles) };
}

it("rejects missing turning room despite the same horizontal extent and two supported through strips", () => {
  const { pad, demand } = trial([0, 0, 0], 6000, "masonry");
  const plus = slab(
    [
      [-3, -1.5, 3, 1.5],
      [-1.5, -3, 1.5, -1.5],
      [-1.5, 1.5, 1.5, 3],
    ],
    0,
  );
  const narrowed = { ...pad, collision: plus };
  const section = { frame, widthMm: 3000, headroomMm: 2700 };
  expect(
    verifyLevelRoad(narrowed, [], {
      ...section,
      fromMm: [-3000, 0, 0],
      toMm: [3000, 0, 0],
    }).kind,
  ).toBe("Verified");
  expect(
    verifyLevelRoad(narrowed, [], {
      ...section,
      fromMm: [0, 0, -3000],
      toMm: [0, 0, 3000],
    }).kind,
  ).toBe("Verified");
  expect(verifyRoadJunction(narrowed, [], demand)).toMatchObject({
    kind: "Rejected",
    reason: "Geometry",
    physical: { reason: "MissingSupport", stream: "collision" },
  });
  const cornerRoof = slab([[2, 2, 2.75, 2.75]], 2);
  expect(
    verifyRoadJunction(pad, [{ frame, geometry: cornerRoof, collision: cornerRoof }], demand),
  ).toMatchObject({
    kind: "Rejected",
    reason: "Geometry",
    physical: { reason: "Obstruction", stream: "geometry" },
  });
});

it("does not enable reversed traffic, duplicated edges or implicit movement between levels", () => {
  const { pad, demand, west, north } = trial([5000, 2500, -4000], 6000, "embankment");
  expect(verifyRoadJunction(pad, [], { ...demand, required: [{ from: north, to: west }] })).toEqual(
    {
      kind: "Rejected",
      reason: "Movement",
    },
  );
  expect(
    verifyRoadJunction(pad, [], {
      ...demand,
      ports: demand.ports.map((p) => (p.id === north ? { ...p, atMm: [5000, 3000, -7000] } : p)),
    }),
  ).toEqual({ kind: "Rejected", reason: "Ports" });
  expect(
    verifyRoadJunction(pad, [], {
      ...demand,
      ports: demand.ports.map((p) => (p.id === north ? { ...p, edge: "east" } : p)),
    }),
  ).toEqual({ kind: "Rejected", reason: "Ports" });
});
