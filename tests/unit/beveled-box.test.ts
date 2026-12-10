import fc from "fast-check";
import { expect, it } from "vitest";
import { parseLocalId, parseSymbol } from "@scenurgy/contracts";
import { validateBuiltAsset } from "@scenurgy/asset-sdk";
import type { GeometryBatch, PreparedAsset } from "@scenurgy/asset-sdk";
import { beveledBoxVolume, makeBeveledBox, measureBeveledBoxCost } from "@scenurgy/base-pack";
import type { BeveledBoxInput } from "@scenurgy/base-pack";

const input: BeveledBoxInput = {
  id: parseLocalId("batch", ""),
  slot: parseLocalId("surface", ""),
  size: [2, 1, 1.5],
  radius: 0.18,
  steps: 3,
  materialScale: 0.5,
};

it("recovers the cuboid and sphere volume limits without reference tessellation", () => {
  // At radius zero the volume is purely rectangular. At half the side
  // of a cube its core degenerates to a point and all mass is spherical.
  expect(beveledBoxVolume([2, 3, 4], 0)).toBe(24);
  expect(beveledBoxVolume([2, 2, 2], 1)).toBeCloseTo((4 * Math.PI) / 3, 12);
  expect(beveledBoxVolume([2, 2, 2], 0.5)).toBeLessThan(8);
});

/** @param geometry - Actual typed output. @param vertex - Referenced vertex ordinal. @returns Physical seam identity in packed coordinates. */
function vertexKey(geometry: GeometryBatch, vertex: number | undefined): string {
  if (vertex === undefined) throw new Error("Triangle fixture still needs all three indices");
  const first = vertex * 3;
  const { positions } = geometry;
  return (
    String(positions[first]) +
    "," +
    String(positions[first + 1]) +
    "," +
    String(positions[first + 2])
  );
}

/**
 * Weld only exact emitted positions for the oracle. Duplicated index ranges
 * across six faces must still describe one closed physical surface.
 * @param geometry - Mesh to inspect without using its reported bounds.
 * @returns Undirected edge incidence after welding.
 */
function edges(geometry: GeometryBatch): ReadonlyMap<string, number> {
  const counts = new Map<string, number>();
  for (let i = 0; i < geometry.indices.length; i += 3) {
    const a = vertexKey(geometry, geometry.indices[i]),
      b = vertexKey(geometry, geometry.indices[i + 1]),
      c = vertexKey(geometry, geometry.indices[i + 2]);
    for (const [p, q] of [
      [a, b],
      [b, c],
      [c, a],
    ] as const) {
      const key = p < q ? p + "/" + q : q + "/" + p;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }
  return counts;
}

it("emits a closed rounded solid with exact cost and contact extents", () => {
  const geometry = makeBeveledBox(input);
  const cost = measureBeveledBoxCost(input);
  expect(geometry.positions.length / 3).toBe(cost.vertices);
  expect(geometry.indices.length / 3).toBe(cost.triangles);
  expect(
    geometry.positions.byteLength + geometry.normals.byteLength + geometry.indices.byteLength,
  ).toBe(cost.bytes);
  expect([...edges(geometry).values()].every((count) => count === 2)).toBe(true);
  const material = parseSymbol("fixture:wood", "");
  const part = parseLocalId("stock", "");
  const digest = "a".repeat(64);
  const prepared: PreparedAsset = {
    provider: parseSymbol("fixture:stock", ""),
    packageDigest: digest,
    catalog: digest,
    dependencyFingerprint: digest,
    recipeVersion: 1,
    digest,
    construction: {
      schemaVersion: 1,
      bounds: { min: [-1, -0.5, -0.75], max: [1, 0.5, 0.75] },
      accuracy: "exact",
      body: { kind: "static" },
      parts: [{ id: part, type: material, pose: { position: [0, 0, 0], rotation: [0, 0, 0, 1] } }],
      slots: [
        {
          id: input.slot,
          part,
          substance: material,
          appearance: material,
          optical: { kind: "opaque" },
        },
      ],
      attachments: [],
      supports: [],
      colliders: [],
      fracture: { kind: "none", reason: material },
      lods: [
        {
          level: 0,
          deviation: 0,
          maxBytes: cost.bytes,
          maxTriangles: cost.triangles,
          exactParts: [part],
          ports: [],
        },
      ],
    },
  };
  // Verify emitted normals, winding, exact bounds and actual slots through
  // the independent SDK entry point rather than trusting the generator cost.
  expect(
    validateBuiltAsset(prepared, {
      schemaVersion: 1,
      recipe: digest,
      level: 0,
      geometry: [geometry],
    }),
  ).toMatchObject({
    bounds: prepared.construction.bounds,
    triangles: cost.triangles,
    bytes: cost.bytes,
  });
});

it("preserves the part pose and surface identity across sampled and cheap box levels", () => {
  const pose = { position: [10, 5, 20], rotation: [0, Math.SQRT1_2, 0, Math.SQRT1_2] } as const;
  const near = makeBeveledBox({ ...input, pose });
  const far = makeBeveledBox({ ...input, pose, radius: 0, steps: 1 });
  // The right-angle Y rotation swaps X and Z extents while preserving Y.
  // This directly measures the packed results rather than a reported pose.
  for (const mesh of [near, far]) {
    const x = mesh.positions.filter((_, index) => index % 3 === 0);
    const z = mesh.positions.filter((_, index) => index % 3 === 2);
    expect([Math.min(...x), Math.max(...x), Math.min(...z), Math.max(...z)]).toEqual([
      9.25, 10.75, 19, 21,
    ]);
    expect(mesh.surfaces).toEqual([
      { firstIndex: 0, indexCount: mesh.indices.length, slot: input.slot },
    ]);
  }
  expect(far.indices.length / 3).toBe(12);
  expect(far.indices.length).toBeLessThan(near.indices.length);
  expect(() => makeBeveledBox({ ...input, pose: { ...pose, rotation: [0, 0, 0, 2] } })).toThrow(
    "unit orientation",
  );
  expect(() => makeBeveledBox({ ...input, maxTriangles: 1 })).toThrow("resource budget");
  expect(() => measureBeveledBoxCost({ ...input, maxBytes: 1 })).toThrow("resource budget");
  expect(() => measureBeveledBoxCost({ ...input, radius: 0.51 })).toThrow("Invalid bevel radius");
  expect(() => measureBeveledBoxCost({ ...input, radius: 1e-30 })).toThrow("Float32 precision");
});

it("contains no open seam or off-radius vertex across seeded core degeneracies", () => {
  fc.assert(
    fc.property(
      fc.tuple(
        fc.integer({ min: 1, max: 6 }),
        fc.integer({ min: 1, max: 6 }),
        fc.integer({ min: 1, max: 6 }),
      ),
      fc.integer({ min: 1, max: 4 }),
      fc.boolean(),
      (size, steps, toCore) => {
        const radius = Math.min(...size) / (toCore ? 2 : 4);
        const mesh = makeBeveledBox({ ...input, size, radius, steps });
        expect([...edges(mesh).values()].every((count) => count === 2)).toBe(true);
        for (let i = 0; i < mesh.positions.length; i += 3) {
          // Independent signed box-distance projection clamps absolute
          // endpoint deltas to zero and measures the residual radius.
          const dx = Math.max(0, Math.abs(mesh.positions[i] ?? Infinity) - size[0] / 2 + radius);
          const dy = Math.max(
            0,
            Math.abs(mesh.positions[i + 1] ?? Infinity) - size[1] / 2 + radius,
          );
          const dz = Math.max(
            0,
            Math.abs(mesh.positions[i + 2] ?? Infinity) - size[2] / 2 + radius,
          );
          if (Math.abs(Math.hypot(dx, dy, dz) - radius) > 1e-6)
            throw new Error("Rounded vertex outside analytic surface");
        }
      },
    ),
    { seed: 753, numRuns: 80 },
  );
});
