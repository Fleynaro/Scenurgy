import { parseDurableId, parseLocalId } from "@scenurgy/contracts";
import { DrainageField, solveRiverLevels } from "@scenurgy/nature-pack";
import type { RiverProfile } from "@scenurgy/nature-pack";
import fc from "fast-check";
import { describe, expect, it } from "vitest";

const frame = parseDurableId("river:valley", "/frame"),
  sourceDigest = "c".repeat(64);
const standard: RiverProfile = {
  frame,
  sourceDigest,
  complete: true,
  sourceMm: 3,
  outletMm: 1,
  minGradePermille: 0,
  maxGradePermille: 400,
  stations: [
    { xMm: 0, zMm: 0, window: { minMm: 0, maxMm: 4 } },
    { xMm: 3, zMm: 4, window: { minMm: 0, maxMm: 4 } },
    { xMm: 6, zMm: 8, window: { minMm: 0, maxMm: 4 } },
  ],
};

describe("passive river station levels", () => {
  it("agrees with exhaustive assignment rather than a greedy forward guess", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 4 }),
        fc.integer({ min: 0, max: 4 }),
        fc.integer({ min: 0, max: 400 }),
        fc.integer({ min: 0, max: 500 }),
        fc.integer({ min: 0, max: 4 }),
        fc.integer({ min: 0, max: 4 }),
        (up, down, minGrade, extra, low, high) => {
          const p = {
            ...standard,
            sourceMm: up,
            outletMm: down,
            minGradePermille: minGrade,
            maxGradePermille: minGrade + extra,
            stations: standard.stations.map((s, i) =>
              i === 1
                ? { ...s, window: { minMm: Math.min(low, high), maxMm: Math.max(low, high) } }
                : s,
            ),
          };
          const feasible: number[] = [];
          // Both 3-4-5 segments are exactly five millimetres: integer cross-products
          // are an independent oracle with no projection, rounding or square root.
          for (let m = Math.min(low, high); m <= Math.max(low, high); m++)
            if (
              [up - m, m - down].every(
                (drop) => drop * 1000 >= 5 * minGrade && drop * 1000 <= 5 * (minGrade + extra),
              )
            )
              feasible.push(m);
          const result = solveRiverLevels(p);
          expect(result.kind === "Witness").toBe(feasible.length !== 0);
          if (result.kind === "Witness") expect(result.levelsMm).toEqual([up, feasible[0], down]);
        },
      ),
      { seed: 41017, numRuns: 300 },
    );
  });
  it("retains exact far-frame diagonals and distinguishes a lattice gap from incomplete evidence", () => {
    const edge = Number.MAX_SAFE_INTEGER;
    const base = {
      ...standard,
      sourceMm: 2,
      outletMm: 1,
      stations: [
        { xMm: edge - 1, zMm: -edge, window: { minMm: 0, maxMm: 2 } },
        { xMm: edge, zMm: -edge + 1, window: { minMm: 0, maxMm: 2 } },
      ],
    };
    expect(
      solveRiverLevels({ ...base, minGradePermille: 707, maxGradePermille: 708 }),
    ).toMatchObject({ kind: "Witness", levelsMm: [2, 1] });
    expect(
      solveRiverLevels({ ...base, minGradePermille: 708, maxGradePermille: 708 }),
    ).toMatchObject({ kind: "IncompatibleProfile", reason: "NoLatticeDrop" });
    expect(solveRiverLevels({ ...standard, sourceMm: 0, outletMm: 4 })).toMatchObject({
      kind: "IncompatibleProfile",
      reason: "GradeWindow",
    });
    expect(solveRiverLevels({ ...standard, outletMm: 5 })).toMatchObject({
      kind: "IncompatibleProfile",
      reason: "Endpoint",
    });
    expect(solveRiverLevels({ ...standard, complete: false })).toEqual({
      kind: "Unknown",
      reason: "IncompletePath",
    });
    expect(
      solveRiverLevels({
        ...standard,
        stations: standard.stations.map((s) => ({ ...s, window: null })),
      }),
    ).toEqual({ kind: "Unknown", reason: "MissingHeightWindow" });
    expect(solveRiverLevels(standard, { maxStations: 2 })).toEqual({
      kind: "BudgetExceeded",
      reason: "Stations",
    });
    expect(() =>
      solveRiverLevels({
        ...standard,
        stations: standard.stations.map((s) => ({ ...s, xMm: 0, zMm: 0 })),
      }),
    ).toThrow();
  });
  it("uses a measured coarse drainage path, without rewriting the ground as a water level", () => {
    const grid = { frame, originXM: -5, originZM: 7, columns: 4, rows: 1, spacingM: 1 };
    const terrain = [5, 2, 1, 0];
    const field = DrainageField.plan(
      { frame, digest: sourceDigest, heightMm: (x) => terrain[x + 5] },
      grid,
      [{ id: parseLocalId("east", "/id"), kind: "terminal", x: 3, z: 0 }],
    );
    if (field.kind !== "Routed") throw new Error("Expected declared outlet route");
    const stations = [];
    for (let i: number | null = 0; i !== null; ) {
      const s = field.sample(i);
      stations.push({ xMm: (i - 5) * 1000, zMm: 7000, window: { minMm: s.baseMm + 1, maxMm: 10 } });
      i = s.downstream;
    }
    const result = solveRiverLevels({
      frame,
      sourceDigest,
      complete: true,
      stations,
      sourceMm: 6,
      outletMm: 3,
      minGradePermille: 1,
      maxGradePermille: 1,
    });
    expect(result).toMatchObject({ kind: "Witness", levelsMm: [6, 5, 4, 3] });
    expect(Array.from({ length: 4 }, (_, i) => field.sample(i).baseMm)).toEqual(terrain);
  });
});
