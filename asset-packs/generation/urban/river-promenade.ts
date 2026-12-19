import type { Bounds, PageInput, Surface, XZ } from "../contracts";
import { boundsOf, pointInPolygon, segmentDistance } from "../core";
import { fringeReach } from "../core/fringe";
import { expand, featureWidth, spatialIndex, touches } from "../core/spatial";
import { LandSurface } from "../terrain/fields";
import type { Parcel } from "./frontage";
import { address, corners, distance, heading, occupies, offset, relative, sweep } from "./metric";
import type { streets } from "./network";
import { conflict } from "./wayside";

/** @param reach - The same source polygon and fringe as the graded city.
 * @param p - A path centre, not a vertex sampled on the moving waterline.
 * @returns Whether this address belongs to a real urban catchment. */
function urban(reach: { points: readonly XZ[]; inset: number }, p: XZ) {
  const { points, inset } = reach;
  return pointInPolygon(p, points) || (inset > 0 && points.some((q, i) =>
    segmentDistance(p, points[(i + points.length - 1) % points.length] ?? q, q) <= inset));
}

/** @param land - Already committed plots, including all ordinary sidewalks.
 * @param plan - Physical streets and approach claims, not just source strokes.
 * @param input - Source geometry, signed context and protected areas.
 * @param surface - Live terrain survey that owns the lower bank.
 * @param survey - Current page with its neighbourhood for stable terminal joins.
 * @returns Continuous stretches of upper promenade only behind an explicitly
 * developed lower shelf. No new rights on lakes or implicit watercourses.
 * Never relocate a road or a building to make the waterfront fit. */
export function riverPromenades(
  land: readonly Parcel[], plan: ReturnType<typeof streets>, input: PageInput,
  surface: Surface, survey: Bounds,
): Parcel[] {
  const bearingAt = surface.bearing;
  if (!(surface instanceof LandSurface) || !bearingAt ||
      !input.map.features.some(f => f.kind === "area" && f.role === "context" &&
        !f.id.startsWith("~auto:") && (f.context?.riverfront ?? 0) > 0)) return [];
  const towns = plan.towns.filter(t => t.pitch >= 60 && !t.zone.id.startsWith("~auto:"))
    .map(t => ({ t, points: t.zone.points,
      inset: fringeReach(t.zone, boundsOf(t.zone.points), input.map.context) }));
  if (!towns.length) return [];
  const previous = spatialIndex(land.map(p => ({ bounds: p.bounds, value: p })));
  const streetsAt = spatialIndex(plan.paved.map(({ run }) => ({ bounds: run.bounds, value: run })));
  // Treat even a narrow explicit no-build or style reset as a true cut.
  const borders = spatialIndex(input.map.features.flatMap(f => {
    if (f.kind !== "area" || !f.context || !["region", "era", "density", "riverfront",
      "urbanDetail", "industry"].some(k => f.context?.[k] !== undefined)) return [];
    return f.points.map((p, i) => {
      const edge = sweep(f.points[(i + f.points.length - 1) % f.points.length] ?? p, p, 0);
      return { bounds: edge.bounds, value: edge };
    });
  }));
  const accepted: Parcel[] = [];
  const { min, max } = survey;
  const frame = [min, max, { x: min.x, z: max.z }, { x: max.x, z: min.z }];
  const depth = 10;
  for (const river of input.map.features) {
    if (river.kind !== "line" || river.role !== "river" || river.id.startsWith("~auto:")) continue;
    // The cut shelf ends at 18 m. Even a diagonal 4 m terrain triangle
    // (5.657 m) cannot bridge the 5.75 m apron to this walk's outer toe.
    const setback = featureWidth(river) / 2 + 23.75 + depth / 2;
    for (let j = 1; j < river.points.length; j++) {
      const a = river.points[j - 1], b = river.points[j];
      if (!a || !b) continue;
      const length = distance(a, b);
      if (length < 24) continue;
      const count = Math.ceil(length / 12), width = length / count;
      const axis = heading(a, b), corridor = address(river.id, "upper-bank", j);
      for (const side of [-1, 1]) {
        const yaw = axis - side * Math.PI / 2;
        const origin = offset(side > 0 ? a : b, axis, side * setback, 0);
        // Project only the owner's neighbourhood. The phase still starts
        // at the authored bend, even on a river many kilometres long.
        const local = frame.map(p => relative(origin, yaw, p));
        if (local.every(p => p.z > depth / 2) || local.every(p => p.z < -depth / 2)) continue;
        const along = local.map(p => p.x / width);
        const lo = Math.max(0, Math.floor(Math.min(...along)));
        const hi = Math.min(count, Math.ceil(Math.max(...along)));
        for (let i = lo; i < hi; i++) {
          const at = offset(origin, yaw, (i + 0.5) * width, 0);
          const loop = corners(at, yaw, width, depth), bounds = boundsOf(loop);
          if (!touches(bounds, survey)) continue;
          const district = towns.find(t => urban(t, at))?.t;
          if (!district) continue;
          const context = input.contextAt(at), density = context.density ?? district.density;
          if ([at, ...loop].some(p => {
            const c = input.contextAt(p);
            return c.region !== "russia" || (c.era !== undefined && c.era !== "modern") ||
              (c.density ?? density) < 0.4 || (c.urbanDetail ?? 1) < 0.45 ||
              (c.industry ?? 0) >= 0.45 || (c.riverfront ?? 0) <= 0;
          })) continue;
          if ([-0.5, 0, 0.5].some(f => {
            const toe = offset(at, yaw, f * width, depth / 2);
            // A narrow polygon on the upper bank alone is NOT a developed
            // waterfront. Require the corresponding lower shelf as well.
            const lower = offset(toe, yaw, 0, 13);
            return surface.riverfrontAt(toe) < 0.35 || surface.wetDistance(toe) < 23.74 ||
              surface.riverfrontAt(lower) < 0.35 || surface.wetDistance(lower) < 10.74;
          })) continue;
          if (input.protectedLand?.(loop) || input.reservations.some(r => touches(r.bounds, bounds)) ||
              borders(bounds).some(edge => occupies(loop, edge)) ||
              streetsAt(bounds).some(run => occupies(loop, run))) continue;
          const bearing = bearingAt(loop);
          if (!bearing || bearing.min < 4.999 || bearing.max > 5.001) continue;
          const lot: Parcel = {
            id: address(district.zone.id, "promenade", corridor, side, i),
            source: district.zone.id, at, yaw, bounds, width, depth, context, density,
            urbanity: surface.urbanityAt(at), verge: 0, roadWidth: 0, pavingWidth: width,
            kerbReach: 0, returns: [], station: i, count, block: side, corridor,
            centerScore: 0, village: false, court: true, exposed: false,
          };
          if (previous(expand(bounds, 0.2)).some(p =>
            p.courtLink || p.bank || p.ribbonPocket || conflict(lot, p))) continue;
          accepted.push(lot);
        }
      }
    }
  }
  // An inside bend can fold back over another reach. Reject the opposing
  // overlap by stable source address; never leave a solitary square.
  const rivals = spatialIndex(accepted.map(p => ({ bounds: p.bounds, value: p })));
  const valid = accepted.filter(p => !rivals(expand(p.bounds, 0.2)).some(q =>
    q.id < p.id && q.corridor !== p.corridor && conflict(p, q)));
  const ids = new Set(valid.map(p => p.id));
  return valid.filter(p => [-1, 1].some(di =>
    ids.has(address(p.source, "promenade", p.corridor, p.block, p.station + di))));
}
