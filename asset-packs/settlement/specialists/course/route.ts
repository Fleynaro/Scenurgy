import type { SpatialWork } from "@scenurgy/spatial-solver";
import type { SitePlan, SiteRequest } from "../../site/model";
import { address, cell, directions } from "../../site/lattice";
import { observeRiverSpans } from "../../site/crossings";
import { ensure } from "../site/survey";
import type { CoursePassage } from "./source";

/** @param plan - Committed, measured occupancy. @param role - Explicit endpoint.
 * @returns Dry station at the outside of the *rotated* reservation, not its centre. */
function approach(plan: SitePlan, role: string) {
  const item = plan.placed.find((p) => p.id === role);
  ensure(item?.entrance, "RejectedAssignment");
  const [dx, dz] = directions[item.turn],
    d = (item.depth + 1) / 2;
  const at = address(item.at[0] + d * dx, item.at[1] + d * dz, plan.size);
  const tile = plan.tiles[at];
  ensure(tile?.road && !tile.water && !tile.excluded, "RejectedAssignment");
  return at;
}

/** @param plan - Single-level survey. @param start - Exact access station.
 * @param target - The ONLY lane station this approach may touch.
 * @param forbidden - Other terminal, slice and opposite approach.
 * @param probes - Optional audit of actual neighbour probes in detached candidates.
 * @returns Simple dry prefix or no such route under this allocation. */
function leg(
  plan: SitePlan,
  start: number,
  target: number,
  forbidden: ReadonlySet<number>,
  probes?: SpatialWork,
) {
  if (start !== target && forbidden.has(start)) return;
  const queue = [start],
    prior = new Map([[start, start]]);
  for (const i of queue) {
    if (i === target) {
      const reversed = [i];
      for (let p = i; p !== start; ) {
        const next = prior.get(p);
        ensure(next !== undefined);
        reversed.push(next);
        p = next;
      }
      return reversed.reverse();
    }
    probes?.spend(directions.length);
    const [x, z] = cell(i, plan.size);
    for (const [dx, dz] of directions) {
      const k = address(x + dx, z + dz, plan.size);
      if (prior.has(k) || (k !== target && forbidden.has(k))) continue;
      const t = plan.tiles[k];
      if (!t?.road || t.water || t.excluded) continue;
      queue.push(k);
      prior.set(k, i);
    }
  }
  return undefined;
}

/** @param goal - Declared consecutive service. @param slice - Actual ordered stations.
 * @param request - Original placement obligations. @param plan - Verified output.
 * @param probes - Optional audit only. The delivery reserves its full four-leg bound before searching.
 * @returns A simple physical walk through this exact slice, with no loop to a
 * convenient bypass. Both greedy orders are tried; negative search is NOT a proof
 * of infeasibility. Wet approaches, multiple decks and stacked surfaces need a
 * richer level/crossing grammar and are deliberately not inferred. */
export function itinerary(
  goal: CoursePassage,
  slice: readonly number[],
  request: SiteRequest,
  plan: SitePlan,
  probes?: SpatialWork,
) {
  const a = approach(plan, goal.from),
    b = approach(plan, goal.to);
  const start = slice[0],
    end = slice.at(-1);
  ensure(
    start !== undefined && end !== undefined && a !== b && a !== end && b !== start,
    "RejectedAssignment",
  );
  const covered = new Set<number>();
  if (goal.crossing !== undefined) {
    const span = observeRiverSpans(request, plan)?.get(goal.crossing);
    ensure(span?.routes, "RejectedAssignment");
    const deck = span.stations.map((c) => address(...c, plan.size));
    const lo = deck[0],
      hi = deck.at(-1);
    ensure(lo !== undefined && hi !== undefined);
    const first = slice.indexOf(lo),
      last = slice.indexOf(hi);
    ensure(
      first >= 0 &&
        last >= 0 &&
        deck.every((i, d) => slice[first + Math.sign(last - first) * d] === i),
      "RejectedAssignment",
    );
    for (const i of deck) covered.add(i);
  }
  for (const i of slice) {
    const t = plan.tiles[i];
    ensure(t?.road && !t.excluded && t.water === t.bridge, "RejectedAssignment");
    ensure(!t.water || covered.has(i));
  }
  const join = (x: number, y: number, u: number, v: number) => {
    const occupied = new Set(slice);
    occupied.add(y);
    const first = leg(plan, x, u, occupied, probes);
    if (!first) return;
    occupied.delete(y);
    for (const k of first) occupied.add(k);
    const second = leg(plan, y, v, occupied, probes);
    if (second) return [first, second] as const;
    return undefined;
  };
  // A terminal strictly inside the lane cannot also be a disjoint endpoint.
  ensure(
    (a === start || !slice.includes(a)) && (b === end || !slice.includes(b)),
    "RejectedAssignment",
  );
  const left = join(a, b, start, end),
    right = left ? undefined : join(b, a, end, start);
  const prefix = left?.[0] ?? right?.[1],
    suffix = left?.[1] ?? right?.[0];
  ensure(prefix && suffix, "SearchExhausted");
  const route = [...prefix.slice(0, -1), ...slice, ...suffix.slice(0, -1).reverse()];
  ensure(new Set(route).size === route.length);
  return { route, offset: prefix.length - 1 };
}
