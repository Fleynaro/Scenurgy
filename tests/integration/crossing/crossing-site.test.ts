import { parseWorldSeed } from "@scenurgy/contracts";
import type { GeometryBatch } from "@scenurgy/asset-sdk";
import type { TerrainTile } from "@scenurgy/nature-pack";
import type { ProtectedRect } from "@scenurgy/settlement-pack";
import { describe, expect, it, vi } from "vitest";
import { constructCrossingSite, verifyDryCrossingGround } from "../../../apps/client/crossing/site";
import type { MeasuredCrossingSite } from "../../../apps/client/crossing/site";
import { measureSweep } from "../settlement/river-site-surface-oracle";

const signal = new AbortController().signal;
/** Rebuild real seed-bound native land and water for each test; sharing mutable typed arrays
 * between adversarial cases would hide which mutation severed support.
 * @param seed - Test World seed. @returns Complete fixture or a diagnostic failure (not a mock). */
async function site(seed = 71): Promise<MeasuredCrossingSite> {
  const r = await constructCrossingSite(parseWorldSeed(seed), signal);
  if (r.kind !== "Measured") throw Error("Positive crossing fixture failed: " + JSON.stringify(r));
  return r;
}
/** @param r - Granted closed rectangle in mm. @returns Native metre rectangle for the independent
 * float clipping oracle (not the runtime's rational interval union). All fixture boundaries are dyadic. */
const metres = (r: ProtectedRect) => ({
  minX: r.minXmm / 1000,
  maxX: r.maxXmm / 1000,
  minZ: r.minZmm / 1000,
  maxZ: r.maxZmm / 1000,
});

/** @param tile - Actually emitted native terrain mesh. @param x - Tile-local metres.
 * @param z - Tile-local metres. @param y - New frame-local metres.
 * @returns Identical mesh/declaration with just one actual referenced vertex altered. */
function displaced(tile: TerrainTile, x: number, z: number, y: number): TerrainTile {
  const positions = tile.geometry.positions.slice();
  const index = Array.from(tile.geometry.indices).find(
    (i) => positions[3 * i] === x && positions[3 * i + 2] === z,
  );
  if (index === undefined) throw Error("Mutation missed a real indexed terrain vertex");
  positions[3 * index + 1] = y;
  return { ...tile, geometry: { ...tile.geometry, positions } };
}

describe("the crossing's actual street and bearing substrate", () => {
  it.each([71, 89, 32_117])(
    "proves both dry rectangles including the perimeter fan, seed %i",
    async (seed) => {
      const s = await site(seed);
      expect(s.wet).toEqual({ minXmm: 12000, maxXmm: 20000, minZmm: 8000, maxZmm: 56000 });
      expect(s.deckMm - s.groundMm).toBe(125);
      expect(s.water.sourceDigest).toBe(s.tile.samplerDigest);
      // This independent clipping oracle reads every indexed face in actual metres. Both a 3 m
      // approach and the wider 3.5 m x 2 m abutments must be horizontal over their FULL footprint.
      for (const r of [s.west.footprint, s.east.footprint, s.bearings.west, s.bearings.east]) {
        const rect = metres(r);
        const measured = measureSweep(s.tile.geometry, rect);
        expect(measured.areaM2).toBe((rect.maxX - rect.minX) * (rect.maxZ - rect.minZ));
        expect([measured.lowM, measured.highM]).toEqual([s.groundMm / 1000, s.groundMm / 1000]);
        // Even a point or shared edge of the closed wet mesh would violate a dry-bearing grant.
        expect(measureSweep(s.water, rect).contacts).toBe(0);
      }
      for (const [road, interval] of [
        [s.west, [0.5, 2]],
        [s.east, [30, 36]],
      ] as const) {
        const rect = metres(road.footprint);
        expect([rect.minX, rect.maxX, rect.minZ, rect.maxZ]).toEqual([...interval, 30.5, 33.5]);
        for (const layer of [road.geometry, road.collision]) {
          const actual = measureSweep(layer, rect);
          // Both true slab faces project onto the strip. The four walls add zero projected area;
          // an attractive decal would only return the upper face, not a 125 mm welded solid.
          expect(actual.areaM2).toBe(2 * (rect.maxX - rect.minX) * 3);
          expect([actual.lowM, actual.highM]).toEqual([s.groundMm / 1000, s.deckMm / 1000]);
        }
      }
    },
  );

  it.each(["street", "abutment"] as const)(
    "rejects loss of one native perimeter-fan face in the west %s",
    async (target) => {
      const s = await site(),
        mesh = s.tile.geometry;
      const rect = metres(target === "street" ? s.west.footprint : s.bearings.west);
      const other = metres(target === "street" ? s.bearings.west : s.west.footprint);
      const spoiled = mesh.indices.slice();
      // Locate the target via actual positive clipped area; the lane and broader abutment share
      // their terminal seam, so a centreline/corner test or a blanket [4,60] interior crop is wrong.
      let lost: number | undefined;
      for (let k = 0; k < spoiled.length; k += 3) {
        const tri = { positions: mesh.positions, indices: mesh.indices.subarray(k, k + 3) };
        if (measureSweep(tri, rect).areaM2 > 0 && measureSweep(tri, other).areaM2 === 0) {
          lost = k;
          break;
        }
      }
      if (lost === undefined) throw Error("No independent loss-of-support face");
      // Duplicate a nonintersecting original triangle. Face count, pin and every vertex (and
      // therefore the old DEM and its extrema) are unchanged while a real shoulder/seat has a hole.
      spoiled.set(mesh.indices.subarray(0, 3), lost);
      const damaged = { ...s.tile, geometry: { ...mesh, indices: spoiled } };
      expect(verifyDryCrossingGround(damaged, s.wet)).toMatchObject({
        kind: "IncompleteContext",
        reason: target === "street" ? "Approach" : "Bearing",
      });
    },
  );

  it("rejects a sloping outer shoulder, a pierced channel span and wet contact at the footing edge", async () => {
    const s = await site(),
      groundM = s.groundMm / 1000;
    // The outer-bank vertex is off centre; no road station moved at z=32. The spur at x=24 is
    // outside the foundations, paving and water: checking those three alone is insufficient.
    expect(verifyDryCrossingGround(displaced(s.tile, 0, 31, groundM - 0.125), s.wet)).toMatchObject(
      { kind: "IncompleteContext", reason: "Approach" },
    );
    expect(verifyDryCrossingGround(displaced(s.tile, 24, 32, groundM + 1), s.wet)).toMatchObject({
      kind: "IncompleteContext",
      reason: "TerrainEncroachment",
    });
    for (const wet of [
      { ...s.wet, minXmm: 4000 },
      { ...s.wet, maxXmm: 28000 },
      { ...s.wet, maxZmm: 33000 },
    ])
      expect(verifyDryCrossingGround(s.tile, wet)).toEqual({
        kind: "IncompleteContext",
        reason: "WetFootprint",
      });
  });

  it("refuses an elevated extra triangle even with complete coverage from the good underlying mesh", async () => {
    const s = await site(),
      original = s.tile.geometry;
    const geometry: GeometryBatch = {
      ...original,
      positions: new Float32Array(original.positions.length + 9),
      indices: new Uint16Array(original.indices.length + 3),
    };
    geometry.positions.set(original.positions);
    geometry.indices.set(original.indices);
    // A homogeneous clipped vertex in the narrow west strip need not coincide with any input
    // vertex of the extra triangle. Its projection crosses the strip; no original face is removed.
    const h = s.groundMm / 1000 + 0.5,
      base = original.positions.length / 3;
    geometry.positions.set([0, h, 30, 0, h, 32, 2, h, 31], original.positions.length);
    geometry.indices.set([base, base + 1, base + 2], original.indices.length);
    expect(verifyDryCrossingGround({ ...s.tile, geometry }, s.wet)).toMatchObject({
      kind: "IncompleteContext",
      reason: "Approach",
    });
    const over = { ...s.tile, geometry: { ...original, indices: new Uint16Array(8196) } };
    expect(verifyDryCrossingGround(over, s.wet)).toMatchObject({ kind: "BudgetExceeded" });
  });

  it("throws before handing off a cancelled site and isolates a failing telemetry exporter", async () => {
    const stop = new AbortController(),
      closed = vi.fn();
    const start = (name: string) => ({
      finish: (outcome: string, reason?: string) => {
        if (name === "nature.terrain.build") stop.abort();
        if (name === "settlement.crossing.survey_site") closed(outcome, reason);
      },
    });
    await expect(
      constructCrossingSite(parseWorldSeed(71), stop.signal, start),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(closed).toHaveBeenCalledWith("cancelled", "Cancelled");
    // An exporter can throw at either boundary. No native arrays or unbounded labels pass to it.
    expect(
      (
        await constructCrossingSite(parseWorldSeed(71), signal, () => ({
          finish() {
            throw Error("offline");
          },
        }))
      ).kind,
    ).toBe("Measured");
    expect(
      (
        await constructCrossingSite(parseWorldSeed(71), signal, () => {
          throw Error("offline");
        })
      ).kind,
    ).toBe("Measured");
  });
});
