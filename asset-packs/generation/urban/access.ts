import type { Surface, XZ } from "../contracts";
import { segmentDistance } from "../core";
import { touches } from "../core/spatial";
import type { Run, SurveyInput } from "./district";
import { address, cut, distance, heading, interpolate, sweep, within } from "./metric";
import { regionalAsphalt } from "./street-finish";
import { station, turn } from "./strokes";

/** @param input - Local source data and protected reservations.
 * @param corridors - Linked drawing, before stationing.
 * @param original - Full set of surveyed, already dry local links.
 * @param retained - Those links whose pavement clears every corridor.
 * @param surface - Same apron and hydrology as the native street layer.
 * @returns Exact stations on the authored baseline and their receiving arms.
 *
 * Refusing every crossing of a tram street strands whole neighbourhoods.
 * Recover only straight pieces of the rejected links; they inherit the
 * collision, wetland, protected-zone and buildability checks of the parent.
 * Query neighbours before granting any arm. This prevents a rejected block
 * from carrying a disconnected 5 m spur into the side of a boulevard. */
export function streetAccess(
  input: SurveyInput,
  corridors: readonly Run[],
  original: readonly Run[],
  retained: readonly Run[],
  surface: Surface,
) {
  const legs: Run[] = [],
    taps = new Map<Run, number[]>();
  if (!corridors.length || !retained.length) return { legs, taps };
  const kept = new Set(retained);
  const contextAt = input.contextAt;
  const drawnRoads = new Set(input.map.features.flatMap(f =>
    f.kind === "line" && f.role === "road" && !f.id.startsWith("~auto:") ? [f.id] : []));
  // Repeated lattice evaluations are bit-identical but not referentially
  // equal. Only query a neighbour for the few surviving tap candidates.
  const joint = (p: XZ) =>
    retained.some((s) => (s.a.x === p.x && s.a.z === p.z) || (s.b.x === p.x && s.b.z === p.z));
  const raised = new Set(
    input.map.features.flatMap((f) =>
      f.kind === "line" && f.role === "tram" && f.height ? [f.id] : [],
    ),
  );
  for (const street of original) {
    const d = street.district;
    if (kept.has(street) || !d || street.socket || d.density === 0 || d.pitch < 60) continue;
    for (const road of corridors) {
      if (!touches(street.bounds, road.bounds) || raised.has(road.source)) continue;
      const hit = cut(road.a, road.b, street.a, street.b);
      if (!hit) continue;
      const point = interpolate(road.a, road.b, hit.t);
      const skew = turn(heading(road.a, road.b), heading(street.a, street.b));
      const angle = Math.min(skew, Math.PI - skew);
      if (angle < 1.02) continue;
      const setback = 4.1 + Math.max(road.radius, street.radius) / Math.tan(angle / 2);
      const clearance = setback + Math.max(17, road.radius * 1.75 + 6);
      if (Math.min(distance(point, road.a), distance(point, road.b)) < clearance) continue;
      // A short endpoint approach or another hard crossing already owns
      // this junction box. Never shorten either one to fit a feeder.
      if (
        corridors.some((r) => r !== road && segmentDistance(point, r.a, r.b) < clearance + r.radius)
      )
        continue;
      if (
        surface.wetDistance(point) < setback + 17 ||
        (surface.seaDistance?.(point) ?? Infinity) < setback + 34
      )
        continue;
      for (const p of [street.a, street.b]) {
        if (
          !joint(p) ||
          distance(point, p) < setback + 19 ||
          !within(d.zone.points, point, p, street.radius + 1)
        )
          continue;
        if (
          corridors.some(
            (r) => r !== road && segmentDistance(p, r.a, r.b) < street.radius + r.radius + 3,
          )
        )
          continue;
        const stations = taps.get(road) ?? [];
        // Two diagonal candidates can reach the same carriageway from
        // opposite sides. Reserve both flared mouths before adding either.
        if (
          stations.some(
            (t) =>
              t !== hit.t &&
              Math.abs(t - hit.t) * distance(road.a, road.b) <
                setback + 2.1 * Math.max(road.radius, street.radius) + 8,
          )
        )
          continue;
        if (!stations.includes(hit.t)) stations.push(hit.t);
        taps.set(road, stations);
        // A rejected grid chord cannot support its old full row. This
        // shorter surviving connection can still present a real sidewalk
        // after native junction trim. Keep its provenance separate from a
        // bend redirect, motorway socket, bridge or protected corridor.
        const estate = d.townGrain === "estate" && !street.frontage &&
          !street.overRiver && !street.use && !street.transitOnly;
        // `walks` is signed looking from the original A towards B. The
        // B-side rescue looks back towards the tap, so copying this tuple
        // would move the entire sidewalk across the carriageway. Retain the
        // same real frontage (including an explicit no-walk bank) when the
        // reclaimed piece joins a Director avenue in modern Russia. Macro
        // corridors keep their established frontage programme; this does
        // not claim a street across a regional seam or onto transit stock.
        const walks = street.walks;
        const reverseWalks = p === street.b && walks && walks[0] !== walks[1] && drawnRoads.has(road.source) &&
          contextAt &&
          [p, interpolate(p, point, 0.5), point].every(q => regionalAsphalt(contextAt(q)));
        legs.push({
          ...street,
          ...(reverseWalks && { walks: [walks[1], walks[0]] as const }),
          ...(estate && { frontage: "estate-feeder" as const }),
          id: address(street.id, "feed", station(p)),
          ...sweep(p, point, street.radius),
          socket: true,
        });
      }
      break;
    }
  }
  return { legs, taps };
}
