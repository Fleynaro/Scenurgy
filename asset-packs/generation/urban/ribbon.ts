import { collectorWidth } from "./interchange";
import { coastalInn, type Waterfront } from "./lodging";
import type { Bounds, Surface, XZ } from "../contracts";
import { boundsOf, dice, pointInPolygon } from "../core";
import { expand, spatialIndex, touches } from "../core/spatial";
import type { Parcel } from "./frontage";
import { roadY, type District } from "./district";
import { address, corners, distance, offset, interpolate, heading } from "./metric";
import type { RoadPiece } from "./types";
import { allocate } from "./projection";
import { ribbonPocketUse } from "./ribbon-pocket";

type Quad = readonly [XZ, XZ, XZ, XZ];
type Clearance = (
  d: District,
  q: Quad,
  loop: readonly XZ[],
  bounds: Bounds,
  kerb?: number,
) => boolean;

/** @param plots - Complete grid and garden reservations; those always win.
 * @param roads - Physically trimmed, supported street spans (not sketches).
 * @param towns - Admitted inhabited catchments. @param input - Owner view.
 * @param surface - Physical grade and wet margins. @param clear - Ordinary
 * road geometry and occupancy test, shared with free-standing frontages.
 * @returns Local mixed-use fronts where authored through streets have cut
 * across the square lattice. Keep automatic feeders off this path: their
 * own paired grid already owns both sides. */
export function ribbon(
  plots: readonly Parcel[],
  roads: readonly RoadPiece[],
  towns: readonly District[],
  input: Waterfront,
  surface: Surface,
  clear: Clearance,
): { leases: Parcel[]; vacant: Parcel[] } {
  const lines = new Set(
    input.map.features
      .filter(
        (f) =>
          f.kind === "line" &&
          (f.role === "road" || f.role === "tram") &&
          !f.id.startsWith("~auto:"),
      )
      .map((f) => f.id),
  );
  if (!towns.length || !lines.size) return { leases: [], vacant: [] };
  const reserved = spatialIndex(plots.map((p) => ({ bounds: p.bounds, value: p.id })));
  const options: Parcel[] = [], vacant: Parcel[] = [];
  const demand = expand(input.bounds, 32);
  const pocketSurvey = expand(input.bounds, 64);
  for (const piece of roads) {
    if (piece.classId !== "road" || !lines.has(piece.source)) continue;
    const { links, nodes } = piece.route;
    const section = links[0],
      a = nodes[0],
      b = nodes[1];
    if (
      !section ||
      !a ||
      !b ||
      links.length !== 1 ||
      section.deck ||
      section.use ||
      section.bend ||
      section.width < 9
    )
      continue;
    const start = offset(piece.at, piece.yaw, a.x, a.z),
      finish = offset(piece.at, piece.yaw, b.x, b.z);
    const length = distance(a, b);
    // Use the native straight interval, after crossing and tangent cuts,
    // so every front opens onto an actual, level through sidewalk.
    const count = Math.floor((length - 3) / 21.3);
    if (count < 1) continue;
    const spacing = (length - 3) / count;
    for (let k = 0; k < count; k++)
      for (const face of [-1, 1]) {
        const station = interpolate(start, finish, (1.5 + (k + 0.5) * spacing) / length);
        const yaw = heading(start, finish) + (face * Math.PI) / 2;
        const kerb = section.width / 2;
        const front = offset(station, yaw, 0, -kerb);
        const d = towns.find((town) => town.pitch >= 60 && pointInPolygon(front, town.zone.points));
        if (!d) continue;
        const context = input.contextAt(front),
          density = context.density ?? d.density;
        const urbanity = surface.urbanityAt?.(front) ?? 1;
        if (context.era === "medieval" || density < 0.52 || urbanity < 0.73) continue;
        const id = address(d.zone.id, "ribbon", piece.id, face, k);
        const occupied = dice(input.map.seed, id + ":occupied");
        const skipped = occupied > density * 1.18;
        if (skipped) {
          if (!ribbonPocketUse(context) ||
            occupied > density * 1.18 + 0.11 * (context.urbanDetail ?? 1) ||
            piece.route.tram?.length || piece.at.y + a.y !== roadY || piece.at.y + b.y !== roadY ||
            Math.min(distance(start, station), distance(finish, station)) < 10.4 ||
            k !== Math.floor(count * dice(input.map.seed, address(piece.id, face, "ribbon-pocket")))) continue;
          const native = allocate(section, context);
          if (Math.min(native.walkLeft ?? 0, native.walkRight ?? 0) < 1.6) continue;
        }
        // The entire lease fits inside the existing 32 m survey halo.
        // A second owner can therefore see every grid plot that conflicts
        // even when only the tip of the new footpath crosses its boundary.
        const width = Math.min(21.75, spacing - 0.25),
          depth = 17.5,
          verge = 4.1,
          reach = 0.4;
        const full = depth + verge + reach;
        const at = offset(front, yaw, 0, -full + depth / 2);
        const center = offset(front, yaw, 0, -full / 2);
        const loop = corners(center, yaw, width, full);
        const bounds = boundsOf(loop);
        if (!touches(bounds, skipped ? pocketSurvey : demand)) continue;
        if (skipped && (width < 19 || input.protectedLand?.(loop) ||
          [...loop, center, ...[-5.7, -2.2, 2.2, 5.7].map((x) => offset(front, yaw, x, 0))].some(p =>
            !pointInPolygon(p, d.zone.points) || !ribbonPocketUse(input.contextAt(p))
          ))) continue;
        if (surface.wetDistance(center) < 27 || (surface.seaDistance?.(center) ?? Infinity) < 48)
          continue;
        if (
          (surface.urbanReliefAt?.(center) ?? 0) > 0 ||
          loop.some((p) => Math.abs(surface.groundAt(p) - 5) > 0.045)
        )
          continue;
        const q: Quad = [
          offset(station, yaw, 14, 0),
          offset(station, yaw, -14, 0),
          offset(station, yaw, -14, -kerb - full - 1),
          offset(station, yaw, 14, -kerb - full - 1),
        ];
        if (!clear(d, q, loop, bounds, section.width)) continue;
        (skipped ? vacant : options).push({
          id: skipped ? address(d.zone.id, "ribbon-pocket", piece.id, face, k) : id,
          source: d.zone.id,
          context,
          at,
          yaw,
          width,
          depth,
          verge,
          kerbReach: reach,
          roadWidth: section.width,
          pavingWidth: width,
          station: k,
          count,
          corridor: piece.id,
          block: face,
          returns: [],
          centerScore: Math.max(0, 1 - distance(front, d.center) / d.radius),
          urbanity,
          density,
          bounds,
          village: false,
          court: false,
          exposed: false,
          ribbon: true,
          ...(skipped && { ribbonPocket: true }),
          ...(!skipped && input.landings &&
            context.urbanDetail !== 0 &&
            // First collector bays may host a transit platform; keep
            // their original full-width public boarding reserve.
            (k !== 0 || section.width < collectorWidth) &&
            coastalInn(input, {
              town: d.zone.id,
              street: piece.id,
              face,
              station,
              start,
              end: finish,
              yaw,
              spacing,
              width,
              count,
              k,
            }) && { guestAccess: true }),
        });
      }
  }
  // A candidate never displaces a grid owner, a pin, or a reservation.
  // Compare direct neighbours, not an order-dependent greedy chain whose
  // first accepted plot might be beyond this observer's source window.
  const nearby = spatialIndex(options.map((p) => ({ bounds: p.bounds, value: p })));
  return { leases: options.filter(
    (p) =>
      !reserved(p.bounds).length &&
      !nearby(p.bounds).some((o) => o.corridor !== p.corridor && o.id < p.id),
  ), vacant };
}
