import type { LandUse, Surface } from "../contracts";
import { laneEnvelope } from "../core/era";
import { boundsOf } from "../core/geometry";
import { expand, touches } from "../core/spatial";
import { depotWidth as shedWidth, depotDepth as shedDepth, type Depot } from "./depot";
import type { Run, SurveyInput } from "./district";
import {
  address, corners, crosses, distance, heading, hits, occupies, offset, sweep,
} from "./metric";
import { station, strokes } from "./strokes";

const transportLand: readonly LandUse[] = ["service", "industrial"];
const leadLength = 31;
// Housing must not sit directly against the service shed. The working
// footprint is smaller than its zoning admission and physical access belt.
const separation = 10;

/**
 * An explicit at-grade tram may continue from its drawn end into an
 * explicitly zoned service belt. No optional turnout around a residential
 * junction, no passenger stop in the shed and no change to a public socket.
 * An unpainted, mixed, occupied, crooked or wet site is simply not offered.
 */
export function authoredDepots(input: SurveyInput, surface: Surface, roads: readonly Run[]) {
  const covers = input.landUseCovers;
  if (!covers) return [];
  const sites: Depot[] = [];
  for (const line of input.map.features) {
    if (line.kind !== "line" || line.role !== "tram" || line.id.startsWith("~auto:") ||
        (line.height ?? 0) !== 0) continue;
    const end = line.points.at(-1), before = line.points.at(-2);
    const width = line.width ?? 12;
    if (!end || !before || width < 11.5 || width > 16 || distance(before, end) < 25) continue;
    const key = station(end);
    const incidents = roads.filter(r => station(r.a) === key || station(r.b) === key);
    const host = incidents[0];
    if (incidents.length !== 1 || !host?.hard || host.source !== line.id || host.width !== width ||
        host.tap || host.overRiver || host.use || host.transitOnly || station(host.b) !== key) continue;
    // Continue the actual retained course, not a quantized paper yaw. Exact
    // equal width and opposite half-rays keep the old public radial cut zero.
    const yaw = heading(host.a, host.b);
    const gate = offset(end, yaw, 0, leadLength);
    const at = offset(gate, yaw, 0, shedDepth / 2);
    const yard = corners(at, yaw, shedWidth + 2, shedDepth + 2);
    const protectedYard = corners(at, yaw, shedWidth + 2 * separation, shedDepth + 2 * separation);
    const belt = laneEnvelope(end, gate, width / 2);
    const zone = boundsOf([...yard, ...belt]);
    if (!touches(zone, expand(input.bounds, 180)) || !covers(protectedYard, transportLand) ||
        !covers(belt, transportLand)) continue;
    const spur = sweep({ x: end.x, z: end.z }, gate, width / 2);
    const survey = input.transitAt?.(expand(zone, 24));
    const land = survey?.surface ?? surface;
    const reservations = survey?.reservations ?? input.reservations;
    if ([yard, belt].some(p => input.protectedLand?.(p)) ||
        reservations.some(r => touches(r.bounds, boundsOf(yard)) || hits(r.bounds, spur))) continue;
    const localDrawing = survey ? strokes(survey) : [];
    if ([...roads.filter(r => r !== host), ...localDrawing.filter(r =>
      !(r.source === line.id && station(r.b) === key))].some(r => occupies(yard, r) || crosses(spur, r))) continue;
    if (sites.some(s => crosses(s.siding, spur) ||
      occupies(yard, s.siding) || occupies(protectedYard, sweep(s.at, s.at, shedWidth / 2)))) continue;
    // Survey both physical edges along the entire private lead; a flat
    // centre-line alone is not enough for the twin gauge and its bed.
    const dry = (q: typeof end) => land.wetDistance(q) >= 32 &&
      (land.seaDistance?.(q) ?? Infinity) >= 50 &&
      land.waterAt(q) === undefined && Math.abs(land.groundAt(q) - 5) <= .025 &&
      Math.abs(land.urbanLiftAt?.(q) ?? 0) <= .004;
    if (![at, ...yard].every(dry)) continue;
    if (!Array.from({ length: 13 }, (_, i) => [-width / 2, 0, width / 2].every(x =>
      dry(offset(end, yaw, x, i * leadLength / 12)))).every(Boolean)) continue;
    const bearing = land.bearing?.(yard);
    if (!bearing || bearing.min < 4.96 || bearing.max > 5.04) continue;
    sites.push({
      id: address("authored-depot", line.id),
      line: line.id,
      entry: false,
      at,
      yaw,
      siding: {
        ...spur,
        width,
        id: address("authored-depot-lead", line.id),
        source: line.id,
        socket: true,
        transitOnly: true,
      },
    });
  }
  return sites;
}
