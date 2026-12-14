import { expect, it } from "vitest";
import { GeometryBudget, validatePolygon, type Vec2 } from "@scenurgy/contracts";

it("accepts simple concave boundaries in either winding at small and large scales", () => {
  const vertices: readonly Vec2[] = [
    [0, 0],
    [3, 0],
    [3, 3],
    [1, 1],
    [0, 3],
  ];
  const scaled = (factor: number) => vertices.map(([x, z]): Vec2 => [x * factor, z * factor]);
  for (const v of [vertices, [...vertices].reverse(), scaled(1e-200), scaled(1e150)])
    expect(() => validatePolygon(v, "/region", new GeometryBudget(36))).not.toThrow();
});

it("rejects crossing, touching or repeated edges and collinear triangles", () => {
  for (const vertices of [
    [
      [0, 0],
      [4, 3],
      [0, 4],
      [3, 0],
    ], // Nonzero area bow tie.
    [
      [0, 0],
      [4, 0],
      [4, 4],
      [2, 0],
      [0, 4],
    ],
    [
      [0, 0],
      [4, 0],
      [2, 0],
      [4, 4],
      [0, 4],
    ],
    [
      [0, 0],
      [4, 0],
      [4, 4],
      [0, 4],
      [0, 0],
    ],
    [
      [0, 0],
      [1, 0],
      [2, 0],
    ],
  ] as const)
    expect(() => validatePolygon(vertices, "/region", new GeometryBudget(36))).toThrow();
});

it("charges pair work across multiple shapes before exact checks", () => {
  const budget = new GeometryBudget(6);
  const square = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ] as const;
  expect(() => validatePolygon(square, "/a", budget)).not.toThrow();
  expect(() => validatePolygon(square, "/b", budget)).toThrow("Polygon edge-pair budget exceeded");
  expect(() => new GeometryBudget(-1)).toThrow(RangeError);
});
