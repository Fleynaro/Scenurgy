import { parseDurableId, parseLocalId } from "@scenurgy/contracts";
import { DrainageField, traceSpillLake } from "@scenurgy/nature-pack";
import { describe, expect, it } from "vitest";
const frame = parseDurableId("sample:watershed", "/frame");
function fixture(
  rows: readonly (readonly number[])[],
  outletX: number,
  outletZ: number,
): DrainageField {
  const grid = {
    frame,
    rows: rows.length,
    columns: rows[0]?.length ?? 0,
    originXM: 0,
    originZM: 0,
    spacingM: 1,
  };
  const result = DrainageField.plan(
    { frame, digest: "5".repeat(64), heightMm: (x, z) => rows[z]?.[x] },
    grid,
    [{ id: parseLocalId("outflow", "/outlet"), kind: "frontier", x: outletX, z: outletZ }],
  );
  if (result.kind !== "Routed") throw new Error("Reference basin incomplete");
  return result;
}

// A high border seals all but the named east outlet. Two lows are separated by
// one sampled ridge exactly at their common spill head; an isolated diagonal
// pocket in the north-west corner is also below that head but not part of either lake.
const map = [
  [0, 12, 12, 12, 12, 12, 12],
  [12, 1, 12, 12, 12, 12, 12],
  [12, -2, 5, -3, -1, 5, 0],
  [12, 12, 12, 12, 12, 12, 12],
];
describe("coarse spill-lake evidence", () => {
  it("publishes only the physically connected below-level samples and a witnessed outlet", () => {
    const field = fixture(map, 6, 2),
      left = traceSpillLake(field, 15),
      right = traceSpillLake(field, 17);
    if (left.kind !== "Lake" || right.kind !== "Lake")
      throw new Error("Expected two sampled depressions");
    expect(left).toMatchObject({
      waterLevelMm: 5,
      wetCells: [8, 15],
      maxDepthMm: 7,
      touchesWindowBoundary: false,
      fromWet: 15,
      saddle: 16,
      outflow: [16, 17, 18, 19, 20],
      outlet: { kind: "frontier", id: "outflow" },
    });
    expect(right).toMatchObject({
      waterLevelMm: 5,
      wetCells: [17, 18],
      maxDepthMm: 8,
      saddle: 19,
      outflow: [19, 20],
    });
    expect(left.frame).toBe(field.grid.frame);
    expect(left.surfaceDigest).toBe(field.surfaceDigest);
    // A sample on the spill is shoreline, not wet just because its neighbor is deep.
    expect(traceSpillLake(field, 16)).toEqual({ kind: "Dry", reason: "NoPositiveDepth" });
    expect(Object.isFrozen(left.wetCells) && Object.isFrozen(left.outflow)).toBe(true);
  });
  it("charges both the full component and the path, never silently clipping either", () => {
    const field = fixture(map, 6, 2),
      ok = traceSpillLake(field, 8, { maxWetCells: 2, maxRouteNodes: 7 });
    expect(ok.kind).toBe("Lake");
    expect(traceSpillLake(field, 8, { maxWetCells: 1 })).toEqual({
      kind: "BudgetExceeded",
      reason: "WetCells",
    });
    expect(traceSpillLake(field, 8, { maxRouteNodes: 6 })).toEqual({
      kind: "BudgetExceeded",
      reason: "RouteNodes",
    });
    expect(traceSpillLake(field, 8, { maxWetCells: 0 })).toEqual({
      kind: "BudgetExceeded",
      reason: "WetCells",
    });
    expect(() => traceSpillLake(field, 8, { maxRouteNodes: -1 })).toThrow();
    expect(() => traceSpillLake(field, 999)).toThrow();
  });
  it("reports a scoped open-window shoreline and externalizes only aggregate diagnostics", () => {
    const field = fixture([[1, 3, 0]], 2, 0),
      records: unknown[][] = [];
    const lake = traceSpillLake(field, 0, {
      observe: () => ({
        finish: (...args) => {
          records.push(args);
        },
      }),
    });
    expect(lake).toMatchObject({
      kind: "Lake",
      touchesWindowBoundary: true,
      saddle: 1,
      outflow: [1, 2],
    });
    expect(records).toEqual([
      ["ok", "Lake", { "scenurgy.hydrology.wet_cells": 1, "scenurgy.hydrology.outflow_nodes": 2 }],
    ]);
    expect(
      traceSpillLake(field, 0, {
        observe: () => {
          throw new Error("collector unavailable");
        },
      }),
    ).toEqual(lake);
  });
});
