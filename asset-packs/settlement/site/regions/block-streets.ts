import { collectorSection } from "./collector";
import { junctionNetwork } from "./junction-network";
import { frontierLane, type FrontierPort, type SiteFrontier } from "../frontier";
import type { Cell } from "../model";
import { needsAvenue, permitted } from "./avenue-reading";
import { installedBlockStreets } from "./connection-identity";
import {
  containsStation,
  fitsCollectorLane,
  regionIssue,
  type BlockStreets,
  type FrontageZone,
  type RegionContext,
  type StreetPlot,
} from "./contracts";

/** Stations, not metres. Two intervening foundations can share a street,
 * but a decorative stripe one station away does not create a second block. */
export const blockSeparation = 6;
const streetLimit = 2048;

/** @param zones - Already admitted half-open declarations.
 * @returns A shared capacity demand per volume, independent of declaration
 * order. This is NOT a new type or permission to merge two service counts:
 * the parcel solver still assigns distinct owners to the original groups. */
export function blockDomains(zones: readonly FrontageZone[]): FrontageZone[] {
  const domains = new Map<string, FrontageZone>();
  for (const z of [...zones].sort((a, b) => (a.id < b.id ? -1 : 1))) {
    const key = [...z.min, ...z.end].join(":");
    const old = domains.get(key);
    domains.set(
      key,
      old
        ? {
            ...old,
            ...(z.subdivide && { subdivide: true as const }),
            ...(z.collectorLane !== undefined && { collectorLane: z.collectorLane }),
            ...(z.transverseLane !== undefined && { transverseLane: z.transverseLane }),
            count: [old.count[0] + z.count[0], old.count[1] + z.count[1]],
          }
        : z,
    );
  }
  return [...domains.values()];
}

/** @param zones - Original, independently correlated regional demands.
 * @param routes - Bounded response after structural validation.
 * @returns Whether every requested collector was returned at the commissioned
 * width. A second use in the same exact volume can own the original demand,
 * even though the compact graph uses the first group key. No implied lanes. */
export function collectorAgreement(
  zones: readonly FrontageZone[] | undefined,
  routes: readonly BlockStreets[] | undefined,
): boolean {
  const active = routes?.filter((g) => g.collectorLane !== undefined || g.subdivide) ?? [];
  if (
    !zones?.some(
      (z) => z.collectorLane !== undefined || z.transverseLane !== undefined || z.subdivide,
    )
  )
    return !active.length;
  const groups = blockDomains(zones);
  if (groups.some((g) => g.transverseLane !== undefined && g.collectorLane === undefined))
    return false;
  const required = groups.filter((g) => g.collectorLane !== undefined || g.subdivide);
  return (
    required.length === active.length &&
    required.every((g) =>
      active.some(
        (r) =>
          r.zone === g.id &&
          r.subdivide === g.subdivide &&
          r.collectorLane === g.collectorLane &&
          r.transverseLane === g.transverseLane,
      ),
    )
  );
}

/** Validate the bounded wire form before iterating even a single span.
 * @param value - Untrusted JSON. @returns Structural evidence only. */
export function blockStreetShape(value: unknown): value is readonly BlockStreets[] {
  const positions = (list: unknown): list is number[] =>
    Array.isArray(list) &&
    list.length >= 2 &&
    list.length <= 64 &&
    list.every(
      (n: unknown, i) =>
        typeof n === "number" &&
        Number.isSafeInteger(n) &&
        Math.abs(n) <= 2 ** 30 &&
        (i === 0 || n - Number(list[i - 1]) >= blockSeparation),
    );
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.length <= 16 &&
    value.every((v: unknown) => {
      if (!v || typeof v !== "object") return false;
      const r = v as Partial<BlockStreets>;
      return (
        Object.keys(v).length ===
          4 +
            Number(r.collectorLane !== undefined) +
            Number(r.transverseLane !== undefined) +
            Number(r.subdivide !== undefined) &&
        (r.subdivide === undefined || Object.is(r.subdivide, true)) &&
        (r.transverseLane === undefined ||
          (r.collectorLane !== undefined && fitsCollectorLane(10, r.transverseLane))) &&
        (r.collectorLane === undefined || fitsCollectorLane(10, r.collectorLane)) &&
        typeof r.zone === "string" &&
        r.zone.length <= 32 &&
        typeof r.port === "string" &&
        r.port.length <= 128 &&
        positions(r.rows) &&
        positions(r.columns)
      );
    })
  );
}

interface RoadMap {
  readonly streets: Map<string, FrontierPort>;
  readonly clearance: Set<string>;
}

/** Reconstruct the street graph from arithmetic progress along the *actual*
 * road. A lateral street has its two ends on collectors or the incoming road;
 * every collector ties into at least two different lateral streets. No island,
 * blind end, long-distance ray march or hidden join across an excluded site. */
function trace(
  context: RegionContext,
  zone: FrontageZone,
  route: BlockStreets,
  map: RoadMap,
  plots?: readonly StreetPlot[],
): boolean {
  const { field } = context;
  const p = field.ports.find((r) => r.kind === "road" && r.id === route.port);
  const { rows, columns } = route;
  if (!p) return false;
  const axis = p.out[0] === 0 ? 1 : 0,
    cross = axis === 0 ? 1 : 0;
  if (
    route.collectorLane !== undefined &&
    !collectorSection(field.plan.cellSize, route.collectorLane, axis, rows)
  )
    return false;
  const first = rows[0],
    last = rows[rows.length - 1];
  const left = columns[0],
    right = columns[columns.length - 1];
  if (first === undefined || last === undefined || left === undefined || right === undefined)
    return false;
  // Region admission bounds the product to 16,384 stations. Check both axes
  // before using a potentially hostile last-first as a loop trip count.
  if (
    first < zone.min[axis] ||
    last >= zone.end[axis] ||
    left < zone.min[cross] ||
    right >= zone.end[cross] ||
    columns.some((c) => Math.abs(c - p.at[cross]) < p.swing + blockSeparation)
  )
    return false;
  // Claims remain cheap to bound before any port or section iteration.
  if (route.transverseLane !== undefined && !junctionNetwork(route, axis, field.plan.cellSize))
    return false;
  const stations = new Set<string>();
  const cut = Math.min(3, field.plan.cellSize * 0.8);
  const land = (along: number, across: number): Cell =>
    axis === 0 ? [along, across] : [across, along];
  const put = (x: number, z: number, pedestrianCrossing = false) => {
    const key = [x, z].join(":");
    if (stations.has(key)) return true;
    if (map.streets.size >= streetLimit || map.streets.has(key)) return false;
    // Preserve every hard negative and keep construction earthworks within
    // this box, including diagonal stencil neighbours on another page.
    for (let a = x - 1; a <= x + 1; ++a)
      for (let b = z - 1; b <= z + 1; ++b) {
        if (!permitted(context, zone, a, b)) return false;
        const raw = field.sample(a, b);
        if (
          raw.excluded ||
          raw.water ||
          raw.bridge ||
          !Number.isFinite(raw.y) ||
          Math.abs(raw.y - p.y) > cut ||
          (raw.road && (raw.port !== route.port || (!pedestrianCrossing && a === x && b === z)))
        )
          return false;
        if (!raw.road) map.clearance.add([a, b].join(":"));
      }
    // A transverse may cross the existing winding path but never grants
    // ownership of it. Its grade, dry halo and public port were checked too.
    if (pedestrianCrossing) return true;
    stations.add(key);
    map.streets.set(key, p);
    return true;
  };
  const rungs = new Set(rows);
  for (let i = first; i <= last; ++i) {
    const depth = (i - p.at[axis]) * p.out[axis];
    if (depth < 2) return false;
    const [lo, hi] = frontierLane(p, depth, field.plan.seed);
    for (let c = lo; c <= hi; ++c) {
      const at = land(i, c);
      if (!permitted(context, zone, ...at)) return false;
      const t = field.sample(...at);
      if (!t.road || t.port !== p.id || t.water || t.bridge || t.excluded || t.y !== p.y)
        return false;
    }
    for (const c of columns) if (!put(...land(i, c))) return false;
    if (!rungs.has(i)) continue;
    if (route.transverseLane !== undefined && i > first && i < last)
      for (let c = Math.max(lo, left); c <= Math.min(hi, right); c++)
        if (!put(...land(i, c), true)) return false;
    for (let c = Math.min(left, lo); c <= Math.max(hi, right); ++c)
      if ((c < lo || c > hi) && !put(...land(i, c))) return false;
  }
  // A block grid must really provide additional frontage in its own grant.
  // Even a real stock item on the old artery does not certify a branch.
  return (
    !plots ||
    plots.some(
      ({ front, port }) =>
        port === p.id && containsStation(zone, ...front) && stations.has(front.join(":")),
    )
  );
}

/** @param context - Verified, unpaved signed field.
 * @param zones - All independent original demands, not a proposal's claims.
 * @param routes - Bounded street receipts with no serialized grades or tiles.
 * @param plots - Required on readback; omitted only during a prospective solve.
 * @returns Verified pavement before building grading; map lookup is constant
 * time even after eviction or when the next request is a million cells away. */
export function readBlockStreets(
  context: RegionContext,
  zones: readonly FrontageZone[],
  routes: readonly BlockStreets[],
  plots?: readonly StreetPlot[],
): SiteFrontier | undefined {
  const { field, kit, grant } = context;
  if (
    !installedBlockStreets(kit, grant.catalog) ||
    field.growth ||
    regionIssue(context, zones) ||
    field.plan.avenue !== undefined ||
    field.plan.tributary !== undefined ||
    !blockStreetShape(routes)
  )
    return;
  const domains = new Map(blockDomains(zones).map((zone) => [zone.id, zone]));
  const map: RoadMap = { streets: new Map(), clearance: new Set() };
  for (const route of routes) {
    const zone = domains.get(route.zone);
    if (
      !zone ||
      zone.subdivide !== route.subdivide ||
      zone.collectorLane !== route.collectorLane ||
      zone.transverseLane !== route.transverseLane ||
      (!zone.subdivide && zone.collectorLane === undefined && !needsAvenue(field, zone)) ||
      !trace(context, zone, route, map, plots)
    )
      return;
    domains.delete(route.zone);
  }
  // Single-domain trial probes need not cover neighbouring requests yet.
  // Once owners are present the collector obligation is indivisible.
  if (plots && [...domains.values()].some((z) => z.collectorLane !== undefined || z.subdivide))
    return;
  return {
    ...field,
    plan: { ...field.plan, blockStreets: routes },
    sample(x, z) {
      const t = field.sample(x, z),
        key = [x, z].join(":");
      const owner = map.streets.get(key);
      if (owner) return { ...t, road: true, port: owner.id, y: owner.y, vegetation: 0, rock: 0 };
      return map.clearance.has(key) ? { ...t, vegetation: 0, rock: 0 } : t;
    },
  };
}
