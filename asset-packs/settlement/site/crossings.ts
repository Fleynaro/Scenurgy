import type { SpatialBudget } from "@scenurgy/spatial-solver";
import type { Cell, SitePlan, SiteRequest } from "./model";
import { address, cell, directions } from "./lattice";

/** @param path - A single observed boundary-to-boundary named water course.
 * @param n - Survey side. @param budget - Optional remaining placement probes.
 * @returns Bank labels relative to THIS river, not the combined global wet field.
 *
 * Removing a meander can leave small enclosed pockets. A different component number
 * is therefore insufficient to call a longitudinal boardwalk a crossing. Require
 * dry approaches on opposite outer banks; ignore isolated and ambiguous components.
 * Other rivers, lakes and docks must not split one bank into two for this test. */
export function riverBanks(path: readonly Cell[], n: number, budget?: SpatialBudget) {
  const blocked = new Uint8Array(n * n);
  const bank = new Uint8Array(n * n);
  const queue = new Uint16Array(n * n);
  const first = path[0],
    last = path.at(-1);
  if (!first || !last) return bank;
  const vertical = Math.abs(first[1] - last[1]) === n - 1;
  budget?.spend(path.length + 2 * n * n);
  for (const [x, z] of path) blocked[z * n + x] = 1;
  for (let start = 0; start < n * n; start++) {
    if (blocked[start]) continue;
    queue[0] = start;
    blocked[start] = 1;
    let sides = 0,
      tail = 1;
    for (let head = 0; head < tail; head++) {
      const [x, z] = cell(queue[head] ?? 0, n);
      const v = vertical ? x : z;
      if (!v) sides |= 1;
      if (v === n - 1) sides |= 2;
      for (const [dx, dz] of directions) {
        const j = address(x + dx, z + dz, n);
        if (j < 0 || blocked[j]) continue;
        blocked[j] = 1;
        queue[tail++] = j;
      }
    }
    if (sides === 1 || sides === 2) for (let i = 0; i < tail; i++) bank[queue[i] ?? 0] = sides;
  }
  return bank;
}

/** Reconstructed proof, not a solver hint or a new mutable bridge identity. */
export interface SiteRiverSpan {
  /** First dry support, wet deck in travel order, second dry support. */
  readonly stations: readonly Cell[];
  /** Actual member of this named river traversed by the wet deck. */
  readonly channel: Cell;
}

/** @param request - Validated named courses with one optional regional crossing each.
 * @param plan - Decoded terrain whose grade, tiles and channel topology are checked
 * separately by verifySite. @returns Measured spans, or no proof if any demand fails.
 *
 * Reconstruct straight runs FROM DRY ROAD ends rather than trusting a solver-chosen
 * axis, charging a water sample as a bridge, or accepting a road on another river. */
export function observeRiverSpans(
  request: SiteRequest,
  plan: SitePlan,
): ReadonlyMap<string, SiteRiverSpan> | undefined {
  const result = new Map<string, SiteRiverSpan>();
  const n = request.size;
  let ordinal = 0;
  for (const feature of request.features ?? []) {
    if (feature.kind !== "river") continue;
    const path = plan.rivers[ordinal++];
    if (!feature.crossing) continue;
    if (!path || !feature.allowedCells) return;
    const banks = riverBanks(path, n);
    const allowed = new Set(feature.allowedCells);
    const stream = new Set(path.map(([x, z]) => z * n + x));
    outer: for (const start of allowed) {
      const entry = plan.tiles[start];
      if (!entry?.road || entry.water || !banks[start]) continue;
      const [x, z] = cell(start, n);
      // Record only eastward and southward runs. Their reverse has identical evidence.
      for (const [dx, dz] of [
        [1, 0],
        [0, 1],
      ] as const) {
        let channel: Cell | undefined;
        const stations = [cell(start, n)];
        for (let k = 1; k < n; k++) {
          const index = address(x + k * dx, z + k * dz, n);
          const tile = plan.tiles[index];
          if (!tile?.road || !allowed.has(index)) break;
          stations.push(cell(index, n));
          if (!tile.water) {
            if (channel && banks[index] && banks[index] !== banks[start]) {
              result.set(feature.id, { stations, channel });
              break outer;
            }
            break;
          }
          if (!tile.bridge) break;
          if (stream.has(index)) channel = cell(index, n);
        }
      }
    }
    if (!result.has(feature.id)) return;
  }
  return result;
}
