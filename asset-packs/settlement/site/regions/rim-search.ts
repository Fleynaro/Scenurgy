import { frontierLane, type FrontierPort } from "../frontier";
import type { Cell } from "../model";
import { permitted } from "./avenue-reading";
import type { BlockStreets, FrontageZone, RegionContext } from "./contracts";
import { fitsRim } from "./urban-rim";

/** @param context - Original signed field, before proposal grading.
 * @param zone - Admitted demand; all service groups share its exact shape.
 * @param port - Existing, immutable public road and grade.
 * @param grid - Candidate streets chosen by the ordinary spacing policy.
 * @returns At most one two-ended usable span per collector. A river,
 * excluded rock, steep cut or the cadastral edge can shorten each span
 * independently. No cul-de-sac may masquerade as a connected street.
 *
 * Scan each candidate row outwards from the existing (possibly winding)
 * public road, stopping at the first unavailable shoulder. A column must be
 * continuously usable between its contacts, including every intervening
 * rung. Keep the longest interval, breaking ties by signed coordinate.
 * This is a proposal, not an assertion of infeasibility or authorization:
 * the reader separately retraces all joins against the original survey. */
export function clipCollectors(
  context: RegionContext,
  zone: FrontageZone,
  port: FrontierPort,
  grid: BlockStreets,
): BlockStreets | undefined {
  const { rows, columns } = grid;
  const first = rows[0],
    last = rows.at(-1);
  if (first === undefined || last === undefined) return;
  // Never abbreviate a hard motor profile. The previous full-width section,
  // crossed clearances and all landing checks still have to pass as a unit.
  if (grid.collectorLane !== undefined)
    return { ...grid, spans: columns.map(() => [first, last] as const) };
  const { field } = context,
    axis = port.out[0] === 0 ? 1 : 0,
    cross = axis === 0 ? 1 : 0;
  const stride = zone.end[cross] - zone.min[cross];
  const limit = Math.min(3, field.plan.cellSize * 0.8);
  // A compact tri-state survey is independent of distance to the origin.
  // 0 = unseen, 1 = no dry authority, 2 = dry land, 3 = original artery.
  // The complete validated rectangle is at most 16,384 stations in total.
  const states = new Uint8Array(stride * (zone.end[axis] - zone.min[axis]));
  const status = (i: number, c: number): number => {
    if (i < zone.min[axis] || i >= zone.end[axis] || c < zone.min[cross] || c >= zone.end[cross])
      return 1;
    const k = (i - zone.min[axis]) * stride + c - zone.min[cross];
    const prior = states[k];
    if (prior) return prior;
    const x = axis === 0 ? i : c,
      z = axis === 0 ? c : i;
    if (!permitted(context, zone, x, z) || !fitsRim(zone.outline, x, z)) return (states[k] = 1);
    const sample = field.sample(x, z);
    if (
      sample.water ||
      sample.excluded ||
      sample.bridge ||
      !Number.isFinite(sample.y) ||
      Math.abs(sample.y - port.y) > limit
    )
      return (states[k] = 1);
    return (states[k] = sample.road ? (sample.port === port.id && sample.y === port.y ? 3 : 1) : 2);
  };
  const dry = (i: number, c: number) => {
    if (status(i, c) !== 2) return false;
    for (let a = i - 1; a <= i + 1; a++)
      for (let b = c - 1; b <= c + 1; b++) if (status(a, b) === 1) return false;
    return true;
  };
  const reachable = new Map<number, Cell>();
  for (const i of rows) {
    const depth = (i - port.at[axis]) * port.out[axis];
    if (depth < 2) continue;
    const [lo, hi] = frontierLane(port, depth, field.plan.seed);
    let usable = true;
    for (let c = lo; c <= hi; c++) if (status(i, c) !== 3) usable = false;
    if (!usable) continue;
    let l = lo,
      r = hi;
    while (dry(i, l - 1)) --l;
    while (dry(i, r + 1)) ++r;
    if (l < lo || r > hi) reachable.set(i, [l, r]);
  }
  const retained: number[] = [],
    spans: Cell[] = [];
  for (const c of columns) {
    let start: number | undefined, best: Cell | undefined;
    for (let i = first; i <= last; i++) {
      const reach = reachable.get(i);
      if (!dry(i, c) || (reach && (c < reach[0] || c > reach[1]))) {
        start = undefined;
        continue;
      }
      if (!reach) continue;
      if (start === undefined) {
        start = i;
        continue;
      }
      if (!best || i - start > best[1] - best[0]) best = [start, i];
    }
    if (best) {
      retained.push(c);
      spans.push(best);
    }
  }
  if (retained.length < 2) return;
  const lateral = rows.filter((i) => reachable.has(i) && spans.some(([a, b]) => a <= i && i <= b));
  if (lateral.length < 2) return;
  return { ...grid, rows: lateral, columns: retained, spans };
}
