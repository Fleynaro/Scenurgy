import { frontierLane, frontierSide, type FrontierPort, type SiteFrontier } from "../frontier";
import { directions } from "../lattice";
import type { Cell } from "../model";
import {
  containsStation,
  type FrontageZone,
  type RegionContext,
  type SignedAvenue,
} from "./contracts";
import { districtBlock } from "./plots";

/** Including both end stations. This is a finite street, not a dense array
 * between remote districts. At most 32 axial pages of pavement per proposal. */
export const avenueLimit = 32 * frontierSide;

/** @param zone - Previously admitted local district key.
 * @returns Distinct from any old road or river port; only one new street per zone. */
export const avenueId = (zone: string) => "avenue:" + zone;

/** A conservative certificate of need, not the constructive placement solver.
 * The original verifier allows only one building per block. An odd foundation
 * spans at most six stations (in practice five) and faces its landing from
 * (depth+1)/2 stations away. Count even geometrically impossible centres in
 * this superset; if it suffices we decline to exercise the extra licence.
 * @param field - Unmodified, verified boundary. @param zone - Admitted demand.
 * @returns Whether even this optimistic old capacity falls short. */
export function needsAvenue(field: SiteFrontier, zone: FrontageZone): boolean {
  const possible = new Set<string>();
  for (let z = zone.min[1]; z < zone.end[1]; z++)
    for (let x = zone.min[0]; x < zone.end[0]; x++) {
      const t = field.sample(x, z);
      if (!t.road || t.bridge || t.water || t.excluded || !t.port) continue;
      for (const [dx, dz] of directions)
        for (let d = 1; d <= (frontierSide - 1) / 2; d++) {
          const at: Cell = [x + dx * d, z + dz * d];
          if (containsStation(zone, ...at)) possible.add(districtBlock(at));
        }
      if (possible.size >= zone.count[0]) return false;
    }
  return true;
}

/** @param c - Signed station. @returns Sparse address, including both signs. */
const key = (c: Cell) => c.join(":");
/** @param a - First signed point. @param b - Second point.
 * @returns Manhattan distance. Only distance one shares an arm. */
const steps = (a: Cell, b: Cell) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);

/** @param context - Host grant. @param zone - Already validated area.
 * @param x - Signed column. @param z - Signed row.
 * @returns Permission outside the entire retained one-station halo. */
export function permitted(
  { grant, field }: RegionContext,
  zone: FrontageZone,
  x: number,
  z: number,
): boolean {
  const n = field.plan.size;
  return (
    containsStation(zone, x, z) &&
    containsStation(grant, x, z) &&
    (x < -1 || x > n || z < -1 || z > n) &&
    !grant.excluded.some((b) => containsStation(b, x, z))
  );
}

/** Both junctions must be connected through the old port *inside* the
 * authorized zone. Use the existing signed row semantics, not a shortcut
 * straight through a bend or across a forbidden intermediate station. */
function joined(context: RegionContext, zone: FrontageZone, p: FrontierPort, a: Cell, b: Cell) {
  const axis = p.out[0] === 0 ? 1 : 0;
  const depth = (at: Cell) => (at[axis] - p.at[axis]) * p.out[axis];
  const first = depth(a),
    end = depth(b);
  if (Math.min(first, end) < 1 || Math.abs(end - first) < 2) return false;
  for (let i = Math.min(first, end); i <= Math.max(first, end); i++) {
    const [lo, hi] = frontierLane(p, i, context.field.plan.seed);
    const along = p.at[axis] + i * p.out[axis];
    for (let c = lo; c <= hi; c++) {
      const x = axis === 0 ? along : c,
        z = axis === 0 ? c : along;
      if (!permitted(context, zone, x, z)) return false;
      const t = context.field.sample(x, z);
      if (!t.road || t.port !== p.id || t.y !== p.y || t.bridge || t.water || t.excluded)
        return false;
    }
  }
  return true;
}

/** Re-read independently from the original field. Search cost, predicted
 * capacity and a plausible array of signed addresses do not prove a street.
 * @param context - Unchanged original projection, never a paved overlay.
 * @param zone - Admitted zone with a certified deficit. @param route - Proposed link.
 * @returns New sparse field, or no result on even one unsupported station. */
export function readAvenue(
  context: RegionContext,
  zone: FrontageZone,
  route: SignedAvenue,
): SiteFrontier | undefined {
  const { field } = context;
  const port = field.ports.find((p) => p.id === route.port && p.kind === "road");
  const path = route.cells;
  const list = (v: unknown): boolean => Array.isArray(v);
  // Despite its static tuple type a transferred station may have extra
  // entries. Check before following or spreading the address.
  const pair = (v: readonly number[]) => list(v) && v.length === 2;
  if (
    !port ||
    Object.keys(route).length !== 3 ||
    !Object.hasOwn(route, "zone") ||
    !Object.hasOwn(route, "port") ||
    !Object.hasOwn(route, "cells") ||
    route.zone !== zone.id ||
    !list(path) ||
    path.length < 5 ||
    path.length > avenueLimit
  )
    return;
  const roads = new Set<string>(),
    shoulders = new Set<string>();
  const start = path[0],
    end = path.at(-1);
  // Check coordinates before following any derived address or distance.
  for (let i = 0; i < path.length; i++) {
    const at = path[i],
      previous = path[i - 1];
    if (
      !at ||
      !pair(at) ||
      !Number.isSafeInteger(at[0]) ||
      !Number.isSafeInteger(at[1]) ||
      !permitted(context, zone, ...at) ||
      (previous && steps(at, previous) !== 1)
    )
      return;
    const t = field.sample(...at);
    if (i === 0 || i === path.length - 1) {
      if (!t.road || t.port !== port.id || t.y !== port.y || t.water || t.bridge || t.excluded)
        return;
    } else {
      if (t.road || t.port || roads.has(key(at))) return;
      roads.add(key(at));
    }
  }
  if (!start || !end || !joined(context, zone, port, start, end)) return;
  // Every new station is dry and has precisely two road neighbours,
  // excluding accidental chords or contact with another old route.
  const cut = Math.min(3, field.plan.cellSize * 0.8);
  for (let i = 1; i < path.length - 1; i++) {
    const at = path[i];
    if (!at) return;
    let degree = 0;
    for (let u = -1; u <= 1; u++)
      for (let v = -1; v <= 1; v++) {
        const x = at[0] + u,
          z = at[1] + v;
        if (!permitted(context, zone, x, z)) return;
        const t = field.sample(x, z);
        if (
          t.excluded ||
          t.bridge ||
          t.water ||
          !Number.isFinite(t.y) ||
          Math.abs(t.y - port.y) > cut
        )
          return;
        const address = key([x, z]);
        if (t.road && t.port !== port.id) return;
        if (t.road || roads.has(address)) {
          if (Math.abs(u) + Math.abs(v) === 1) degree++;
        } else shoulders.add(address);
      }
    if (degree !== 2) return;
  }
  // A pair of longitudinal neighbours must already exist at each
  // junction. Otherwise the approach merely lengthens an orphan spur.
  for (const at of [start, end]) {
    let old = 0;
    for (const [dx, dz] of directions)
      if (field.sample(at[0] + dx, at[1] + dz).port === port.id) old++;
    if (old < 2) return;
  }
  const id = avenueId(zone.id);
  return {
    ...field,
    sample(x, z) {
      const t = field.sample(x, z),
        address = key([x, z]);
      if (roads.has(address))
        return { ...t, road: true, port: id, y: port.y, vegetation: 0, rock: 0 };
      if (shoulders.has(address)) return { ...t, vegetation: 0, rock: 0 };
      return t;
    },
  };
}
