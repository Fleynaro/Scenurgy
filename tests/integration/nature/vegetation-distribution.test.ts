import { parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import type { SurfaceCell } from "@scenurgy/contracts";
import { planSurfaceDemand, surfaceOwner } from "@scenurgy/generation";
import { VegetationContextMissing, VegetationDistribution } from "@scenurgy/nature-pack";
import type { VegetationGround, VegetationRecipe } from "@scenurgy/nature-pack";
import { describe, expect, it, vi } from "vitest";

const frame = parseDurableId("fixture:surface", "/frame");
const recipe: VegetationRecipe = {
  frame,
  featureKey: "valley/upland",
  seed: parseWorldSeed(41017),
  minRadiusMm: 500,
  maxRadiusMm: 1000,
  minSpacingMm: 16_000,
  maxSlopePermille: 300,
};
const west = { x: -1, z: 0 },
  east = { x: 0, z: 0 };
const ground: VegetationGround = {
  frame,
  digest: "1".repeat(64),
  attempts: (cell) => ((cell.x === -1 || cell.x === 0) && cell.z === 0 ? 12 : 0),
  sample: (x, z) => ({ kind: "Supported", heightMm: 500 + 20 * x - 12 * z, slopePermille: 24 }),
};

/** Project output into easy-to-audit numbers; the fixtures below came from a separate integer Python implementation. */
function values(d: VegetationDistribution, cell: SurfaceCell, g: VegetationGround): number[][] {
  return d
    .distribute(cell, g)
    .candidates.map((c) => [c.ordinal, c.xM, c.zM, c.radiusMm, c.priority]);
}

describe("bounded vegetation candidate distribution", () => {
  it("pins the independent signed-coordinate and extreme-address draw vectors", async () => {
    const d = await VegetationDistribution.prepare({ ...recipe, minSpacingMm: 0 });
    // Isolate exactly three trials in the owner; no overlap or uncertainty outside that cell.
    const isolated = (c: SurfaceCell): VegetationGround => ({
      ...ground,
      attempts: (p) => (p.x === c.x && p.z === c.z ? 3 : 0),
    });
    const edge = { x: 2147483647, z: -2147483648 };
    expect(values(d, west, isolated(west))).toEqual([
      [0, -51, 16, 577, 4235551260],
      [1, -62, 19, 520, 3308649164],
      [2, -53, 5, 761, 1333861583],
    ]);
    expect(values(d, edge, isolated(edge))).toEqual([
      [0, 137438953465, -137438953413, 708, 221217807],
      [1, 137438953447, -137438953437, 883, 1668245283],
      [2, 137438953470, -137438953409, 987, 1742315809],
    ]);
    expect(d.distribute(west, isolated(west)).candidates[0]?.key).toBe(
      "a31b62c7b22bdc13ee3b83d90cf8ccdc2ad4cbac95fc9d348897aebd679b6ceb/-1/0/0",
    );
    const other = await VegetationDistribution.prepare({
      ...recipe,
      minSpacingMm: 0,
      seed: parseWorldSeed(41018),
    });
    expect(values(other, west, isolated(west))).not.toEqual(values(d, west, isolated(west)));
  });
  it("matches exhaustive two-cell reference acceptance under reversed sparse demand and cold rebuild", async () => {
    const d = await VegetationDistribution.prepare(recipe);
    const demand = planSurfaceDemand(
      { frame, min: { x: -1, z: 0 }, maxExclusive: { x: 1, z: 1 } },
      [east, west, east],
      0,
    );
    if (demand.kind !== "Planned") throw new Error("Demand should span two cells only");
    const forward = demand.cells.map((c) => d.distribute(c, ground));
    const cold = await VegetationDistribution.prepare(recipe);
    expect(
      [...demand.cells]
        .reverse()
        .map((c) => cold.distribute(c, ground))
        .reverse(),
    ).toEqual(forward);
    expect(forward.map((t) => t.candidates.map((c) => c.ordinal))).toEqual([
      [2, 3, 4, 7, 9],
      [1, 2, 3, 5, 6, 11],
    ]);
    const merged = forward.flatMap((t) => t.candidates);
    expect(new Set(merged.map((c) => c.key)).size).toBe(11);
    for (const tile of forward)
      for (const c of tile.candidates) {
        // The owning generation layer, not the scatter provider, computes half-open ownership here.
        expect(surfaceOwner([c.xM, c.zM])).toEqual(tile.owner);
        expect(c.heightMm).toBe(500 + 20 * c.xM - 12 * c.zM);
        for (const other of merged)
          if (c.key !== other.key)
            expect(Math.hypot(c.xM - other.xM, c.zM - other.zM)).toBeGreaterThanOrEqual(16);
      }
    // East #8 (4,27) is blocked only by west #5 (-7,38). West #5 itself loses.
    // Candidate filtering based on accepted neighbors, or on owned sites alone, would wrongly emit #8.
    expect(forward[0]?.candidates.some((c) => c.ordinal === 5)).toBe(false);
    const revised: VegetationGround = {
      ...ground,
      digest: "2".repeat(64),
      sample: (x, z, r) => (x === -7 && z === 38 ? { kind: "Protected" } : ground.sample(x, z, r)),
    };
    const released = d.distribute(east, revised);
    expect(released.candidates.find((c) => c.ordinal === 8)).toMatchObject({ xM: 4, zM: 27 });
    expect(released.groundDigest).not.toBe(forward[1]?.groundDigest);
    expect(released.candidates.find((c) => c.ordinal === 1)?.key).toBe(
      forward[1]?.candidates[0]?.key,
    );
  });
  it("requires explicit wet, protected, unsupported and slope evidence; unknown never means no plants", async () => {
    const d = await VegetationDistribution.prepare(recipe);
    for (const kind of ["Wet", "Protected", "Unsupported"] as const)
      expect(d.distribute(west, { ...ground, sample: () => ({ kind }) }).candidates).toEqual([]);
    expect(
      d.distribute(west, {
        ...ground,
        sample: () => ({ kind: "Supported", heightMm: 0, slopePermille: 301 }),
      }).candidates,
    ).toEqual([]);
    expect(
      d.distribute(west, {
        ...ground,
        sample: () => ({ kind: "Supported", heightMm: 0, slopePermille: 300 }),
      }).candidates,
    ).toHaveLength(5);
    const finish = vi.fn();
    expect(() =>
      d.distribute(west, { ...ground, sample: () => undefined }, { observe: () => ({ finish }) }),
    ).toThrow(VegetationContextMissing);
    expect(finish).toHaveBeenCalledWith("error", "MissingContext", expect.any(Object));
    expect(() =>
      d.distribute(west, { ...ground, attempts: (c) => (c.x === -2 ? undefined : 12) }),
    ).toThrow(VegetationContextMissing);
    expect(() =>
      d.distribute(west, {
        ...ground,
        sample: () => ({ kind: "Supported", heightMm: NaN, slopePermille: 0 }),
      }),
    ).toThrow("Invalid finalized surface sample");
  });
  it("bounds work before footprint reads, closes the span on failure, and never fabricates partial output", async () => {
    const d = await VegetationDistribution.prepare(recipe),
      sample = vi.fn((x: number, z: number, r: number) => ground.sample(x, z, r)),
      finish = vi.fn();
    expect(() =>
      d.distribute(west, { ...ground, sample }, { maxAttempts: 23, observe: () => ({ finish }) }),
    ).toThrow("sampling exceeds");
    expect(sample).not.toHaveBeenCalled();
    expect(finish).toHaveBeenCalledWith(
      "error",
      "BudgetExceeded",
      expect.objectContaining({ "scenurgy.scatter.attempts": 24 }),
    );
    expect(() => d.distribute(west, ground, { maxComparisons: 287 })).toThrow(
      "competition exceeds",
    );
    expect(
      d.distribute(west, ground, {
        maxAttempts: 24,
        maxComparisons: 288,
        observe: () => ({
          finish: () => {
            throw new Error("Exporter unavailable");
          },
        }),
      }).candidates,
    ).toHaveLength(5);
    // No owner attempts means there cannot be any accepted owner; unrelated cells need not be loaded.
    const attempts = vi.fn(() => 0);
    expect(
      d.distribute(west, { ...ground, attempts, sample }, { maxAttempts: 0, maxComparisons: 0 })
        .candidates,
    ).toEqual([]);
    expect(attempts).toHaveBeenCalledTimes(1);
    expect(sample).not.toHaveBeenCalled();
    await expect(
      VegetationDistribution.prepare({ ...recipe, maxRadiusMm: 32_001 }),
    ).rejects.toThrow("Invalid scatter footprint");
    expect(() =>
      d.distribute(east, { ...ground, frame: parseDurableId("elsewhere", "/") }),
    ).toThrow("Invalid cell, frame");
    expect(() => d.distribute(east, { ...ground, attempts: () => 65 })).toThrow(
      "Density must be 0..64",
    );
  });
});
