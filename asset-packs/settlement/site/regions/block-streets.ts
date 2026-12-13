import { dryArm, sameBank, validBank } from "./collector-banks";
import { validPublicLead, sameLead } from "./public-lead";
import { leadBearing } from "./lead-bearing";
import { fitsPromenadeWalk, promenadeFrame, samePromenade } from "./promenade";
import { traceCrossLinks } from "./cross-link";
import { tracePromenade } from "./promenade-network";
import { fitsRim } from "./urban-rim";
import { collectorSection } from "./collector";
import { junctionNetwork } from "./junction-network";
import { frontierLane, type FrontierPort, type SiteFrontier } from "../frontier";
import type { Cell } from "../model";
import { needsAvenue, permitted } from "./avenue-reading";
import { installedBlockStreets, installedUrbanBearing } from "./connection-identity";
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
            ...(z.walkWidth !== undefined && { walkWidth: z.walkWidth }),
            ...(z.publicLead && { publicLead: z.publicLead }),
            ...(z.crossLink && { crossLink: z.crossLink }),
            ...(z.promenade && { promenade: z.promenade }),
            ...(z.outline && { outline: z.outline }),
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
  const active =
    routes?.filter(
      (g) => g.collectorLane !== undefined || g.subdivide || g.spans || g.publicLead || g.promenade,
    ) ?? [];
  if (
    !zones?.some(
      (z) =>
        z.collectorLane !== undefined ||
        z.transverseLane !== undefined ||
        z.subdivide ||
        z.outline ||
        z.publicLead !== undefined ||
        z.walkWidth !== undefined ||
        z.promenade,
    )
  )
    return !active.length;
  const groups = blockDomains(zones);
  if (groups.some((g) => g.walkWidth !== undefined && !g.promenade)) return false;
  if (groups.some((g) => g.transverseLane !== undefined && g.collectorLane === undefined))
    return false;
  const required = groups.filter(
    (g) => g.collectorLane !== undefined || g.subdivide || g.outline || g.promenade,
  );
  return (
    required.length === active.length &&
    required.every((g) =>
      active.some(
        (r) =>
          r.zone === g.id &&
          !!r.spans === (!!g.outline && !g.promenade) &&
          sameLead(r.publicLead, g.publicLead) &&
          sameBank(r.bank, g.bank) &&
          sameLead(r.crossLink, g.crossLink) &&
          samePromenade(r.promenade, g.promenade) &&
          r.walkWidth === g.walkWidth &&
          r.subdivide === g.subdivide &&
          r.collectorLane === g.collectorLane &&
          r.transverseLane === g.transverseLane,
      ),
    )
  );
}

/** Validate the bounded wire form before iterating even a single span.
 * @param value - Untrusted JSON.
 * @param bearing - Locally allowed station ratios. @returns Structural evidence only. */
export function blockStreetShape(
  value: unknown,
  bearing = false,
): value is readonly BlockStreets[] {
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
      const diagonal = promenadeFrame(r.promenade, bearing);
      return (
        Object.keys(v).length ===
          4 +
            Number(r.collectorLane !== undefined) +
            Number(r.transverseLane !== undefined) +
            Number(r.subdivide !== undefined) +
            Number(r.publicLead !== undefined) +
            Number(r.bank !== undefined) +
            Number(r.crossLink !== undefined) +
            Number(r.promenade !== undefined) +
            Number(r.walkWidth !== undefined) +
            Number(r.spans !== undefined) &&
        (r.subdivide === undefined || Object.is(r.subdivide, true)) &&
        (r.transverseLane === undefined ||
          (r.collectorLane !== undefined && fitsCollectorLane(10, r.transverseLane))) &&
        (r.collectorLane === undefined || fitsCollectorLane(10, r.collectorLane)) &&
        typeof r.zone === "string" &&
        r.zone.length <= 32 &&
        typeof r.port === "string" &&
        r.port.length <= 128 &&
        positions(r.rows) &&
        positions(r.columns) &&
        (r.publicLead === undefined || validPublicLead(r.publicLead)) &&
        (r.bank === undefined ||
          (validBank(r.bank) && r.transverseLane !== undefined && r.subdivide === true)) &&
        (r.crossLink === undefined ||
          (r.publicLead !== undefined &&
            r.promenade !== undefined &&
            r.walkWidth !== undefined &&
            validPublicLead(r.crossLink))) &&
        (r.walkWidth === undefined || fitsPromenadeWalk(r.promenade, 10, r.walkWidth, bearing)) &&
        (r.promenade === undefined ||
          (!!diagonal &&
            r.spans === undefined &&
            r.collectorLane === undefined &&
            (r.subdivide === undefined || r.walkWidth !== undefined) &&
            r.rows.length === 2 &&
            r.columns.length === 2 &&
            r.rows[0] === diagonal.first &&
            r.rows[1] === diagonal.last &&
            r.columns[0] === Math.min(diagonal.start, diagonal.end) &&
            r.columns[1] === Math.max(diagonal.start, diagonal.end))) &&
        (r.spans === undefined ||
          validSpans(r.spans, r.rows, r.columns, r.collectorLane !== undefined))
      );
    })
  );
}

/** @param spans - Untrusted inclusive collector ends, never a clipped mesh.
 * @param rows - Already admitted signed rungs. @param columns - Corresponding collectors.
 * @param motor - Motor profiles currently require every commissioned junction.
 * @returns Whether each end is tied to a different actual row. */
function validSpans(
  spans: unknown,
  rows: readonly number[],
  columns: readonly number[],
  motor: boolean,
): boolean {
  return (
    Array.isArray(spans) &&
    spans.length === columns.length &&
    spans.every((span: unknown) => {
      if (!Array.isArray(span) || span.length !== 2) return false;
      const [a, b] = span as readonly unknown[];
      return (
        typeof a === "number" &&
        typeof b === "number" &&
        a < b &&
        rows.includes(a) &&
        rows.includes(b) &&
        (!motor || (a === rows[0] && b === rows.at(-1)))
      );
    })
  );
}

interface RoadMap {
  readonly streets: Map<string, Pick<FrontierPort, "id" | "y">>;
  readonly clearance: Set<string>;
  readonly reserved: Set<string>;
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
  if (!p || !leadBearing(context, zone, p)) return false;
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
    if (map.streets.size >= streetLimit || map.streets.has(key) || !fitsRim(zone.outline, x, z, 1))
      return false;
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
  if (route.promenade)
    return (
      tracePromenade(context, zone, p, put) &&
      (!plots || plots.some(({ front, port }) => port === p.id && stations.has(front.join(":"))))
    );
  const rungs = new Set(rows);
  for (let i = first; i <= last; ++i) {
    const depth = (i - p.at[axis]) * p.out[axis];
    if (depth < 2) return false;
    const [lo, hi] = frontierLane(p, depth, field.plan.seed);
    // A winding public artery may leave the polygon between joins. Preserve
    // that old terrain byte-for-byte; newly connected rungs must be inside.
    if (!route.spans || rungs.has(i))
      for (let c = lo; c <= hi; ++c) {
        const at = land(i, c);
        if (!permitted(context, zone, ...at) || !fitsRim(zone.outline, ...at)) return false;
        const t = field.sample(...at);
        if (!t.road || t.port !== p.id || t.water || t.bridge || t.excluded || t.y !== p.y)
          return false;
      }
    let west = Infinity,
      east = -Infinity;
    for (const [index, c] of columns.entries()) {
      const span = route.spans?.[index];
      if (span && (i < span[0] || i > span[1])) continue;
      if (!put(...land(i, c))) return false;
      west = Math.min(west, c);
      east = Math.max(east, c);
    }
    if (!rungs.has(i)) continue;
    if (west > east) return false;
    if (route.transverseLane !== undefined && i > first && i < last)
      for (let c = Math.max(lo, west); c <= Math.min(hi, east); c++)
        if (!put(...land(i, c), true)) return false;
    for (let c = Math.min(west, lo); c <= Math.max(hi, east); ++c)
      if ((c < lo || c > hi) && !put(...land(i, c))) return false;
  }
  if (route.bank) {
    // These nine dry samples cover the entire extension and both lips,
    // including ground on the other side of the page or the terminal cut.
    const arm = dryArm(field, route);
    if (!arm || arm.cells.some((c) => map.reserved.has(c.join(":")))) return false;
    for (const cell of arm.cells) {
      const owner = map.streets.get(cell.join(":"));
      if (owner && (owner.id !== p.id || cell[cross] !== arm.at(0)[cross])) return false;
      if (!owner && cell[cross] === arm.at(0)[cross]) return false;
    }
    if (!put(...arm.at(1))) return false;
    for (const cell of arm.cells) map.reserved.add(cell.join(":"));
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
    !blockStreetShape(routes, installedUrbanBearing(kit, grant.catalog))
  )
    return;
  const domains = new Map(blockDomains(zones).map((zone) => [zone.id, zone]));
  const map: RoadMap = { streets: new Map(), clearance: new Set(), reserved: new Set() };
  for (const route of routes) {
    const zone = domains.get(route.zone);
    if (
      !zone ||
      (!!zone.outline && !zone.promenade) !== !!route.spans ||
      !sameLead(route.publicLead, zone.publicLead) ||
      !sameBank(route.bank, zone.bank) ||
      !sameLead(route.crossLink, zone.crossLink) ||
      !samePromenade(route.promenade, zone.promenade) ||
      zone.walkWidth !== route.walkWidth ||
      zone.subdivide !== route.subdivide ||
      zone.collectorLane !== route.collectorLane ||
      zone.transverseLane !== route.transverseLane ||
      (!zone.promenade &&
        !zone.outline &&
        !zone.subdivide &&
        zone.collectorLane === undefined &&
        !needsAvenue(field, zone)) ||
      !trace(context, zone, route, map, plots)
    )
      return;
    domains.delete(route.zone);
  }
  // One isolated trial may choose its row, but a joint solve and every
  // reprojection must see BOTH commissioned arms at one measured level.
  if ((plots || routes.length > 1) && zones.some((z) => z.bank)) {
    const banks = routes.filter((r) => r.bank).map((r) => dryArm(field, r));
    const [a, b] = banks;
    if (banks.length !== 2 || !a || !b || a.sign === b.sign || a.p.id === b.p.id || a.p.y !== b.p.y)
      return;
  }
  // Prospective one-domain trials know no neighbours. Full candidate
  // reads and all received plans must recover every authorized handoff.
  if (
    (plots || routes.length > 1) &&
    zones.some((z) => z.crossLink) &&
    !traceCrossLinks(context, zones, routes, map, streetLimit)
  )
    return;
  // Single-domain trial probes need not cover neighbouring requests yet.
  // Once owners are present the collector obligation is indivisible.
  if (
    plots &&
    [...domains.values()].some(
      (z) => z.collectorLane !== undefined || z.subdivide || z.outline || z.promenade,
    )
  )
    return;
  return {
    ...field,
    plan: { ...field.plan, blockStreets: routes },
    sample(x, z) {
      const t = field.sample(x, z),
        key = [x, z].join(":");
      const owner = map.streets.get(key);
      if (map.reserved.has(key))
        return {
          ...t,
          ...(owner && { road: true, port: owner.id, y: owner.y }),
          streetReserve: true,
          vegetation: 0,
          rock: 0,
        };
      if (owner) return { ...t, road: true, port: owner.id, y: owner.y, vegetation: 0, rock: 0 };
      return map.clearance.has(key) ? { ...t, vegetation: 0, rock: 0 } : t;
    },
  };
}
