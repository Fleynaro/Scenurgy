import type { Bounds, PageInput, Surface, XZ } from "../contracts";
import { boundsOf, dice, pointInPolygon } from "../core";
import { expand, spatialIndex, touches } from "../core/spatial";
import type { Parcel } from "./frontage";
import type { District } from "./district";
import { address, corners, distance, offset, interpolate, heading } from "./metric";
import type { RoadPiece } from "./types";
import { conflict } from "./wayside";

type Quad = readonly [XZ, XZ, XZ, XZ];
type Clearance = (
  d: District,
  q: Quad,
  loop: readonly XZ[],
  bounds: Bounds,
  kerb?: number,
) => boolean;

/** @param plots - Existing legal addresses. @param roads - Solved, trimmed spans.
 * @param towns - District ownership. @param input - Authored context and seed.
 * @param surface - The same terrain the street and door sit on.
 * @param clear - Shared clearance including hard pins, reserved water and roads.
 * @returns Fronts facing actual narrow streets. Modern ribbon lots expect a
 * boulevard; a merchant row can open on a lane, but never on a trimmed
 * junction, a ramp, a bridge, a tram line or a failed road requirement. */
export function guildFronts(
  plots: readonly Parcel[],
  roads: readonly RoadPiece[],
  towns: readonly District[],
  input: PageInput,
  surface: Surface,
  clear: Clearance,
): Parcel[] {
  if (!towns.length || !input.protectedLand) return [];
  const lines = new Set(
    input.map.features
      .filter((f) => f.kind === "line" && f.role === "road" && !f.id.startsWith("~auto:"))
      .map((f) => f.id),
  );
  if (!lines.size) return [];
  const occupied = spatialIndex(plots.map((p) => ({ bounds: p.bounds, value: p })));
  const candidates: Parcel[] = [];
  const demand = expand(input.bounds, 32);
  for (const road of roads) {
    const { route, source, id: corridor } = road;
    const link = route.links[0],
      a = route.nodes[0],
      b = route.nodes[1];
    if (
      !lines.has(source) ||
      road.classId !== "road" ||
      !link ||
      !a ||
      !b ||
      route.links.length !== 1 ||
      route.tram?.length ||
      link.use ||
      link.bend ||
      link.deck ||
      link.width < 3
    )
      continue;
    const start = offset(road.at, road.yaw, a.x, a.z),
      finish = offset(road.at, road.yaw, b.x, b.z);
    const length = distance(start, finish) - 1.6;
    const ribbon = input.contextAt(interpolate(start, finish, 0.5));
    const crofts = ribbon.era === "medieval" && ribbon.tradition === "rural-croft";
    const count = Math.max(
      1,
      Math.round(
        length /
          ((crofts ? 18 : 9.4) + dice(input.map.seed, corridor + ":lease") * (crofts ? 4 : 2.6)),
      ),
    );
    const pitch = length / count;
    if (pitch < (crofts ? 12.3 : 7.2)) continue;
    for (let k = 0; k < count; k++)
      for (const face of [-1, 1]) {
        const station = interpolate(start, finish, (0.8 + (k + 0.5) * pitch) / (length + 1.6));
        const yaw = heading(start, finish) + (face * Math.PI) / 2,
          kerb = link.width / 2;
        const front = offset(station, yaw, 0, -kerb);
        const context = input.contextAt(front);
        if (
          context.era !== "medieval" ||
          context.tradition !== (crofts ? "rural-croft" : "timber-merchant")
        )
          continue;
        const district = towns.find((t) => pointInPolygon(front, t.zone.points));
        if (!district) continue;
        const d = district,
          density = context.density ?? d.density;
        const urbanity = surface.urbanityAt?.(front) ?? 1;
        const id = address(d.zone.id, "guild-row", corridor, face, k);
        if (
          !density ||
          (!crofts && urbanity < 0.72) ||
          dice(input.map.seed, id + ":use") > (crofts ? 1.65 : 1.23) * density
        )
          continue;
        // A shallow plot is preferable to moving a doorway away from its
        // own kerb. Test the entire plot, including the walkway, at each depth.
        const verge = 1.5 + 0.75 * dice(input.map.seed, id + ":walk");
        const width = Math.min(crofts ? 22 : 12.4, pitch - 0.24);
        for (const depth of crofts ? [24, 19, 15] : [13.4, 10.1, 8.4]) {
          const full = depth + verge;
          const mid = offset(front, yaw, 0, -full / 2),
            loop = corners(mid, yaw, width, full);
          const bounds = boundsOf(loop);
          if (!touches(bounds, demand)) continue;
          const radius = Math.hypot(width, full) / 2;
          if (
            surface.wetDistance(mid) < radius + 11 ||
            (surface.seaDistance?.(mid) ?? Infinity) < radius + 32
          )
            continue;
          if (
            loop.some((p) => {
              const c = input.contextAt(p);
              return (
                c.era !== "medieval" ||
                c.tradition !== context.tradition ||
                c.density === 0 ||
                Math.abs(surface.groundAt(p) - 5) > 0.04
              );
            })
          )
            continue;
          const side = width / 2 + 1;
          const q: Quad = [
            offset(station, yaw, side, 0),
            offset(station, yaw, -side, 0),
            offset(station, yaw, -side, -kerb - full - 1),
            offset(station, yaw, side, -kerb - full - 1),
          ];
          if (!clear(d, q, loop, bounds, link.width)) continue;
          const plot: Parcel = {
            id,
            source: d.zone.id,
            context,
            at: offset(front, yaw, 0, -verge - depth / 2),
            yaw,
            width,
            depth,
            verge,
            kerbReach: 0,
            pavingWidth: width,
            roadWidth: link.width,
            station: k,
            count,
            corridor,
            block: face,
            returns: [],
            centerScore: Math.max(0, 1 - distance(front, d.center) / d.radius),
            urbanity,
            density,
            bounds,
            village: crofts,
            court: false,
            exposed: false,
            ribbon: true,
          };
          if (occupied(bounds).some((o) => conflict(plot, o))) continue;
          candidates.push(plot);
          break;
        }
      }
  }
  // Resolve angled corner conflicts by address, not which page requested
  // them first. Every competitor is shorter than the 32 m observation halo.
  const side = spatialIndex(candidates.map((p) => ({ bounds: p.bounds, value: p })));
  return candidates.filter((p) => !side(p.bounds).some((o) => o.id < p.id && conflict(p, o)));
}
