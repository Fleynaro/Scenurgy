import { expect, it } from "vitest";
import { decodeShape } from "../../packages/contracts/spatial/shape";
import { GeometryBudget } from "../../packages/contracts/spatial/polygon";

it("accepts concave simple regions, preserves winding and validates exact small and large coordinates", () => {
  const vertices = [[0,0],[3,0],[3,3],[1,1],[0,3]];
  for (const v of [vertices,[...vertices].reverse(),vertices.map(([x,z])=>[(x ?? 0)*1e-200,(z ?? 0)*1e-200]),vertices.map(([x,z])=>[(x ?? 0)*1e150,(z ?? 0)*1e150])]) {
    expect(decodeShape({kind:"region",vertices:v},"/region")).toEqual({kind:"region",vertices:v});
  }
});

it("rejects crossing, touching, overlapping adjacent edges and repeated vertices", () => {
  for (const vertices of [
    [[0,0],[4,3],[0,4],[3,0]], // Nonzero area bow tie.
    [[0,0],[4,0],[4,4],[2,0],[0,4]],
    [[0,0],[4,0],[2,0],[4,4],[0,4]],
    [[0,0],[4,0],[4,4],[0,4],[0,0]],
    [[0,0],[1,0],[2,0]],
  ]) expect(() => decodeShape({kind:"region",vertices},"/region")).toThrow();
});

it("charges pair work across multiple shapes before exact checks", () => {
  const budget = new GeometryBudget(6);
  const square = {kind:"region",vertices:[[0,0],[1,0],[1,1],[0,1]]};
  expect(decodeShape(square,"/a",budget)).toEqual(square);
  expect(() => decodeShape(square,"/b",budget)).toThrow("Polygon edge-pair budget exceeded");
  expect(() => new GeometryBudget(-1)).toThrow(RangeError);
});
