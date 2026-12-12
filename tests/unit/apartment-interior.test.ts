import { describe, expect, it } from "vitest";
import { floorPlan } from "@scenurgy/buildings-pack/apartments/interior";
import { decodeApartment, defaults } from "@scenurgy/buildings-pack/apartments/parameters";

// Independent inner perimeter samples. The chamfers lie outside the smallest supported core.
const minimum = [
  [-8.5, -6.5],
  [8.5, -6.5],
  [8.5, 6.5],
  [-8.5, 6.5],
] as const;
const chamfer = [
  [-13, -5],
  [-8, -10],
  [8, -10],
  [12, -6],
  [12, 6],
  [8, 10],
  [-8, 10],
  [-13, 5],
] as const;

describe("apartment floor reservations", () => {
  it("keeps voids vertical, fits the narrowest room openings and projects onto the actual shell", () => {
    for (const side of ["left", "right"]) {
      for (const apartmentsPerFloor of [2, 3, 4]) {
        const p = decodeApartment({
          apartmentsPerFloor,
          stairSide: side,
          doorWidth: 1.85,
          storeyHeight: 4,
          stairWidth: 1.35,
          hallWidth: 2.2,
          roomsPerApartment: 3,
          openingWidth: 1.2,
          partitionThickness: 0.18,
          roomBias: side === "left" ? 1 : -1,
        });
        const base = floorPlan(p, 0, minimum);
        expect(base.holes).toHaveLength(0);
        for (const shape of [minimum, [...chamfer].reverse()]) {
          const next = floorPlan(p, 1, shape);
          expect(next.holes).toEqual([base.stair, base.lift]);
          expect(next.units).toHaveLength(apartmentsPerFloor);
          for (const u of next.units) {
            expect(u.rooms).toHaveLength(3);
            for (const room of u.rooms)
              expect(room.front - room.back).toBeGreaterThan(p.openingWidth + 0.1);
          }
          for (const [x, z] of next.stops) {
            // Collinear with a finite edge, including the endpoints. This test uses
            // cross and dot products and never calls the layout's ray intersection.
            expect(
              shape.some(([a, b], i) => {
                const [c, d] = shape.at(i - 1) ?? [NaN, NaN];
                return (
                  Math.abs((x - a) * (d - b) - (z - b) * (c - a)) < 1e-8 &&
                  (x - a) * (x - c) + (z - b) * (z - d) < 1e-8
                );
              }),
            ).toBe(true);
          }
        }
      }
    }
  });
  it("releases absent shafts and refuses an unusable interior", () => {
    const noLift = decodeApartment({ elevator: false });
    expect(floorPlan(noLift, 1, minimum).holes).toHaveLength(1);
    const off = decodeApartment({ interior: false });
    expect(floorPlan(off, 1, minimum)).toEqual({ level: 1, holes: [], stops: [], units: [] });
    expect(() =>
      floorPlan(defaults, 0, [
        [-9, -2],
        [9, -2],
        [9, 2],
        [-9, 2],
      ]),
    ).toThrow(/Insufficient/);
  });
});
