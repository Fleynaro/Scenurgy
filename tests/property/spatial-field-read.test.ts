import { scanSparseField } from "@scenurgy/contracts";
import type { SparseField, SparseFieldGeometry } from "@scenurgy/contracts";
import fc from "fast-check";
import { describe, expect, it } from "vitest";

const field: SparseField = {
  kind: "field",
  channel: "test:scalar",
  unit: "1",
  interpolation: "cellConstant",
  origin: [0.1, -0.1],
  cellSize: 0.1,
  bounds: [-2, -2, 4, 4],
  samples: [
    [-2, -2, -9],
    [-1, -1, 0],
    [0, -1, 8],
    [1, 1, -2],
    [2, 1, 7],
    [2, 2, 9],
  ],
};

describe("exact cell-constant reads of canonical sparse fields", () => {
  it("distinguishes a point on a decimal face from an extent ending at that very face", () => {
    // (0.3 - 0.1) / 0.1 is 1.9999999999999998 in binary64. The *canonical decimal*
    // point is at the start of column 2. A rectangle ending here never enters column 2.
    expect(scanSparseField(field, { kind: "point", position: [0.3, 0] })).toEqual({
      kind: "Complete",
      min: 7,
      max: 7,
      cells: 1,
    });
    expect(scanSparseField(field, { kind: "rectangle", min: [0.2, 0], max: [0.3, 0.1] })).toEqual({
      kind: "Complete",
      min: -2,
      max: -2,
      cells: 1,
    });
    expect(
      scanSparseField(field, { kind: "rectangle", min: [0.2, 0], max: [0.30000000000000004, 0.1] }),
    ).toEqual({ kind: "Complete", min: -2, max: 7, cells: 2 });
    // Negative signed quotient must be floored, not truncated toward index zero.
    expect(scanSparseField(field, { kind: "point", position: [-0.05, -0.25] })).toEqual({
      kind: "Complete",
      min: -9,
      max: -9,
      cells: 1,
    });
    expect(scanSparseField(field, { kind: "point", position: [0, -0.2] })).toEqual({
      kind: "Complete",
      min: 0,
      max: 0,
      cells: 1,
    });
  });
  it("never reads a centroid instead of the footprint or treats a missing neighbour as zero", () => {
    expect(scanSparseField(field, { kind: "point", position: [0.35, 0.05] })).toMatchObject({
      kind: "Complete",
      min: 7,
    });
    // Three real values surround a missing corner. Both the centre sample and a min/max
    // of only the *known* rows would turn this partial observation into a false certificate.
    expect(scanSparseField(field, { kind: "rectangle", min: [0.2, 0], max: [0.4, 0.2] })).toEqual({
      kind: "Unknown",
      reason: "MissingSample",
    });
    expect(scanSparseField(field, { kind: "point", position: [0.5, 0] })).toEqual({
      kind: "Unknown",
      reason: "OutsideBounds",
    });
    expect(scanSparseField(field, { kind: "rectangle", min: [0.2, 0], max: [0.2, 0.2] })).toEqual({
      kind: "Unknown",
      reason: "InvalidGeometry",
    });
  });
  it("preflights enormous signed extents, including cells too small for safe binary arithmetic", () => {
    // The quota is tested without even reading the sparse list (let alone allocating a raster).
    const huge: SparseField = {
      ...field,
      origin: [0, 0],
      cellSize: 1,
      bounds: [-4e15, -4e15, 4e15, 4e15],
      get samples(): SparseField["samples"] {
        throw Error("unbudgeted read");
      },
    };
    expect(
      scanSparseField(
        huge,
        { kind: "rectangle", min: [-3e15, -3e15], max: [3e15, 3e15] },
        { maxCells: 8 },
      ),
    ).toEqual({ kind: "BudgetExceeded" });
    expect(scanSparseField(huge, { kind: "point", position: [0, 0] }, { maxCells: 0 })).toEqual({
      kind: "BudgetExceeded",
    });
    const tiny: SparseField = { ...field, origin: [-1e300, 0], cellSize: 5e-324 };
    expect(scanSparseField(tiny, { kind: "point", position: [1e300, 0] })).toEqual({
      kind: "Unknown",
      reason: "OutsideBounds",
    });
    const controller = new AbortController();
    controller.abort();
    expect(
      scanSparseField(huge, { kind: "point", position: [0, 0] }, { signal: controller.signal }),
    ).toEqual({ kind: "Cancelled" });
    expect(() =>
      scanSparseField(field, { kind: "point", position: [0, 0] }, { maxCells: -1 }),
    ).toThrow(RangeError);
  });
  it("matches exact brute-force integer-mm intersections under translation and sparse holes", () => {
    // This oracle loops over a SMALL complete logical domain and compares signed integer
    // interval endpoints directly. It shares no floor, ceil, decimal parser or binary search
    // with production. The production function must still match when the origin is negative,
    // the request lies across a cell face, or painted samples exist far from missing ones.
    fc.assert(
      fc.property(
        fc.record({
          originX: fc.integer({ min: -10000, max: 10000 }),
          originZ: fc.integer({ min: -10000, max: 10000 }),
          space: fc.constantFrom(3, 10, 25, 75, 100, 333, 1000),
          ix: fc.integer({ min: -5, max: 5 }),
          iz: fc.integer({ min: -5, max: 5 }),
          shiftX: fc.integer({ min: -2, max: 2 }),
          shiftZ: fc.integer({ min: -2, max: 2 }),
          wide: fc.integer({ min: 1, max: 4 }),
          deep: fc.integer({ min: 1, max: 4 }),
          point: fc.boolean(),
          holes: fc.uniqueArray(fc.integer({ min: 0, max: 80 }), { maxLength: 25 }),
        }),
        ({ originX, originZ, space, ix, iz, shiftX, shiftZ, wide, deep, point, holes }) => {
          const x = originX + ix * space + shiftX,
            z = originZ + iz * space + shiftZ;
          const hiX = x + space * wide,
            hiZ = z + space * deep;
          const samples: [number, number, number][] = [],
            expected: number[] = [];
          let missing = false;
          for (let a = -4; a < 5; a++)
            for (let b = -4; b < 5; b++) {
              const left = originX + a * space,
                top = originZ + b * space;
              const hit = point
                ? left <= x && x < left + space && top <= z && z < top + space
                : Math.max(left, x) < Math.min(left + space, hiX) &&
                  Math.max(top, z) < Math.min(top + space, hiZ);
              const hole = holes.includes((a + 4) * 9 + b + 4),
                value = a * 10 - b;
              if (!hole) samples.push([a, b, value]);
              if (hit) {
                if (hole) missing = true;
                else expected.push(value);
              }
            }
          const source: SparseField = {
            ...field,
            origin: [originX / 1000, originZ / 1000],
            cellSize: space / 1000,
            bounds: [-4, -4, 5, 5],
            samples,
          };
          const geometry: SparseFieldGeometry = point
            ? { kind: "point", position: [x / 1000, z / 1000] }
            : { kind: "rectangle", min: [x / 1000, z / 1000], max: [hiX / 1000, hiZ / 1000] };
          const outside =
            x < originX - 4 * space ||
            z < originZ - 4 * space ||
            (point
              ? x >= originX + 5 * space || z >= originZ + 5 * space
              : hiX > originX + 5 * space || hiZ > originZ + 5 * space);
          const answer = outside
            ? { kind: "Unknown", reason: "OutsideBounds" }
            : missing
              ? { kind: "Unknown", reason: "MissingSample" }
              : {
                  kind: "Complete",
                  min: Math.min(...expected),
                  max: Math.max(...expected),
                  cells: expected.length,
                };
          expect(scanSparseField(source, geometry)).toEqual(answer);
        },
      ),
      { seed: 41017, numRuns: 600 },
    );
  });
});
