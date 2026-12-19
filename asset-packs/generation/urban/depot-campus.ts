import type { Reservation, Surface, XZ } from "../contracts";
import { laneEnvelope } from "../core/era";
import { boundsOf } from "../core/geometry";
import { expand, touches } from "../core/spatial";
import { authoredDepots } from "./authored-depot";
import { type Depot, type DepotCampus, depotWidth, depotDepth } from "./depot";
import type { Run, SurveyInput } from "./district";
import { mouthSetback } from "./junction";
import { address, corners, crosses, cut, distance, heading, interpolate, occupies, offset, sweep } from "./metric";
import { regionalAsphalt } from "./street-finish";
import { turn } from "./strokes";
import type { Sweep } from "./types";

const drivewayWidth = 6.4;
const gateStation = -10.5;
const transportLand = ["service", "industrial"] as const;

/** @param site - One approved depot, including its private side road.
 * @param run - Optional street bore or nearby fixed right of way.
 * @returns True if the full plot, rail lead or private drive needs this space. */
export function depotCampusOccupies(site: Depot & { campus: DepotCampus }, run: Sweep) {
  return occupies(site.campus.plot, run) || crosses(site.siding, run) ||
    crosses(site.campus.motor, run) || occupies(site.campus.junction, run);
}

/** @param site - A complete transport allocation.
 * @returns Building-free motor/rail approach reservations for the same
 * survey used to elect ordinary last-mile connectors. No authored street is
 * removed by these temporary reservations. */
export function depotCampusReserves(site: Depot & { campus: DepotCampus }): Reservation[] {
  const { campus, siding } = site;
  return [
    { id: site.id, bounds: expand(boundsOf(campus.plot), 0.1) },
    { id: siding.id, bounds: boundsOf(laneEnvelope(siding.a, siding.b, siding.radius, 0.14)) },
    { id: campus.motor.id, bounds: boundsOf(laneEnvelope(campus.motor.a, campus.motor.b,
      campus.motor.radius, 0.14)) },
    { id: address(site.id, "motor-junction"), bounds: boundsOf(campus.junction) },
  ];
}

/** @param input - Bounded signed terrain and Director's original roads.
 * @param surface - Page bed fallback, not a page-dependent stock transform.
 * @param drawing - Uncut, mandatory motor and tram chords. Their width and
 * continuation outrank an optional depot proposal.
 * @param primary - Retained or planned large roads and interchange sockets.
 * @returns Complete terminal allocations before automatic road extensions.
 * Existing at-grade terminals still support the ordinary shed fallback.
 * A campus also requires the entire side plot to be zoned and enough access
 * for a real same-grade T; it never sits across a through road. */
export function authoredDepotCampuses(
  input: SurveyInput, surface: Surface, drawing: readonly Run[], primary: readonly Sweep[],
): (Depot & { campus: DepotCampus })[] {
  const covers = input.landUseCovers;
  const contextAt = input.contextAt;
  if (!covers || !contextAt) return [];
  const modern = (p: XZ) => regionalAsphalt(contextAt(p));
  const roads = new Set(input.map.features.flatMap(f =>
    f.kind === "line" && f.role === "road" && !f.id.startsWith("~auto:") ? [f.id] : []));
  const motorRoads = drawing.filter(r => roads.has(r.source));
  if (motorRoads.length < 2) return [];
  const accepted: (Depot & { campus: DepotCampus })[] = [];
  const proposals = authoredDepots(input, surface, drawing).sort((a, b) => a.id < b.id ? -1 : 1);
  for (const site of proposals) {
    const { at, yaw, siding } = site;
    if (!modern(at)) continue;
    const options: { site: Depot & { campus: DepotCampus }; room: number }[] = [];
    for (const side of [-1, 1] as const) for (const span of [40, 32, 25]) {
      const center = offset(at, yaw, side * span / 2, 0);
      // The workshop and its secure perimeter share the hall's station,
      // not the exposed track outside its twin running doors.
      const plot = corners(center, yaw, depotWidth + span + 0.2, depotDepth + 0.2);
      const guard = corners(center, yaw, depotWidth + span + 16, depotDepth + 16);
      if (!covers(guard, transportLand) || !plot.every(modern) || input.protectedLand?.(guard) ||
          [...drawing, ...primary].some(r => occupies(plot, r))) continue;
      const gate = offset(at, yaw, side * (depotWidth / 2 + span), gateStation);
      const ray = offset(gate, yaw, side * 42, 0);
      const approachYaw = yaw + side * Math.PI / 2;
      for (const road of motorRoads) {
        if (road.width < 6.4 || road.width > 16) continue;
        const contact = cut(gate, ray, road.a, road.b);
        if (!contact) continue;
        const tap = interpolate(road.a, road.b, contact.u);
        const approach = sweep(gate, tap, drivewayWidth / 2);
        const skew = turn(approachYaw, heading(road.a, road.b));
        const angle = Math.min(skew, Math.PI - skew);
        if (angle < 1.17) continue;
        const cutRoom = mouthSetback(Math.max(road.radius, approach.radius), angle);
        // Both receiver arms and the private road must survive the native
        // radial trim with a useful straight section of their original width.
        if (Math.min(distance(tap, road.a), distance(tap, road.b)) < cutRoom + 21 ||
            distance(gate, tap) < cutRoom + 4.1) continue;
        const junction = laneEnvelope(offset(tap, heading(road.a, road.b), 0, -cutRoom),
          offset(tap, heading(road.a, road.b), 0, cutRoom), cutRoom, 0);
        const apron = laneEnvelope(gate, tap, approach.radius, 0);
        if (!covers(apron, transportLand) || input.protectedLand?.(apron) ||
            input.protectedLand?.(junction) || !modern(tap) ||
            crosses(approach, siding)) continue;
        // A service track ending beside an isolated strip is not road
        // access. Find an actual at-grade motor crossing (not near contact)
        // on the same road, beyond both hub aprons but within the survey.
        if (!motorRoads.some(next => {
          if (next.source === road.source) return false;
          const cross = cut(road.a, road.b, next.a, next.b);
          if (!cross) return false;
          const meet = interpolate(road.a, road.b, cross.t);
          const metres = distance(tap, meet);
          return metres >= cutRoom * 2 + next.radius + 3 && metres < 175;
        })) continue;
        if ([...drawing, ...primary].some(r => r !== road &&
          (crosses(approach, r) || occupies(junction, r)))) continue;
        const zone = boundsOf([...plot, ...apron, ...junction]);
        const survey = input.transitAt?.(expand(zone, 24));
        const land = survey?.surface ?? surface;
        const reservations = survey?.reservations ?? input.reservations;
        if (reservations.some(r => touches(r.bounds, zone))) continue;
        const dry = (p: XZ) => land.wetDistance(p) >= 32 && (land.seaDistance?.(p) ?? Infinity) >= 50 &&
          land.waterAt(p) === undefined && Math.abs(land.groundAt(p) - 5) <= .025 &&
          Math.abs(land.urbanLiftAt?.(p) ?? 0) <= .004;
        const bed = land.bearing?.(plot);
        if (!bed || bed.min < 4.96 || bed.max > 5.04 ||
            ![...plot, ...apron, ...junction, gate, tap].every(dry)) continue;
        // Survey both driveway edges, not just its start/end bearings.
        if (!Array.from({ length: 9 }, (_, i) => interpolate(gate, tap, (i + 1) / 10))
          .every(q => [0, -approach.radius, approach.radius].every(x => dry(offset(q, approachYaw, x, 0)))))
          continue;
        const motor: Run = { ...approach, id: address(site.id, "motor-gate"), source: road.source,
          width: drivewayWidth, walks: [0, 0], socket: true };
        const candidate = { ...site, campus: { serviceSide: side, serviceSpan: span, gateStation, motor, plot, junction } };
        if (!accepted.some(previous => depotCampusOccupies(previous, motor) ||
            depotCampusOccupies(previous, siding) || occupies(plot, previous.siding) ||
            occupies(plot, previous.campus.motor) || touches(boundsOf(previous.campus.plot), boundsOf(plot)))) {
          // Prefer a generous usable yard attached by the shortest
          // private driveway, not a wider yard that spends the road margin.
          options.push({ site: candidate, room: span * 0.4 - distance(gate, tap) });
        }
      }
    }
    options.sort((a, b) => b.room - a.room || a.site.campus.serviceSide - b.site.campus.serviceSide ||
      a.site.campus.motor.b.x - b.site.campus.motor.b.x || a.site.campus.motor.b.z - b.site.campus.motor.b.z);
    const best = options[0];
    if (best) accepted.push(best.site);
  }
  return accepted;
}
