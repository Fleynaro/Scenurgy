import { parseDurableId } from "@scenurgy/contracts";
import { verifyPlanarRoadRamp } from "@scenurgy/generation/routes/ramp";
import type { RampDemand } from "@scenurgy/generation/routes/ramp";
import type { Point, RouteMesh } from "@scenurgy/generation/routes/mesh";
import { expect, it } from "vitest";

const frame = parseDurableId("test:roads", "");
const quad = (points: readonly Point[]): RouteMesh => ({
  positions: new Float32Array(points.flat()),
  indices: new Uint16Array([0, 1, 2, 0, 2, 3]),
});
const layer = (mesh: RouteMesh) => ({ frame, geometry: mesh, collision: mesh });
const horizontalRamp = layer(
  quad([
    [0, 0, -2.5],
    [0, 0, 2.5],
    [100, 6, 2.5],
    [100, 6, -2.5],
  ]),
);
const demand: RampDemand = {
  frame,
  fromMm: [0, 0, 0],
  toMm: [100000, 6000, 0],
  widthMm: 4000,
  headroomMm: 4000,
  gradePermille: 60,
};

it("proves an exact hundred metre ramp in either requested direction at the inclusive grade limit", () => {
  expect(verifyPlanarRoadRamp(horizontalRamp, [], demand)).toEqual({
    kind: "Verified",
    direction: "from-to",
    runMm: 100000,
    riseMm: 6000,
  });
  expect(
    verifyPlanarRoadRamp(horizontalRamp, [], {
      ...demand,
      fromMm: demand.toMm,
      toMm: demand.fromMm,
    }),
  ).toEqual({ kind: "Verified", direction: "from-to", runMm: 100000, riseMm: -6000 });
  expect(verifyPlanarRoadRamp(horizontalRamp, [], { ...demand, gradePermille: 59 })).toEqual({
    kind: "Rejected",
    reason: "Grade",
  });
});

it("rejects an actual shadowing soffit on only the collider stream without borrowing height from travel downhill", () => {
  const flatFoot = quad([
    [49, 30, -1],
    [49, 30, 1],
    [51, 30, 1],
    [51, 30, -1],
  ]);
  const physicalSoffit = quad([
    [49, 6, -1],
    [49, 6, 1],
    [51, 6, 1],
    [51, 6, -1],
  ]);
  expect(
    verifyPlanarRoadRamp(
      horizontalRamp,
      [{ frame, geometry: flatFoot, collision: physicalSoffit }],
      demand,
    ),
  ).toEqual({ kind: "Rejected", reason: "Obstruction", stream: "collision" });
});

it("closes the longitudinal endpoint after swapping axes, and requires the ramp owner's full floor", () => {
  const zRoad = layer(
    quad([
      [-2.5, 0, 0],
      [-2.5, 6, 100],
      [2.5, 6, 100],
      [2.5, 0, 0],
    ]),
  );
  const zAxis = { ...demand, toMm: [0, 6000, 100000] as Point };
  expect(verifyPlanarRoadRamp(zRoad, [], zAxis).kind).toBe("Verified");
  const endWall = layer(
    quad([
      [-1, 6, 100],
      [-1, 9, 100],
      [1, 9, 100],
      [1, 6, 100],
    ]),
  );
  expect(verifyPlanarRoadRamp(zRoad, [endWall], zAxis)).toMatchObject({
    kind: "Rejected",
    reason: "Obstruction",
    stream: "geometry",
  });
  const intact = zRoad.geometry;
  const torn = quad([
    [-2.5, 0, 0],
    [-2.5, 3, 50],
    [2.5, 3, 50],
    [2.5, 0, 0],
  ]);
  expect(verifyPlanarRoadRamp({ ...zRoad, collision: torn }, [layer(intact)], zAxis)).toEqual({
    kind: "Rejected",
    reason: "MissingSupport",
    stream: "collision",
  });
});

it("measures a long neighboring face without losing its obstruction or rounding far vertices", () => {
  const longFace = (farX: number, y: number) =>
    quad([
      [farX, y, -1],
      [farX, y, 1],
      [51, y, 1],
      [51, y, -1],
    ]);
  const clear = longFace(-26, 12);
  const blocked = longFace(-26, 6);
  expect(verifyPlanarRoadRamp(horizontalRamp, [layer(clear)], demand).kind).toBe("Verified");
  expect(
    verifyPlanarRoadRamp(horizontalRamp, [{ ...layer(clear), collision: blocked }], demand),
  ).toEqual({ kind: "Rejected", reason: "Obstruction", stream: "collision" });
  for (const invalid of [-26.00017, -79]) {
    expect(verifyPlanarRoadRamp(horizontalRamp, [layer(longFace(invalid, 12))], demand)).toEqual({
      kind: "Rejected",
      reason: "InvalidMesh",
      stream: "geometry",
    });
  }
});
