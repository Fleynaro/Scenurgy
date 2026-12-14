import type { GradeScope } from "./side-grade";
import { frontierSide } from "../frontier";
import type { SitePlacement } from "../model";
import { installedUrbanPairs } from "./connection-identity";
import type { FrontageZone, RegionContext, StreetPlot } from "./contracts";

/** @param lo - First surveyed station. @param hi - First excluded station.
 * @param phase - Which page parity receives the wider gap.
 * @returns Street candidates alternating one station either side of the usual
 * pitch. Two 3×3 foundations with separate one-station collars need a ten
 * station span including both street verges. Place both kerbs just *outside*
 * a candidate page; the adjoining narrower gap still honours blockSeparation.
 * Floor/ceil rather than integer truncation is important on negative pages. */
export function subdivisionBands(lo: number, hi: number, phase: number): number[] {
  const lines: number[] = [];
  for (let i = Math.ceil((lo + 1) / frontierSide); i * frontierSide <= hi - 1; i++) {
    const line = i * frontierSide - ((i ^ phase) & 1);
    if (line > lo && line < hi - 1) lines.push(line);
  }
  return lines;
}

/** @param z - An admitted, integer, half-open volume.
 * @returns Identical keys only for exactly coincident zones. */
const bounds = (z: FrontageZone) => [...z.min, ...z.end].join(":");
/** @param context - Locally admitted street graph, not a page's claimed capacity.
 * @param zones - All service demands in the original command.
 * @returns A co-residence grant per exact signed volume. Disjoint volumes
 * that happen to share a page cannot pool their budgets or grant each other
 * permission. No older authoring or reader edition sees this grant. */
export function pairedDistricts(context: RegionContext, zones: readonly FrontageZone[]) {
  const result = new Map<string, string>();
  const graph = context.field.plan.blockStreets;
  if (!graph || !installedUrbanPairs(context.kit, context.grant.catalog)) return result;
  const requested = new Set(zones.filter((z) => z.subdivide).map(bounds));
  if (!requested.size) return result;
  const allowed = new Set<string>();
  for (const route of graph) {
    if (!route.subdivide) continue;
    const zone = zones.find((z) => z.id === route.zone);
    if (zone && requested.has(bounds(zone))) allowed.add(bounds(zone));
  }
  for (const z of zones) if (allowed.has(bounds(z))) result.set(z.id, bounds(z));
  return result;
}

/** Minimal proposal view: costs and service names cannot change disjointness. */
interface Candidate {
  /** Complete proposed frontage including its oriented dimensions. */
  readonly plot: StreetPlot;
  /** Canonical owning page in signed coordinates. */
  readonly block: string;
}
/** @param p - Independently eligible, integer-centred native lot.
 * @returns Inclusive station bounds, including the first sample beyond
 * each odd foundation span. The X and Z axes exchange after a quarter turn. */
function collar(p: SitePlacement) {
  const hx = ((p.turn % 2 ? p.depth : p.width) + 1) / 2,
    hz = ((p.turn % 2 ? p.width : p.depth) + 1) / 2;
  return { west: p.at[0] - hx, east: p.at[0] + hx, north: p.at[1] - hz, south: p.at[1] + hz };
}

/** @param offers - All still eligible offers in one exact authorized volume.
 * @param grades - Opt-in lateral contact; two signed side edges may
 * coincide exactly. This remains a capacity upper bound, not permission.
 * @returns Addresses with some disjoint partner and the *optimistic* set of
 * pairable pages. Two closed station rectangles can be disjoint only along
 * at least one axis. Keeping four extreme edges per page finds every possible
 * pairing in linear time, even with mixed frontage depths and quarter turns.
 * Never establishes stock, public access, feasibility or a right to build. */
export function pairPotential<T extends Candidate>(
  offers: readonly T[],
  grades?: ReadonlyMap<string, GradeScope>,
) {
  const edges = new Map<string, ReturnType<typeof collar>>();
  const candidates = new Set<T>(),
    pages = new Set<string>();
  for (const { block, plot } of offers) {
    const extent = collar(plot.item),
      edge = edges.get(block);
    if (!edge) {
      edges.set(block, extent);
      continue;
    }
    edge.west = Math.max(edge.west, extent.west);
    edge.east = Math.min(edge.east, extent.east);
    edge.north = Math.max(edge.north, extent.north);
    edge.south = Math.min(edge.south, extent.south);
  }
  for (const offer of offers) {
    const edge = edges.get(offer.block);
    if (!edge) continue;
    const { west, east, north, south } = collar(offer.plot.item);
    // When a role consents, also admit contact at a lateral extreme.
    // A false positive is harmless here: different grades, sides, services
    // or missing reciprocal consent are checked at the actual reservation.
    // Never discard a real two-lot fit before the bounded search examines it.
    const lateral =
      grades?.has(offer.plot.zone) &&
      (offer.plot.item.turn % 2
        ? edge.south === north || edge.north === south
        : edge.east === west || edge.west === east);
    if (
      lateral ||
      edge.east < west ||
      edge.west > east ||
      edge.south < north ||
      edge.north > south
    ) {
      candidates.add(offer);
      pages.add(offer.block);
    }
  }
  return { candidates, pages };
}
