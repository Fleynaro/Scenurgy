import type { SpatialWork } from "@scenurgy/spatial-solver";
import { address, cell, directions } from "./lattice";
import type { Tile } from "./terrain";

/** A failed lower envelope on one exact, detached route graph. */
export interface DryGradeConflict {
  /** The fixed low station whose envelope would have to rise. */
  readonly low: number;
  /** Propagated minimum height at every active station, in metres. */
  readonly floor: Float64Array;
}

/** @param failed - Lower envelope from the fully joined provisional graph.
 * @param tiles - Original graph at the point of failure, before any rollback.
 * @param locked - Exact authored heights and measured support/landing datums.
 * @param size - Survey side in stations.
 * @param rise - Maximum permissible rise per dry link in metres.
 * @param work - Retry-local share of the same charged spatial allowance.
 * @returns Actual adjacent road stations between two incompatible fixed
 * datums, or undefined when a conservative cut cannot be proved.
 */
export function dryGradeChain(
  { low, floor }: DryGradeConflict,
  tiles: readonly Tile[],
  locked: Float64Array,
  size: number,
  rise: number,
  work: SpatialWork,
): number[] | undefined {
  if (!(rise > 0)) return;
  const from = locked[low] ?? NaN;
  const chain = [low];
  // Only follow increasing lower bounds on actual dry links. Positive rise
  // prevents cycles, even where several routes share the same high datum.
  for (let i = low; chain.length <= tiles.length; ) {
    work.spend(1 + directions.length);
    const datum = locked[i] ?? NaN;
    const edges = chain.length - 1;
    // The verifier tolerates 1e-7 m at each edge and at each exact height.
    // Leave extra slack for these allowances and binary64 path accumulation.
    if (datum - from > edges * rise + (edges + 2) * 4e-7) return chain;
    const [x, z] = cell(i, size);
    const current = floor[i] ?? NaN;
    let next = -1,
      highest = -Infinity;
    for (const [dx, dz] of directions) {
      const j = address(x + dx, z + dz, size);
      const height = floor[j] ?? NaN;
      if (
        tiles[j]?.road &&
        !tiles[j].water &&
        height > current &&
        height + 1e-9 >= current + rise &&
        height > highest
      ) {
        next = j;
        highest = height;
      }
    }
    // The propagation values guide discovery, but do not themselves prove a
    // contradiction. Only an actual path between the two datums can do that.
    if (next < 0) return;
    i = next;
    chain.push(i);
  }
  return undefined;
}
