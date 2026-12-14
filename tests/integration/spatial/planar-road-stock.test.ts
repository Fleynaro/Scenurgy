import fc from "fast-check";
import { parseDurableId } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import { verifyLevelRoad, verifyPlanarRoadRamp } from "@scenurgy/generation/routes/ramp";
import { buildPlanarRoadDeck } from "@scenurgy/settlement-pack/transport/planar-deck";
import { expect, it } from "vitest";

const frame = parseDurableId("test:transport-stock", "");

it("preserves pavement, structure and physical pitch across held-out offsets and both axes", () => {
  fc.assert(
    fc.property(
      fc.boolean(),
      fc.boolean(),
      fc.integer({ min: 16, max: 200 }),
      fc.integer({ min: -8, max: 8 }),
      fc.integer({ min: -80, max: 80 }),
      fc.integer({ min: -80, max: 80 }),
      fc.integer({ min: 5, max: 20 }),
      (axis, reverse, run, rise, worldX, worldZ, cross) => {
        const a: Vec3 = [worldX * 125, 375, worldZ * 125];
        const step = 125 * run * (reverse ? -1 : 1);
        const b: Vec3 = [a[0] + (axis ? step : 0), a[1] + rise * 125, a[2] + (axis ? 0 : step)];
        const widthMm = cross * 250;
        const request = { frame, fromMm: a, toMm: b, widthMm, thicknessMm: 375 };
        const stock = buildPlanarRoadDeck(request);
        expect(stock.geometry.surfaces.map((s) => [s.slot, s.firstIndex, s.indexCount])).toEqual([
          ["pavement", 0, 6],
          ["road-structure", 6, 30],
        ]);
        expect(stock.geometry.positions.length).toBe(72);
        expect(stock.collision.positions.length).toBe(24);
        // Use the independently decoded physical array, not an asserted builder slope.
        const require = { ...request, widthMm: widthMm - 250, headroomMm: 1800 };
        const proof = rise
          ? verifyPlanarRoadRamp(stock, [], { ...require, gradePermille: 1000 })
          : verifyLevelRoad(stock, [], require);
        expect(proof).toEqual({
          kind: "Verified",
          direction: "from-to",
          riseMm: rise * 125,
          runMm: Math.abs(step),
        });
      },
    ),
    { seed: 60121, numRuns: 120 },
  );
});

it("refuses unsupported orientations and sizes instead of silently rounding their profile", () => {
  const request = {
    frame,
    fromMm: [0, 0, 0] as Vec3,
    toMm: [4000, 0, 0] as Vec3,
    widthMm: 2000,
    thicknessMm: 250,
  };
  expect(() => buildPlanarRoadDeck({ ...request, toMm: [4000, 0, 125] })).toThrow(RangeError);
  expect(() => buildPlanarRoadDeck({ ...request, widthMm: 2001 })).toThrow(RangeError);
  expect(() => buildPlanarRoadDeck({ ...request, thicknessMm: 0 })).toThrow(RangeError);
  expect(() => buildPlanarRoadDeck({ ...request, toMm: [0, 4000, 0] })).toThrow(RangeError);
});
