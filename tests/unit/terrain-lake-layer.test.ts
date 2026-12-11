import { expect, it } from "vitest";
import { decodeLakeLayer } from "../../apps/client/terrain/rendering/terrain-lake-layer";

/** Even correctly-shaped worker arrays can be stale, vertically sloped,
 * degenerate or assigned to an open neighboring basin. None reach the GPU. */
it("admits a closed horizontal patch, rejecting ownership, winding and area mismatches", () => {
  const cell = { x: 1, z: 0 },
    raw = {
      kind: "WaterMesh",
      touchesTileBoundary: false,
      cell,
      areaM2: 0.5,
      positions: new Float32Array([1, 3, 1, 1, 3, 2, 2, 3, 1]),
      normals: new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0]),
      indices: new Uint32Array([0, 1, 2]),
    };
  expect(decodeLakeLayer(raw, cell).kind).toBe("WaterMesh");
  for (const change of [
    { areaM2: 4 },
    { touchesTileBoundary: true },
    { cell: { x: 0, z: 0 } },
    { indices: new Uint32Array([0, 2, 1]) },
    { indices: new Uint32Array([0, 0, 0]) },
  ])
    expect(() => decodeLakeLayer({ ...raw, ...change }, cell)).toThrow();
  // Explicit refusal is neither malformed water nor permission to fill a box.
  expect(decodeLakeLayer({ kind: "Unknown", reason: "OpenBank" }, cell)).toEqual({
    kind: "Unknown",
  });
});
