import { parseDurableId } from "@scenurgy/contracts";
import { planSurfaceDemand, surfaceGridVersion, surfaceOwner } from "@scenurgy/generation";
import type { SurfaceCell, SurfaceCellDomain } from "@scenurgy/generation";
import fc from "fast-check";
import { describe, expect, it } from "vitest";

const frame = parseDurableId("fixture:surface", "/frame");
const domain = (halfWidth: number): SurfaceCellDomain => ({
  frame,
  min: { x: -halfWidth, z: -halfWidth },
  maxExclusive: { x: halfWidth, z: halfWidth },
});
const demand = [
  { x: -1, z: -1 },
  { x: 0, z: -1 },
  { x: -1, z: 0 },
  { x: 0, z: 0 },
];

describe("surface owner and finite halo", () => {
  it("assigns exact signed edges and corners to one owner without snapping geometry", () => {
    // The seam is shared by meshes, but the owner of a *point* at the seam
    // must be the higher-index cell even when the lower cell was loaded first.
    expect([-64, -0.001, 0, 63.999, 64].map((x) => surfaceOwner([x, x]))).toEqual(
      [-1, -1, 0, 0, 1].map((index) => ({ x: index, z: index })),
    );
    expect(surfaceOwner([-Number.MIN_VALUE, -0])).toEqual({ x: -1, z: 0 });
    for (const bad of [Infinity, NaN, 64 * 2 ** 31, -64 * (2 ** 31 + 1)])
      expect(() => surfaceOwner([0, bad])).toThrow(RangeError);
  });

  it("keeps the same sixteen read cells for both the 1 km and 100 km planning footprints", () => {
    // Bounds are the half-open cell covering of each centered metre footprint,
    // not an instruction to enumerate every cell in the declared region.
    const outcome = (metres: number) =>
      planSurfaceDemand(domain(Math.ceil(metres / 2 / 64)), demand, 1, {
        maxVisits: 36,
        maxCells: 16,
      });
    const local = outcome(1000);
    expect(local).toEqual(outcome(100000));
    expect(local.kind).toBe("Planned");
    if (local.kind !== "Planned") throw new Error("Expected a bounded local demand");
    expect(local).toMatchObject({
      frame,
      grid: surfaceGridVersion,
      visits: 36,
      clippedHalo: false,
    });
    expect(local.cells.filter((c) => c.role === "demand")).toHaveLength(4);
    expect(local.cells.filter((c) => c.role === "halo")).toHaveLength(12);
    expect(local).toEqual(planSurfaceDemand(domain(8), [...demand, ...demand].reverse(), 1));
    expect(Object.isFrozen(local.cells) && local.cells.every(Object.isFrozen)).toBe(true);
  });

  it("matches an independent exhaustive small-grid oracle", () => {
    // Unlike production, the oracle deliberately checks every in-domain cell
    // against every input. This catches missing diagonal reads and edge errors.
    fc.assert(
      fc.property(
        fc.array(
          fc.record({ x: fc.integer({ min: -4, max: 3 }), z: fc.integer({ min: -4, max: 3 }) }),
          { maxLength: 8 },
        ),
        fc.integer({ min: 0, max: 4 }),
        (inputs, halo) => {
          const expected = [];
          for (let x = -4; x < 4; x++)
            for (let z = -4; z < 4; z++) {
              const distance = inputs.reduce(
                (best, c) => Math.min(best, Math.max(Math.abs(c.x - x), Math.abs(c.z - z))),
                Infinity,
              );
              if (distance <= halo)
                expected.push({ x, z, role: distance === 0 ? "demand" : "halo" });
            }
          const r = planSurfaceDemand(domain(4), inputs, halo);
          expect(r).toMatchObject({
            kind: "Planned",
            cells: expected,
            clippedHalo: inputs.some((c) => [c.x, c.z].some((v) => v - halo < -4 || v + halo >= 4)),
          });
        },
      ),
      { seed: 41010, numRuns: 150 },
    );
  });

  it("charges work separately from allocation and rejects incomplete results", () => {
    const project = (o: Parameters<typeof planSurfaceDemand>[3]) =>
      planSurfaceDemand(domain(8), demand, 1, o);
    expect(project({ maxVisits: 35 })).toEqual({ kind: "BudgetExceeded", reason: "Visits" });
    expect(project({ maxCells: 15 })).toEqual({ kind: "BudgetExceeded", reason: "Cells" });
    expect(project({ maxInputs: 3 })).toEqual({ kind: "BudgetExceeded", reason: "InputCount" });
    expect(() => project({ maxCells: -1 })).toThrow(RangeError);
    // This would walk trillions of cells if extent admission happened *after* enumeration.
    expect(planSurfaceDemand(domain(2 ** 30), [{ x: 0, z: 0 }], 2 ** 30)).toEqual({
      kind: "BudgetExceeded",
      reason: "Visits",
    });
    expect(planSurfaceDemand(domain(1), [{ x: 1, z: 0 }], 0)).toEqual({
      kind: "Invalid",
      reason: "OutsideDomain",
    });
    expect(planSurfaceDemand(domain(1), [{ x: 0.5, z: 0 }], 0)).toEqual({
      kind: "Invalid",
      reason: "Cell",
    });
    expect(planSurfaceDemand(domain(1), [], 0.2)).toEqual({ kind: "Invalid", reason: "Halo" });
    expect(planSurfaceDemand(domain(0), [], 0)).toEqual({ kind: "Invalid", reason: "Domain" });
  });

  it("keeps caller state detached and records summaries, never frame or cell identifiers", () => {
    const read: SurfaceCell[] = [{ x: 0, z: 0 }];
    const records: unknown[][] = [];
    const actual = planSurfaceDemand(domain(1), read, 0, {
      observe: () => ({
        finish: (...args) => {
          records.push(args);
        },
      }),
    });
    read[0] = { x: -1, z: -1 };
    expect(actual).toMatchObject({ cells: [{ x: 0, z: 0, role: "demand" }] });
    expect(records).toEqual([
      [
        "ok",
        "Planned",
        { "scenurgy.surface.inputs": 1, "scenurgy.surface.cells": 1, "scenurgy.surface.visits": 1 },
      ],
    ]);
    // Exporters are optional diagnostics: faults cannot remove or fabricate a tile.
    const failing = (): never => {
      throw new Error("test exporter unavailable");
    };
    expect(planSurfaceDemand(domain(1), [{ x: 0, z: 0 }], 0, { observe: failing })).toEqual(actual);
    expect(
      planSurfaceDemand(domain(1), [{ x: 0, z: 0 }], 0, { observe: () => ({ finish: failing }) }),
    ).toEqual(actual);
  });
});
