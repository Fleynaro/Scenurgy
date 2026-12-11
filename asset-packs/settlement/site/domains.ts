import type { Cell, SiteRequest } from "./model";
import type { SiteBudget } from "./lattice";
import { requiresCover, type Paint } from "./terrain";

interface Interval {
  lo: number;
  hi: number;
}
interface Difference {
  source: Interval;
  target: Interval;
  /** The target coordinate must be at least this far beyond the source. */
  step: number;
}

type Rect = readonly [number, number, number, number];
/** Necessary coordinate bounds before generating terrain. These are only a relaxation.
 * A positive answer gives neither a route nor an occupancy witness.
 * @param request - One resolved offer per role, including any contact offsets.
 * @param paint - Checked hard fields in the common survey frame.
 * @param budget - Shared probe allowance, including failed passes.
 * @returns Conservative inclusive raw anchor bounds, or no domain for this assignment.
 */
export function stationDomains(
  request: SiteRequest,
  paint: readonly Paint[],
  budget: SiteBudget,
): ReadonlyMap<string, Rect> | undefined {
  const spans = new Map<string, { axes: [Interval, Interval]; slack: number }>();
  for (const item of request.items) {
    budget.spend();
    const [x, z, u, v] = item.region ?? [0, 0, request.size - 1, request.size - 1];
    // Every rotation contains its centre cell and the inscribed square.
    const radius = (Math.min(item.width, item.depth) - 1) / 2;
    if (item.pin) {
      const p = paint[item.pin[1] * request.size + item.pin[0]];
      if (!p || requiresCover(p) || (p.exclude ?? 0) > 0 || (p.road ?? 0) > 0) return;
      if (
        item.support === "water"
          ? p.water === 0 || (p.height ?? 0) * request.relief > 0
          : (p.water ?? 0) > 0
      )
        return;
    }
    // A joint is oriented later. Propagate continuous centre coordinates
    // with the full offset in either direction, never a guessed facing.
    const slack = (item.joint?.inset ?? 0) / request.cellSize;
    const interval = (lo: number, hi: number, pin?: number): Interval => ({
      lo: Math.max(lo + radius, pin ?? lo) - slack,
      hi: Math.min(hi - radius, pin ?? hi) + slack,
    });
    spans.set(item.id, {
      axes: [interval(x, u, item.pin?.[0]), interval(z, v, item.pin?.[1])],
      slack,
    });
  }
  const edges: Difference[] = [];
  for (const link of request.links) {
    budget.spend();
    const a = spans.get(link.from)?.axes,
      b = spans.get(link.to)?.axes;
    if (!a || !b) return;
    if (link.kind === "near") {
      // Manhattan proximity implies a symmetric limit on both projections.
      for (const axis of [0, 1] as const) {
        edges.push({ source: a[axis], target: b[axis], step: -link.distance });
        edges.push({ source: b[axis], target: a[axis], step: -link.distance });
      }
    } else if (link.kind === "west" || link.kind === "north") {
      const axis = link.kind === "west" ? 0 : 1;
      edges.push({ source: a[axis], target: b[axis], step: Math.max(1, link.distance) });
    }
    // Neither minimum Manhattan distance nor connectivity fixes an axis.
  }
  // Bellman–Ford on each axis, forward on lower bounds and backward on
  // upper bounds. A simple path has fewer edges than roles. Continued
  // tightening on the last pass requires a positive-weight cycle.
  // A simple path adds at most one rounded step per role at survey-coordinate scale.
  // Allow both interval endpoints that error before pruning; the final pose check
  // only needs the local roundoff of the two centres it actually measures.
  const eps = 2 * Number.EPSILON * (request.size + 1) * (spans.size + 1);
  for (let pass = 0; pass < spans.size && edges.length; pass++) {
    let changed = false;
    for (const { source, target, step } of edges) {
      budget.spend();
      if (source.lo + step > target.lo + eps) {
        target.lo = source.lo + step;
        changed = true;
      }
      if (target.hi - step < source.hi - eps) {
        source.hi = target.hi - step;
        changed = true;
      }
      if (source.lo > source.hi + eps || target.lo > target.hi + eps) return;
    }
    if (!changed) break;
    if (pass + 1 === spans.size) return;
  }
  const result = new Map<string, Rect>();
  for (const [id, { axes, slack }] of spans) {
    const bounds = ({ lo, hi }: Interval): Cell => [
      Math.max(0, Math.ceil(lo - slack - eps)),
      Math.min(request.size - 1, Math.floor(hi + slack + eps)),
    ];
    const [x, u] = bounds(axes[0]),
      [z, v] = bounds(axes[1]);
    if (x > u || z > v) return;
    result.set(id, [x, z, u, v]);
  }
  return result;
}
