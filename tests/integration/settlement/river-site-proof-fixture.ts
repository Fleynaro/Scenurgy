import * as ground from "../../../apps/world-host/reference-surveys/terraced-reach";
import type { TerrainTile } from "@scenurgy/nature-pack";
import type { PlanarReservation, WorldJournal } from "@scenurgy/world";
import { expect, vi } from "vitest";

type Corruption = (tile: TerrainTile, claim: PlanarReservation) => TerrainTile;

/** @param journal - Real writer that already received the positive planner's proposal.
 * @param corrupt - Replaces only the reconstructed CPU mesh during the independent verifier.
 * @returns One-shot teardown and read count. All planning, request hashing, indices, receipt
 * authority and writer checks stay real; no `verified:true` flag is invented. */
export function changeVerifierMesh(journal: WorldJournal, corrupt: Corruption) {
  const prepare = journal.prepare.bind(journal);
  let rebuilt = 0;
  const gate = vi.spyOn(journal, "prepare").mockImplementationOnce((attempt, proposal, verify) => {
    const claim = proposal.events.find((event) => event.kind === "Reservation.Claim");
    if (claim?.kind !== "Reservation.Claim")
      throw new Error("Positive joint plan must protect its footprint");
    return prepare(attempt, proposal, async (candidate) => {
      const build = ground.buildRiverSiteGround;
      const worker = vi
        .spyOn(ground, "buildRiverSiteGround")
        .mockImplementation(async (...args) => {
          const original = await build(...args);
          rebuilt++;
          const tile = corrupt(original.tile, claim.reservation);
          const { indices } = tile.geometry;
          if (!(indices instanceof Uint16Array))
            throw new Error("Expected bounded 16-bit river-site indices");
          // Keep the consumer's two views of one native mesh coherent. Neither the authorized seed,
          // the sampler digest, nor the positive/negative decision comes from this test adapter.
          return {
            ...original,
            tile,
            bank: {
              ...original.bank,
              positions: tile.geometry.positions,
              indices,
            },
          };
        });
      try {
        return await verify(candidate);
      } finally {
        worker.mockRestore();
      }
    });
  });
  return {
    count: () => rebuilt,
    restore: () => {
      gate.mockRestore();
    },
  };
}

/** @param tile - Freshly built native reference tile, with its *real* catalog/seed/sampler pin.
 * @param claim - Actual parcel proposed by the solver, in frame-local metres.
 * @returns Same arrays/counts/bounds except two already referenced parcel faces now coincide.
 * Every original point, including the port and every height sampled by a DEM, is unchanged:
 * a verifier inspecting only grid nodes, assigned dimensions or the seed cannot see the hole. */
export function eraseParcelTriangle(tile: TerrainTile, claim: PlanarReservation): TerrainTile {
  const { positions, indices } = tile.geometry,
    [minX, minZ] = claim.bounds.min,
    [maxX, maxZ] = claim.bounds.max;
  const inside: number[] = [];
  for (let i = 0; i < indices.length && inside.length < 2; i += 3) {
    const triangle = indices.subarray(i, i + 3);
    if (
      triangle.every((id) => {
        const x = positions[id * 3],
          z = positions[id * 3 + 2];
        return (
          x !== undefined && z !== undefined && x >= minX && x <= maxX && z >= minZ && z <= maxZ
        );
      })
    )
      inside.push(i);
  }
  const [lost, duplicate] = inside;
  if (lost === undefined || duplicate === undefined)
    throw new Error("Parcel did not contain two referenced support faces");
  const damaged = indices.slice();
  damaged.set(indices.subarray(duplicate, duplicate + 3), lost);
  expect(damaged).not.toEqual(indices);
  return { ...tile, geometry: { ...tile.geometry, indices: damaged } };
}

/** @param tile - Reference terrain under the fixed straight river edition, not a synthetic river.
 * @returns Same ground indices/pin, but one interior centre vertex raised to the surveyed waterline.
 * The two actual shoreline vertices determine that elevation; no provider height formula is called.
 * The change is internal, so overall mesh/range/counts and all protected parcel geometry persist. */
export function severChannelDepth(tile: TerrainTile): TerrainTile {
  const { positions, indices } = tile.geometry;
  let shore: number | undefined;
  const bed = new Set<number>();
  for (const id of indices) {
    const x = positions[id * 3],
      z = positions[id * 3 + 2],
      y = positions[id * 3 + 1];
    if (z !== 32 || y === undefined) continue;
    // This edition's declared longitudinal midpoint is (16,32); the banks lie 4 m to each side.
    // Both independent shoreline observations must agree before constructing the negative control.
    if (x === 12 || x === 20) {
      if (shore !== undefined) expect(y).toBe(shore);
      shore = y;
    }
    if (x === 16) bed.add(id);
  }
  if (shore === undefined || !bed.size)
    throw new Error("Missing centre and bank geometry for the negative control");
  const damaged = positions.slice();
  for (const id of bed) {
    expect(positions[id * 3 + 1]).toBeLessThan(shore);
    damaged[id * 3 + 1] = shore;
  }
  return { ...tile, geometry: { ...tile.geometry, positions: damaged } };
}

/** @param tile - Independently rebuilt native reference triangles under the current seeded edition.
 * @returns A 125-mm depression at a referenced vertex away from the centreline and outside the lot.
 * It tilts an affine triangle under a real road shoulder while leaving every road station, parcel
 * corner, river metric and overall relief intact. Checking only station contact would publish it. */
export function sinkRoadShoulder(tile: TerrainTile): TerrainTile {
  const { positions, indices } = tile.geometry,
    lateral = new Set<number>();
  let centreY: number | undefined;
  for (const i of indices) {
    if (positions[i * 3] !== 32) continue;
    const z = positions[i * 3 + 2];
    if (z === 32) centreY = positions[i * 3 + 1];
    else if (z === 36) lateral.add(i);
  }
  if (centreY === undefined || !lateral.size)
    throw new Error("Missing accepted departure and lateral grid node");
  const damaged = positions.slice();
  for (const i of lateral) {
    expect(positions[i * 3 + 1]).toBe(centreY);
    damaged[i * 3 + 1] = centreY - 0.125;
  }
  return { ...tile, geometry: { ...tile.geometry, positions: damaged } };
}
