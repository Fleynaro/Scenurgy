import { expect, it } from "vitest";
import { parseDurableId, parseSymbol } from "@scenurgy/contracts";
import { measureStaticSurfaces } from "../../apps/client/rendering/static-surfaces/projection";
import type { StaticSurface } from "../../apps/client/rendering/static-surfaces/projection";

const frame = parseDurableId("fixture:surface-frame", "");

/** @param id - Instance identity rather than a style or scene name. @returns One known triangle
 * and an unreferenced vertex far away, deliberately unsuitable for deriving the camera's bounds. */
function triangle(id: string): StaticSurface {
  return {
    id,
    frame,
    geometry: {
      positions: new Float32Array([0, 0, 0, 0, 0, 1, 1, 0, 0, 1000, 1000, 1000]),
      normals: new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]),
      indices: new Uint16Array([0, 1, 2]),
    },
  };
}

it("combines frame-space and translated local geometry without aliasing the frame or fitting unused vertices", () => {
  const a = triangle("a"),
    b = triangle("b");
  const local: StaticSurface = { ...b, originMetres: [-7, 3, 9] };
  const report = measureStaticSurfaces({ frame, surfaces: [a, local] });
  expect(report).toEqual({
    frame,
    surfaces: 2,
    vertices: 8,
    triangles: 2,
    bounds: { min: [-7, 0, 0], max: [1, 3, 10] },
  });
  expect(measureStaticSurfaces({ frame, surfaces: [local, a] })).toEqual(report);
  // Reordering, reusing a backing store or computing display extents never moves a caller's vertices.
  expect(Array.from(b.geometry.positions.slice(0, 6))).toEqual([0, 0, 0, 0, 0, 1]);
});

it("rejects malformed geometry and mixed frames before native upload rather than rendering a proxy", () => {
  const a = triangle("a"),
    geometry = a.geometry;
  const invalid: StaticSurface[] = [
    { ...a, frame: parseDurableId("other", "") },
    { ...a, originMetres: [100_000, 0, 0] },
    { ...a, tint: [1, NaN, 0] },
    { ...a, geometry: { ...geometry, indices: new Uint32Array([0, 2, 12]) } },
    { ...a, geometry: { ...geometry, indices: new Uint16Array([0, 2]) } },
    { ...a, geometry: { ...geometry, normals: new Float32Array(12) } },
    {
      ...a,
      geometry: {
        ...geometry,
        positions: new Float32Array([0, NaN, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0]),
      },
    },
  ];
  for (const item of invalid)
    expect(() => measureStaticSurfaces({ frame, surfaces: [item] })).toThrow(RangeError);
  expect(() => measureStaticSurfaces({ frame, surfaces: [a, a] })).toThrow("identity");
  expect(() => measureStaticSurfaces({ frame, surfaces: [] })).toThrow("count");
});

it("bounds incoming declarations and retained backing allocations before scanning vertices", () => {
  const a = triangle("a");
  const surface = {
    ...a,
    geometry: {
      ...a.geometry,
      positions: new Float32Array(new ArrayBuffer(8 * 1024 * 1024 + 4), 0, 12),
    },
  };
  // A tiny view can still pin megabytes of source storage. Do not bypass the lease budget
  // because the visible subarray length is small or the actual drawing would only be one face.
  expect(() => measureStaticSurfaces({ frame, surfaces: [surface] })).toThrow("budget");
  expect(() =>
    measureStaticSurfaces({
      frame,
      surfaces: Array.from({ length: 33 }, (_, i) => triangle(String(i))),
    }),
  ).toThrow("count");
});

it("never hides a retained finish behind an inspection tint", () => {
  const geometry = triangle("terrain"),
    appearance = parseSymbol("rock:neutralStone", "");
  const applied = { ...geometry, appearance };
  // Changing the optical finish has no authority to alter a collider, pose or
  // visible triangle. Combining the two display contracts is ambiguous.
  expect(measureStaticSurfaces({ frame, surfaces: [applied] })).toEqual(
    measureStaticSurfaces({ frame, surfaces: [geometry] }),
  );
  expect(() =>
    measureStaticSurfaces({ frame, surfaces: [{ ...applied, tint: [0, 0, 0] }] }),
  ).toThrow("Conflicting surface appearance");
});
