import type { SpatialBudget } from "@scenurgy/spatial-solver";
import { address, cell, directions, noise } from "./lattice";

export interface ChannelGuide {
  readonly candidates: readonly number[];
  readonly scope: ReadonlySet<number>;
  readonly lane: number;
}

/** @param size - Square survey side (at most 48). @param dry - Actual hard dry stations.
 * @param prior - Earlier rivers this course cannot intersect. @param anchors - Pinned
 * contacts; receives at most one additional waypoint per not-yet-covered demand.
 * @param guides - Two or more independently scoped hints on this one watercourse.
 * @param budget - Shared search cost, including rejected trials and dense mask visits.
 * @returns Whether this trial can propose mutually reachable waypoints.
 *
 * A broad through-region may straddle several isolated channels. Drawing a point
 * before considering the narrow bridge domains makes the chance of a real route
 * vanish as the region widens. Intersect components, not the shapes: two reaches
 * can be many stations apart. This is only a relaxation. The subsequent channel
 * must still thread the stops without revisiting itself and reach both boundaries. */
export function guideChannel(
  size: number,
  dry: Uint8Array,
  prior: Uint8Array,
  anchors: number[],
  guides: readonly ChannelGuide[],
  budget: SpatialBudget,
) {
  const count = size * size;
  budget.spend(5 * count + anchors.length);
  const labels = new Uint16Array(count);
  const queue = new Uint16Array(count);
  let serial = 0;
  for (let i = 0; i < count; i++) {
    if (dry[i] || prior[i] || labels[i]) continue;
    labels[i] = ++serial;
    queue[0] = i;
    let tail = 1;
    for (let head = 0; head < tail; head++) {
      const [x, z] = cell(queue[head] ?? i, size);
      for (const [dx, dz] of directions) {
        const j = address(x + dx, z + dz, size);
        if (j < 0 || dry[j] || prior[j] || labels[j]) continue;
        labels[j] = serial;
        queue[tail++] = j;
      }
    }
  }
  let chosen: number | undefined;
  for (const i of anchors) {
    const id = labels[i];
    if (!id || (chosen !== undefined && chosen !== id)) return false;
    chosen = id;
  }
  // One byte per water component, not a Cartesian product of polygon masks.
  // Increment at most once per component per guide, even with repeated samples.
  const visits = new Uint8Array(serial + 1);
  for (const [k, { candidates }] of guides.entries()) {
    budget.spend(candidates.length);
    for (const i of candidates) {
      const id = labels[i];
      if (id && visits[id] === k) visits[id] = k + 1;
    }
  }
  for (const { scope, candidates, lane } of guides) {
    budget.spend(anchors.length);
    if (anchors.some((i) => scope.has(i))) continue;
    budget.spend(candidates.length);
    const legal = candidates.filter((i) => {
      const id = labels[i];
      return id && visits[id] === guides.length && (chosen === undefined || id === chosen);
    });
    const pick = legal[Math.floor(noise(lane) * legal.length)];
    if (pick === undefined) return false;
    anchors.push(pick);
    chosen = labels[pick];
  }
  return true;
}
