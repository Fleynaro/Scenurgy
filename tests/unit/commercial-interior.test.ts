import { describe, expect, it } from "vitest";
import type { Point } from "@scenurgy/buildings-pack/apartments/massing";
import { decodeCommercial } from "@scenurgy/buildings-pack/commercial/parameters";
import { floorPlan } from "@scenurgy/buildings-pack/commercial/interior";
import { towers } from "@scenurgy/buildings-pack/commercial/massing";

// Hand-authored limiting envelope independent of the production massing pass.
const minimum = [
  [-11, 9],
  [11, 9],
  [11, -9],
  [-11, -9],
] as const;

/** @param ring - Convex test shell.
 * @param station - Candidate contact in XZ metres.
 * @returns True on a finite side, including endpoints. A cross product checks
 * collinearity and the dot product rejects points on the line extension. */
function touches(ring: readonly Point[], [x, z]: Point): boolean {
  return ring.some(([a, b], i) => {
    const [c, d] = ring.at(i - 1) ?? [NaN, NaN];
    return (
      Math.abs((c - a) * (z - b) - (d - b) * (x - a)) < 1e-7 &&
      (x - a) * (x - c) + (z - b) * (z - d) < 1e-7
    );
  });
}

describe("commercial floor reservations", () => {
  it("separates use defaults, explicit plans and a truly unoccupied section", () => {
    for (const [purpose, ground, above] of [
      ["exhibition", 0, 0],
      ["shop", 1, 1],
      ["office", 2, 2],
      ["hotel", 0, 4],
      ["laboratory", 4, 4],
    ] as const) {
      const p = decodeCommercial({ purpose });
      expect(floorPlan(p, 0, minimum).banks).toHaveLength(ground);
      expect(floorPlan(p, 1, minimum).banks).toHaveLength(above);
      const open = floorPlan({ ...p, plan: "open" }, 1, minimum);
      expect(open.banks).toHaveLength(0);
      expect(open.holes).toHaveLength(2);
      expect(floorPlan({ ...p, interior: false, atrium: true }, 1, [])).toEqual({
        level: 1,
        holes: [],
        banks: [],
        stops: [],
      });
    }
    const shed = decodeCommercial({ floors: 1, atrium: true });
    expect(floorPlan(shed, 0, minimum)).not.toHaveProperty("stair");
    expect(floorPlan(shed, 0, minimum)).not.toHaveProperty("lift");
    expect(floorPlan(shed, 0, minimum)).not.toHaveProperty("atrium");
    expect(() => floorPlan(shed, 0, minimum, { width: 21, depth: 18 })).toThrow(/area/);
    expect(() =>
      floorPlan(shed, 0, [
        [-11, 3],
        [11, 3],
        [11, -3],
        [-11, -3],
      ]),
    ).toThrow(/frontage/);
  });

  it("reserves a fixed court between independent shafts and finds the moving walls", () => {
    for (const stairSide of ["left", "right"]) {
      const p = decodeCommercial({
        stairSide,
        purpose: "hotel",
        floors: 5,
        width: 68,
        depth: 32,
        footprint: "lens",
        twist: -144,
        driftX: 11,
        driftZ: -9,
        taper: 0.5,
        hallWidth: 4.8,
        stairWidth: 1.55,
        partitionThickness: 0.18,
        openingWidth: 1.7,
        roomsPerWing: 3,
        roomBias: -1,
        storeyHeight: 5,
        atrium: true,
        atriumSize: 1,
      });
      const ground = floorPlan(p, 0, minimum);
      expect(ground.holes).toHaveLength(0);
      expect(ground.atrium).toEqual({ x0: -3, x1: 3, z0: -7.5, z1: -2.6 });
      const upper = floorPlan(p, 1, [...minimum].reverse());
      expect(upper.holes).toEqual([ground.stair, ground.lift, ground.atrium]);
      expect(upper.banks.flatMap((bank) => bank.rooms)).toHaveLength(12);
      const [tower] = towers(p);
      if (!tower) throw Error("Missing deformed tower");
      const reference = floorPlan(p, 0, minimum, tower.core);
      for (const [i, ring] of tower.rings.entries()) {
        const level = floorPlan(p, i, ring, tower.core);
        if (!i) continue;
        expect(level.holes).toEqual([reference.stair, reference.lift, reference.atrium]);
        expect(level.stops).toHaveLength(16);
        expect(level.stops.every((s) => touches(ring, s))).toBe(true);
        const sorted = level.holes.slice().sort((a, b) => a.x0 - b.x0);
        for (const [j, hole] of sorted.entries()) {
          expect(hole.z1).toBeLessThan(-p.hallWidth / 2);
          if (j) expect(hole.x0 - (sorted[j - 1]?.x1 ?? Infinity)).toBeGreaterThan(1.2);
        }
      }
    }
  });

  it("spends spare length and width on the atrium without moving the crossing", () => {
    const ring = minimum.map(([x, z]): Point => [x * 2, z * 2]);
    const size = { width: 44, depth: 36 };
    const p = decodeCommercial({ atrium: true, elevator: false, plan: "suites" });
    const small = floorPlan({ ...p, atriumSize: 0 }, 1, ring, size);
    const large = floorPlan({ ...p, atriumSize: 1 }, 1, ring, size);
    expect(large.holes).toHaveLength(2);
    expect(small.atrium).toEqual({ x0: -1.25, x1: 1.25, z0: -4.5, z1: -2 });
    expect(large.atrium).toEqual({ x0: -14, x1: 14, z0: -16.5, z1: -2 });
    expect(large.banks.filter((b) => b.direction === 1)).toEqual(
      small.banks.filter((b) => b.direction === 1),
    );
  });
});
