import { frontierSide as side, type SiteFrontier } from "../../site/frontier";
import { address } from "../../site/lattice";
import type { Cell, SitePlan } from "../../site/model";
import { avenueId, avenueLimit } from "../../site/regions/contracts";

/** @param plan - Independently verified complete assignment.
 * @param a - Measured station port. @param b - Its neighbour's port.
 * @returns Whether these roads belong to the same issued dry approach.
 * A direction change can keep the same port. At an actual junction the
 * two IDs are different and both half-arms are still obligatory. Never
 * join unrelated old routes or road and river IDs by adjacency alone. */
export function dryConnection(plan: SitePlan, a?: string, b?: string): boolean {
  if (!a || !b) return false;
  if (!plan.avenue)
    return (
      a === b &&
      (!!plan.feeders?.some((f) => f.port === a) || !!plan.blockStreets?.some((g) => g.port === a))
    );
  const old = plan.avenue.port,
    next = avenueId(plan.avenue.zone);
  return (a === old || a === next) && (b === old || b === next);
}

/** @param field - Admitted route and signed sampler. @param block - Page to
 * be cooked. @returns Which additional arm directions serve real parcel
 * landings, or no result for a mismatched projection. Check route membership
 * independently of the geometry and of the block sampler, including the
 * one-station collar. A stale page cannot shrink its obligations by omitting
 * a road station. Work is bounded by the 256 step recipe, not the distance
 * between the measured district and the original boundary. */
export function avenueLandings(field: SiteFrontier, block: Cell) {
  const { plan } = field,
    next = plan.avenue;
  if (!plan.districts) return;
  const x0 = block[0] * side,
    z0 = block[1] * side;
  if (next) {
    const port = field.ports.find((p) => p.id === next.port && p.kind === "road");
    if (!port || next.cells.length < 5 || next.cells.length > avenueLimit) return;
    const branch = avenueId(next.zone);
    for (const [i, [x, z]] of next.cells.entries()) {
      if (x < x0 - 1 || x > x0 + side || z < z0 - 1 || z > z0 + side) continue;
      const station = field.sample(x, z);
      const expected = i === 0 || i === next.cells.length - 1 ? port.id : branch;
      if (
        !station.road ||
        station.port !== expected ||
        station.water ||
        station.bridge ||
        station.y !== port.y
      )
        return;
    }
  }
  const fronts = new Map<number, number[]>();
  for (const plot of plan.districts) {
    if (!dryConnection(plan, plot.port, plot.port)) continue;
    const [x, z] = plot.front,
      k = address(x - x0, z - z0, side);
    if (k < 0) continue;
    const t = field.sample(x, z);
    if (!t.road || t.port !== plot.port || t.y !== plot.item.y) return;
    const turns = fronts.get(k) ?? [];
    turns.push((plot.item.turn + 2) % 4);
    fronts.set(k, turns);
  }
  return fronts;
}
