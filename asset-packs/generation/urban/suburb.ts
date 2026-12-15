import type { Area, Bounds, VectorMap, XZ } from "../contracts";
import { boundsOf, dice, pointInPolygon, segmentDistance } from "../core";
import { fringeReach } from "../core/fringe";
import { expand, touches } from "../core/spatial";
import { crosses, distance, interpolate, occupies, sweep, within } from "./metric";
import type { Sweep } from "./types";

/** @param p - Absolute station. @param area - Original polygon, possibly
 * concave. @returns Zero inside or metric distance to the nearest segment.
 * A buffer around a city must follow notches, not its enclosing rectangle. */
function gap(p: XZ, area: Area) {
  if (pointInPolygon(p, area.points)) return 0;
  let nearest = Infinity;
  let prev = area.points.at(-1);
  if (!prev) return Infinity;
  for (const end of area.points) {
    nearest = Math.min(nearest, segmentDistance(p, prev, end));
    prev = end;
  }
  return nearest;
}

/** @param map - Admitted local sources including neighbouring cities.
 * @param zone - Full uncut city polygon.
 * @returns Stateless road and parcel admission. A signed block address never
 * gets to depend on which page happened to request a neighbour first. */
export function suburb(map: VectorMap, zone: Area) {
  const reach =
    map.context?.density === 0 ? 0 : fringeReach(zone, boundsOf(zone.points), map.context);
  const phase = dice(map.seed, zone.id + ":settled-edge") * Math.PI * 2;
  // Over a few blocks a residential street can project beyond a group of
  // neighbouring streets. Vary this *field*, not individual parcel coin flips.
  const extent = (p: XZ) =>
    reach * (0.88 + 0.07 * Math.cos(p.x / 79 + phase) + 0.05 * Math.sin(p.z / 97 - phase));
  const exclusions = map.features.flatMap((f) => {
    if (f.kind !== "area" || f === zone) return [];
    const forbidden = f.context?.density === 0;
    const strict = f.context?.urbanSpread === 0;
    const natural = f.role === "forest" || f.role === "field" || f.role === "mountain";
    const neighbour = f.role === "city" || f.role === "settlement";
    if (!forbidden && !strict && !natural && !neighbour) return [];
    const bounds = boundsOf(f.points);
    const reserve = neighbour ? fringeReach(f, bounds, map.context) : 0;
    const edges = f.points.map((a, i) => sweep(a, f.points[(i + 1) % f.points.length] ?? a, 0));
    return [{ f, forbidden, reserve, bounds: expand(bounds, reserve), edges }];
  });
  // The magnitude of the gradient of (gap - extent) is below 1.13. A
  // half-station margin therefore certifies the complete road, not just
  // two endpoints either side of a re-entrant notch in the city.
  function allowed(a: XZ, b: XZ, margin: number) {
    if (!reach) return false;
    const span = distance(a, b);
    const n = Math.ceil(span / 10) || 1;
    for (let i = 0; i <= n; i++) {
      const p = interpolate(a, b, i / n);
      if (gap(p, zone) + margin + (0.57 * span) / n > extent(p)) return false;
    }
    return true;
  }
  /** Compare the entire swept road or parcel to even a tiny no-build zone.
   * A permissive town may border another: do not overlay two street grids.
   * Competitors' drawn cores have precedence over outward growth. */
  function blocked(bounds: Bounds, spill: boolean, band?: Sweep, footprint?: readonly XZ[]) {
    return exclusions.some(({ f, forbidden, bounds: other, reserve, edges }) => {
      if ((!forbidden && !spill) || !touches(other, bounds)) return false;
      if (band) {
        const buffered = reserve ? sweep(band.a, band.b, band.radius + reserve) : band;
        return pointInPolygon(band.a, f.points) || edges.some((edge) => crosses(buffered, edge));
      }
      if (!footprint?.[0]) return true;
      return (
        pointInPolygon(footprint[0], f.points) ||
        edges.some((edge) => occupies(footprint, reserve ? sweep(edge.a, edge.b, reserve) : edge))
      );
    });
  }
  return {
    reach,
    /** Distance in metres outside the drawn centre. */
    gap: (p: XZ) => gap(p, zone),
    street(run: Sweep) {
      if ((zone.context?.density ?? map.context?.density) === 0) return false;
      const margin = run.radius + 0.6;
      const spill = !within(zone.points, run.a, run.b, margin);
      if (spill && !allowed(run.a, run.b, margin)) return false;
      const band = sweep(run.a, run.b, margin);
      return !blocked(band.bounds, spill, band);
    },
    plot(loop: readonly XZ[], bounds: Bounds) {
      const spill = loop.some(
        (p, i) => !within(zone.points, p, loop[(i + 1) % loop.length] ?? p, 0.05),
      );
      if (
        spill &&
        (!reach || !loop.every((p, i) => allowed(p, loop[(i + 1) % loop.length] ?? p, 0.05)))
      )
        return false;
      return !blocked(bounds, spill, undefined, loop);
    },
  };
}
