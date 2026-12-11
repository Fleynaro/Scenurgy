import { parseWorldSeed } from "@scenurgy/contracts";
import { TerrainTileBuilder } from "@scenurgy/nature-pack";
import { riverSiteFrame } from "../../apps/world-host/reference-surveys/terraced-reach";
import { describe, expect, it } from "vitest";
import { buildRiverSiteGround, measureRiverSiteGround } from "../../apps/world-host/reference-surveys/terraced-reach";

describe("river-site reference ground and finite survey", () => {
  it("measures actual triangles and recreates the same physical pin without a residency cache", async () => {
    const seed = parseWorldSeed(41017),
      first = await buildRiverSiteGround(seed),
      second = await buildRiverSiteGround(seed);
    expect(first.bank.samplerDigest).toBe(second.bank.samplerDigest);
    expect(first.bank.positions).toEqual(second.bank.positions);
    expect(first.bank.positions).not.toBe(second.bank.positions);
    const measured = measureRiverSiteGround(first.tile);
    expect(measured?.grid).toMatchObject({
      surface: "triangulatedCells",
      rows: 15,
      columns: 15,
      originXmm: 4000,
      spacingMm: 4000,
    });
    expect(first.sourceMm - first.outletMm).toBe(6000);
    expect((measured?.highMm ?? 0) - (measured?.lowMm ?? 0)).toBeGreaterThan(9000);
    // The dry bench must be physically flat in every checked interior cell, not just at the port.
    const bench = measured?.grid.heightsMm.filter((_, i) => ((i % 15) + 1) * 4 >= 28);
    expect(new Set(bench).size).toBe(1);
    const other = await buildRiverSiteGround(parseWorldSeed(41019));
    expect(other.bank.samplerDigest).not.toBe(first.bank.samplerDigest);
  });
  it("will not attest an incomplete or reversed parcel surface as a triangulated height grid", async () => {
    const { tile } = await buildRiverSiteGround(parseWorldSeed(1));
    const { geometry: g } = tile;
    let face = -1;
    for (let i = 0; i < g.indices.length; i += 3) {
      const triangle = g.indices.slice(i, i + 3);
      if (
        triangle.every(
          (j) =>
            Number(g.positions[3 * j]) >= 32 &&
            Number(g.positions[3 * j]) <= 40 &&
            Number(g.positions[3 * j + 2]) >= 32 &&
            Number(g.positions[3 * j + 2]) <= 40,
        )
      ) {
        face = i;
        break;
      }
    }
    expect(face).toBeGreaterThan(0);
    const changed = g.indices.slice();
    // Reverse one *referenced* face while keeping the same sampled nodes, counts, Y and AABB.
    // A corner-only DEM oracle would certify precisely the same parcel surface in both cases.
    changed.subarray(face, face + 3).reverse();
    expect(
      measureRiverSiteGround({ ...tile, geometry: { ...g, indices: changed } }),
    ).toBeUndefined();
    // A duplicated face can also preserve counts while leaving an uncovered triangle elsewhere.
    changed.set(changed.subarray(face + 3, face + 6), face);
    expect(
      measureRiverSiteGround({ ...tile, geometry: { ...g, indices: changed } }),
    ).toBeUndefined();
  });
});

it("rejects malformed source work or heights, including off-mesh halo samples used for normals", () => {
  const frame = riverSiteFrame,
    digest = "f".repeat(64),
    cell = { x: 0, z: 0 };
  for (const bad of [NaN, -1, 0.5]) {
    // Never enter an adapter that tried to bypass pre-allocation work accounting.
    const build = new TerrainTileBuilder({
      frame,
      digest,
      bandCount: bad,
      heightMm: () => {
        throw Error("Unexpected source call");
      },
    });
    expect(() => build.build(cell, 4)).toThrow(/Invalid pinned height source/);
  }
  for (const sample of [NaN, Infinity, 0.125, 4_000_001]) {
    const build = new TerrainTileBuilder({
      frame,
      digest,
      bandCount: 1,
      heightMm: (x) => (x < 0 ? sample : 0),
    });
    expect(() => build.build(cell, 4)).toThrow(/Invalid reference millimetres/);
  }
  const varying = new TerrainTileBuilder({ frame, digest, bandCount: 0, heightMm: (x) => x });
  expect(() => varying.build(cell, 4)).toThrow(/Zero-cost source must be flat/);
});
