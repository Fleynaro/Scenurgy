import { createHash } from "node:crypto";
import { ReliefSampler, TerrainTileBuilder } from "@scenurgy/nature-pack";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { planGroundApproach } from "@scenurgy/settlement-pack";
import type {
  GroundApproach,
  GroundApproachLimits,
  GroundHeightGrid,
} from "@scenurgy/settlement-pack";

const limits: GroundApproachLimits = { maxSamples: 128, maxProtected: 16, maxExpansions: 256 };
const frame = parseDurableId("urban:valley", "/frame");
function grid(
  columns: number,
  rows: number,
  heights?: readonly (number | null)[],
): GroundHeightGrid {
  return {
    columns,
    rows,
    frame,
    sourceDigest: "b".repeat(64),
    spacingMm: 1000,
    originXmm: -1000,
    originZmm: 500,
    heightsMm:
      heights ??
      Array.from(
        { length: columns * rows },
        (_, i) => 20 * ((i % columns) + Math.floor(i / columns)),
      ),
    protectedComplete: true,
    protected: [],
  };
}
const desire: GroundApproach = {
  start: { x: 0, z: 1 },
  end: { x: 6, z: 1 },
  departure: "+x",
  arrival: "+x",
  halfWidthMm: 200,
  maxGradePermille: 20,
};

describe("bounded single-level ground alignment", () => {
  it("reroutes the full road width around a mid-edge reservation while preserving measured grades and fixed approach headings", () => {
    const base = grid(7, 3);
    // The rectangle is between lattice vertices. Its nearest side only touches the
    // *edge* of a 400 mm-wide road, so centreline rejection would miss it completely.
    const reserved = { minXmm: 1400, maxXmm: 1600, minZmm: 1700, maxZmm: 1800 };
    // The entire positive-Z detour is too steep; negative Z remains feasible.
    const heights = base.heightsMm.map((h, i) => (i >= 14 ? 5000 : h));
    const input = { ...base, protected: [reserved], heightsMm: heights };
    const planned = planGroundApproach(input, desire, limits);
    expect(planned.kind).toBe("Planned");
    if (planned.kind !== "Planned") throw Error("Expected surveyed detour");
    expect(planned.frame).toBe(frame);
    const points = planned.stations;
    expect(points[0]).toEqual({ xMm: -1000, yMm: 20, zMm: 1500 });
    expect(points[1]).toEqual({ xMm: 0, yMm: 40, zMm: 1500 });
    expect(points.at(-2)).toEqual({ xMm: 4000, yMm: 120, zMm: 1500 });
    expect(points.at(-1)).toEqual({ xMm: 5000, yMm: 140, zMm: 1500 });
    expect(points.some((p) => p.zMm === 500)).toBe(true);
    // A lower bound follows from six eastward cells plus one step out and back.
    expect(planned.horizontalLengthMm).toBe(8000);
    expect(planned.maxRiseMm).toBe(20);
    // Re-read the *returned* geometry independently, not internal search flags.
    for (const [i, p] of points.entries()) {
      const col = (p.xMm + 1000) / 1000,
        row = (p.zMm - 500) / 1000;
      expect(p.yMm).toBe(heights[row * 7 + col]);
      const q = points[i - 1];
      if (!q) continue;
      const run = Math.hypot(q.xMm - p.xMm, q.zMm - p.zMm);
      expect(run).toBe(1000);
      expect(Math.abs(q.yMm - p.yMm) / run).toBeLessThanOrEqual(0.02);
      // Sample every integer mm along each cardinal segment, then measure the nearest
      // distance to the protected rectangle in the road's square-footprint metric.
      for (let j = 0; j <= 1000; j++) {
        const x = p.xMm + ((q.xMm - p.xMm) * j) / 1000,
          z = p.zMm + ((q.zMm - p.zMm) * j) / 1000;
        const gap = Math.max(
          reserved.minXmm - x,
          x - reserved.maxXmm,
          reserved.minZmm - z,
          z - reserved.maxZmm,
        );
        if (gap <= 200) throw Error("Accepted a protected corridor contact");
      }
    }
    expect(planGroundApproach(input, desire, limits)).toEqual(planned);
  });
  it("reads measurable interval grades from a real T07 relief tile without granting surface authority to the settlement pack", async () => {
    const sampler = await ReliefSampler.prepare({
      frame,
      seed: parseWorldSeed(41028),
      featureKey: "survey/approach",
      datumMm: 0,
      bands: [{ kind: "smooth", amplitudeMm: 3800, wavelengthM: 32 }],
    });
    const mesh = new TerrainTileBuilder(sampler).build({ x: 0, z: 0 }, 64).geometry;
    // Extract a small interior grid directly from published XYZ vertices, not from
    // the terrain provider's analytic sampler or a second copy of the noise formula.
    const xyz = mesh.positions,
      points = new Map<string, number>();
    for (let i = 0; i < xyz.length; i += 3) {
      const x = xyz[i],
        y = xyz[i + 1],
        z = xyz[i + 2];
      if (x === undefined || y === undefined || z === undefined) throw Error("Incomplete tile");
      points.set([x, z].join(":"), Math.round(y * 1000));
    }
    const samples = Array.from(
      { length: 21 },
      (_, i) => points.get([5 + (i % 7), 5 + Math.floor(i / 7)].join(":")) ?? null,
    );
    const input = { ...grid(7, 3, samples), originXmm: 5000, originZmm: 5000 };
    const survey = {
      ...input,
      sourceDigest: createHash("sha256").update(JSON.stringify(input)).digest("hex"),
    };
    const outcomes: string[] = [];
    const planned = planGroundApproach(
      survey,
      { ...desire, maxGradePermille: 1000 },
      {
        ...limits,
        observe: (name) => ({
          finish: (outcome, reason) => {
            outcomes.push([name, outcome, reason].join("/"));
          },
        }),
      },
    );
    expect(outcomes).toEqual(["transport.ground.approach/ok/Planned"]);
    if (planned.kind !== "Planned") throw Error("Expected a surveyed ground alignment");
    expect(planned.sourceDigest).toBe(survey.sourceDigest);
    expect(planned.maxRiseMm).toBeGreaterThan(0);
    for (const p of planned.stations)
      expect(p.yMm).toBe(points.get([p.xMm / 1000, p.zMm / 1000].join(":")));
    // Even though the same terrain looks smooth, an exactly level road is not guaranteed.
    expect(planGroundApproach(survey, { ...desire, maxGradePermille: 0 }, limits).kind).toBe(
      "NoGridRoute",
    );
  });
  it("never upgrades gaps, impossible approaches, an incomplete reservation survey or exhausted work into a route", () => {
    const line = { ...desire, start: { x: 0, z: 0 }, end: { x: 3, z: 0 } };
    const missing = grid(4, 1, [0, 0, null, 0]);
    expect(planGroundApproach(missing, line, limits)).toMatchObject({
      kind: "Unknown",
      reason: "Heights",
    });
    expect(
      planGroundApproach(
        { ...missing, protected: [{ minXmm: 450, maxXmm: 550, minZmm: 500, maxZmm: 500 }] },
        line,
        limits,
      ).kind,
    ).toBe("NoGridRoute"); // even arbitrarily favorable unknown elevations cannot remove this reservation
    expect(planGroundApproach(grid(4, 1, [0, 20, 40, 61]), line, limits).kind).toBe("NoGridRoute");
    expect(planGroundApproach(grid(4, 1, [0, 20, 40, 60]), line, limits).kind).toBe("Planned");
    expect(planGroundApproach(grid(4, 1), { ...line, arrival: "+z" }, limits).kind).toBe(
      "NoGridRoute",
    );
    expect(planGroundApproach({ ...missing, protectedComplete: false }, line, limits)).toEqual({
      kind: "Unknown",
      reason: "Reservations",
      expansions: 0,
    });
    expect(planGroundApproach(missing, line, { ...limits, maxExpansions: 2 })).toEqual({
      kind: "BudgetExceeded",
      reason: "Expansions",
      expansions: 2,
    });
    expect(planGroundApproach(missing, line, { ...limits, maxSamples: 3 })).toEqual({
      kind: "BudgetExceeded",
      reason: "Samples",
      expansions: 0,
    });
    // An alternate *known* branch wins over a shorter path containing a gap.
    const flat = grid(
      7,
      3,
      Array.from({ length: 21 }, (_, i) => (i === 10 ? null : 0)),
    );
    expect(planGroundApproach(flat, desire, limits)).toMatchObject({
      kind: "Planned",
      horizontalLengthMm: 8000,
    });
    expect(() =>
      planGroundApproach({ ...missing, heightsMm: [0, 0, Infinity, null] }, line, limits),
    ).toThrow();
  });
  it("agrees with exhaustive enumeration of simple paths on small partially surveyed fixtures", () => {
    const request = {
      ...desire,
      end: { x: 2, z: 2 },
      start: { x: 0, z: 0 },
      arrival: "+z" as const,
    };
    // This oracle enumerates and measures full simple paths in a different neighbor order.
    // It does not use a BFS queue, a parent table, an optimistic-first return, or package internals.
    fc.assert(
      fc.property(
        fc.array(fc.constantFrom<number | null>(null, 0, 20, 40, 200), {
          minLength: 9,
          maxLength: 9,
        }),
        (heights) => {
          let shortest = Infinity,
            possibleCount = 0;
          function enumerate(path: readonly number[]): void {
            const at = path.at(-1);
            if (at === undefined) throw Error("Empty oracle path");
            if (at === 8) {
              if (path[1] !== 1 || path.at(-2) !== 5) return;
              let complete = true;
              for (let i = 1; i < path.length; i++) {
                const ai = path[i - 1],
                  bi = path[i];
                if (ai === undefined || bi === undefined) throw Error();
                const a = heights[ai],
                  b = heights[bi];
                if (typeof a === "number" && typeof b === "number") {
                  if (Math.abs(b - a) > 20) return;
                } else complete = false;
              }
              possibleCount++;
              if (complete) shortest = Math.min(shortest, path.length - 1);
              return;
            }
            for (let next = 8; next >= 0; next--) {
              if (
                path.includes(next) ||
                Math.abs((next % 3) - (at % 3)) +
                  Math.abs(Math.floor(next / 3) - Math.floor(at / 3)) !==
                  1
              )
                continue;
              enumerate([...path, next]);
            }
          }
          enumerate([0]);
          const found = planGroundApproach(grid(3, 3, heights), request, limits);
          expect(found.kind).toBe(
            shortest !== Infinity ? "Planned" : possibleCount > 0 ? "Unknown" : "NoGridRoute",
          );
          if (found.kind === "Planned") expect(found.horizontalLengthMm).toBe(1000 * shortest);
        },
      ),
      { seed: 41028, numRuns: 128 },
    );
  });
});
