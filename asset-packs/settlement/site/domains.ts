import { demandedLandings } from "./landings";
import {
  type SpatialBudget,
  propagateBounds,
  gridComponents,
  type Difference,
  type Interval,
} from "@scenurgy/spatial-solver";
import { admitsInset, phaseFraction } from "./interior-phase";
import type { SiteStockRegistry } from "../builders/site/stock";
import { requiredAccessTurn } from "./contact";
import { admitsCentre, centreBounds } from "./centres";
import { address, directions } from "./lattice";
import type { Cell, SiteRequest } from "./model";
import { requiresCover, type Paint } from "./terrain";

type Rect = readonly [number, number, number, number];
/** Necessary coordinate bounds before generating terrain. These are only a relaxation.
 * A positive answer gives neither a route nor an occupancy witness.
 * @param request - One resolved offer per role, including any contact offsets.
 * @param paint - Checked hard fields in the common survey frame.
 * @param budget - Shared probe allowance, including failed passes.
 * @param stock - Exact service contact capabilities for loose furniture.
 * @returns Conservative inclusive raw anchor bounds, or no domain for this assignment.
 */
export function stationDomains(
  request: SiteRequest,
  paint: readonly Paint[],
  budget: SpatialBudget,
  stock?: SiteStockRegistry,
): ReadonlyMap<string, Rect> | undefined {
  const spans = new Map<
    string,
    { axes: [Interval, Interval, Interval, Interval]; slack: number }
  >();
  for (const item of request.items) {
    budget.spend();
    const [x, z, u, v] = item.region ?? [0, 0, request.size - 1, request.size - 1];
    // Without a facing pin, only the inscribed square is common to every turn.
    // Hosted stock uses the measured floor envelope, not a full terrain pad.
    const turn = item.bay ? undefined : requiredAccessTurn(item);
    const radius = (Math.min(item.width, item.depth) - 1) / 2,
      hx = turn === undefined ? radius : ((turn % 2 ? item.depth : item.width) - 1) / 2,
      hz = turn === undefined ? radius : ((turn % 2 ? item.width : item.depth) - 1) / 2;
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
    const slack = admitsInset(item, stock)
      ? phaseFraction
      : (item.joint?.inset ?? 0) / request.cellSize;
    const [cx, cz, cu, cv] = item.centreMask
      ? centreBounds(item.centreMask, request.size)
      : [x, z, u, v];
    const interval = (
      lo: number,
      hi: number,
      first: number,
      last: number,
      pin?: number,
    ): Interval => ({
      lo: Math.max(lo, first, pin ?? lo) - slack,
      hi: Math.min(hi, last, pin ?? hi) + slack,
    });
    const col = interval(x + hx, u - hx, cx, cu, item.pin?.[0]),
      row = interval(z + hz, v - hz, cz, cv, item.pin?.[1]);
    // |dx| + |dz| = max(|dx + dz|, |dx - dz|). Propagating both diagonals
    // detects disjoint diamonds even when X and Z separately overlap. Continuous
    // bounds include inset uncertainty and remain conservative for rotations.
    spans.set(item.id, {
      axes: [
        col,
        row,
        { lo: col.lo + row.lo, hi: col.hi + row.hi },
        { lo: col.lo - row.hi, hi: col.hi - row.lo },
      ],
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
      for (const axis of [0, 1, 2, 3] as const) {
        edges.push({ source: a[axis], target: b[axis], step: -link.distance });
        edges.push({ source: b[axis], target: a[axis], step: -link.distance });
      }
    } else if (link.kind === "west" || link.kind === "north") {
      const axis = link.kind === "west" ? 0 : 1;
      edges.push({ source: a[axis], target: b[axis], step: Math.max(1, link.distance) });
    }
    // Neither minimum Manhattan distance nor connectivity fixes an axis.
  }
  // A simple path adds at most one rounded step per role at survey-coordinate scale.
  // Allow both interval endpoints that error before pruning; the final pose check
  // only needs the local roundoff of the two centres it actually measures.
  const eps = 4 * Number.EPSILON * (request.size + 1) * (spans.size + 1);
  if (!propagateBounds(edges, eps, budget)) return;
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
  return canConnect(request, paint, result, budget) ? result : undefined;
}

/** Every legal route joins two outward ports through cardinal stations, including
 * all wet stations under a span. A flood through every possible road station is a
 * necessary condition only: the actual route must still respect straight bearings,
 * grades, occupancy and any later terrain choices. Unknown cells stay open.
 * @param request - Jointly selected providers and directed connection requirements.
 * @param paint - Immutable author marks. @param bounds - Conservative centre regions.
 * @param budget - Work charged even for branches rejected by the flood fill.
 * @returns Whether all route endpoints can still share a component with their peers. */
function canConnect(
  request: SiteRequest,
  paint: readonly Paint[],
  bounds: ReadonlyMap<string, Rect>,
  budget: SpatialBudget,
): boolean {
  const links = request.links.filter((link) => link.kind === "connect");
  if (!links.length) return true;
  budget.spend(paint.length + request.samples.length);
  const open = paint.map((p) => !p.exclude && !requiresCover(p));
  // Only an explicit no-road mark is an immutable cut. The occupied-site
  // adapter also writes temporary road=0 locks (e.g. when observing without
  // construction authority). Leave those to the downstream route check.
  let needsPorts = false;
  for (const mark of request.samples) {
    if (mark.layer !== "road" || mark.value !== 0) continue;
    const [x, z] = mark.at;
    open[z * request.size + x] = false;
    needsPorts = true;
  }
  if (open.every(Boolean)) return true;
  const size = request.size;
  const labels = gridComponents({ width: size, height: size }, open, budget);
  const participants = new Set(links.flatMap((l) => [l.from, l.to]));
  const options = new Map<string, Set<number>>();
  const rearOptions = new Map<string, Set<number>>();
  const demanded = demandedLandings(links);
  for (const item of request.items) {
    if (!participants.has(item.id)) continue;
    const range = bounds.get(item.id);
    if (!range) return false;
    const [x, z, u, v] = range;
    const pool = new Set<number>();
    const rear = demanded.rear.has(item.id) ? new Set<number>() : undefined;
    const permitted = item.allowedCells && new Set(item.allowedCells);
    // Stock rotates with its front. For odd depth D, the body extends (D-1)/2
    // cells along that axis; its road port is one station farther, even when
    // the front points along the survey X axis. Masks constrain the body only.
    const reach = (item.depth + 1) / 2,
      turn = requiredAccessTurn(item),
      approaches = turn === undefined ? directions : [directions[turn]];
    budget.spend((u - x + 1) * (v - z + 1) + (permitted?.size ?? 0));
    for (let b = z; b <= v; b++)
      for (let a = x; a <= u; a++) {
        const i = b * size + a;
        if ((permitted && !permitted.has(i)) || !admitsCentre(item.centreMask, i)) continue;
        if (!needsPorts && turn === undefined) {
          // With only shared obstacles the whole footprint touches its port
          // inside one component. One centre lookup then covers every facing.
          const component = labels[i];
          if (component) {
            pool.add(component);
            rear?.add(component);
          }
          continue;
        }
        const p = paint[i];
        if (!p || p.exclude || requiresCover(p) || (p.road ?? 0) > 0) continue;
        budget.spend(approaches.length * (rear ? 2 : 1));
        for (const [dx, dz] of approaches) {
          const port = address(a + dx * reach, b + dz * reach, size);
          const component = labels[port];
          if (component) pool.add(component);
          if (rear) {
            const other = labels[address(a - dx * reach, b - dz * reach, size)];
            if (other) rear.add(other);
          }
        }
      }
    if ((!pool.size && demanded.front.has(item.id)) || (rear && !rear.size)) return false;
    if (rear) rearOptions.set(item.id, rear);
    options.set(item.id, pool);
  }
  for (const { from, to, terminals } of links) {
    const left = (terminals?.[0] === "rear" ? rearOptions : options).get(from),
      right = (terminals?.[1] === "rear" ? rearOptions : options).get(to);
    if (!left || !right) return false;
    budget.spend(left.size);
    if (![...left].some((n) => right.has(n))) return false;
  }
  return true;
}
