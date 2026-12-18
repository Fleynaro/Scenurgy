import type { Issue, Line, Surface, XZ } from "../contracts";
import { inBounds, pointInPolygon, segmentDistance } from "../core";
import { expand, touches } from "../core/spatial";
import type { District, Run, SurveyInput } from "./district";
import {
  address,
  crosses,
  cut,
  distance,
  heading,
  hits,
  interpolate,
  sweep,
  within,
} from "./metric";

import { mouthSetback, station, trim, turn } from "./junction";
import { regionalAsphalt } from "./street-finish";
export { station, turn };

/** @param line - Admitted polyline. @returns Only genuinely necessary knots.
 * Half a millimetre of quantization noise is allowed for triangulated joins;
 * never replace an intentional corner by the chord across a bend. */
function knots(line: Line) {
  const points: XZ[] = [];
  for (const p of line.points) {
    const a = points.at(-2),
      b = points.at(-1);
    if (a && b && segmentDistance(b, a, p) < 0.0005) points.pop();
    points.push(p);
  }
  return points;
}

/** @param input - Bounded map. @returns Complete source segments, not one
 * record per page travelled. Long spans are subdivided analytically later. */
export function strokes(input: SurveyInput) {
  const demand = expand(input.bounds, 384);
  const runs: Run[] = [];
  for (const line of input.map.features) {
    if (line.kind !== "line" || (line.role !== "road" && line.role !== "tram")) continue;
    const points = knots(line),
      width = line.width ?? (line.role === "tram" ? (line.height ? 20 : 12) : 7);
    for (const [i, a] of points.entries()) {
      const b = points[i + 1];
      if (!b) continue;
      const band = sweep(a, b, width * 0.5);
      if (!hits(demand, band)) continue;
      // A country road has physical shoulders, not an urban pair of kerbs
      // stretching for kilometres outside a town. Legacy streets keep
      // their context-allocated banks and the signed motor width.
      const rural = line.id.startsWith("~auto:rural-road:") ||
        (line.id.startsWith("~auto:road-continuation:") && width < 13 &&
          // A certified short seam keeps the identical section of its two
          // signed road pieces, including their ordinary walking banks.
          !line.id.endsWith(":short-seam"));
      runs.push({ source: line.id, id: address(line.id, i), ...band, width, hard: true,
        ...(rural && { walks:[0,0] as const }) });
      if (runs.length > 256) throw new RangeError("Too many road spans near one demand");
    }
  }
  return runs;
}

/** Use the same clearance test to price a hub as to commit its arms: a
 * rejected acute-angle side street must not inflate the required cut. */
export function clearsStreet(s: Run, r: Run) {
  if (!touches(s.bounds, expand(r.bounds, 3))) return true;
  for (const p of [s.a, s.b]) {
    const joint = station(p);
    if (joint !== station(r.a) && joint !== station(r.b)) continue;
    const a = joint === station(r.a) ? r.b : r.a,
      b = p === s.a ? s.b : s.a;
    return turn(heading(p, a), heading(p, b)) > 1.01;
  }
  return !crosses(s, sweep(r.a, r.b, r.radius + 2.5));
}

/** @param fit - Proposed extension between two measured native junctions.
 * @param other - Existing, unsplit carriageway the extension might cross.
 * @param start - Pavement already owed to the start junction (m).
 * @param end - Pavement already owed to the receiving junction (m).
 * @returns Whether the asphalt stays clear, or can pay for a distinct real
 * crossing. A sidewall grazing a road is not permission to mate its centre. */
function crossingFits(fit: Run, other: Run, start: number, end: number) {
  if (!crosses(fit, other)) return true;
  const hit = cut(fit.a, fit.b, other.a, other.b);
  if (!hit) return false;
  const p = interpolate(fit.a, fit.b, hit.t);
  const angle = turn(heading(fit.a, fit.b), heading(other.a, other.b));
  const reach = 2 + mouthSetback(Math.max(fit.radius, other.radius), Math.min(angle, Math.PI - angle));
  // These are the same radial cuts and 2 m straight section required by
  // native pavement. A valid perpendicular crossing stays a crossing.
  return distance(fit.a, p) >= start + reach && distance(fit.b, p) >= end + reach &&
    distance(other.a, p) >= reach && distance(other.b, p) >= reach;
}

/** @param a - One end of an incoming road. @param b - Earlier station.
 * @param town - Destination selected by geometry, not source identity.
 * @param streets - Candidate locations which already connect to another street.
 * @param input - Existing hard ground reservations. @param road - Incoming width.
 * @param surface - Shared frontage grading profile.
 * @param fixed - Fixed corridors against which new crossings must prove clearance.
 * @returns A service approach to the nearest compatible hub. A small turn is
 * cheaper than a large one. Avoid bridges for optional last-mile branches. */
function approach(
  a: XZ,
  b: XZ,
  town: District,
  streets: readonly Run[],
  input: SurveyInput,
  road: Run,
  surface: Surface,
  fixed: readonly Run[],
) {
  const angle = heading(b, a);
  const nodes = new Map<string, XZ>();
  for (const r of streets) {
    if (r.district !== town || r.socket) continue;
    nodes.set(station(r.a), r.a);
    nodes.set(station(r.b), r.b);
  }
  if (nodes.has(station(a))) return;
  const candidates = [...nodes.values()]
    .map((p) => {
      const len = distance(p, a),
        bend = turn(angle, heading(a, p));
      return { p, len, bend, score: len * (1 + bend * 0.88) };
    })
    .filter(({ len, bend }) => len >= Math.max(21, road.width * 1.55) && len < 135 && bend < 1.99)
    .sort((a, b) => a.score - b.score || a.p.x - b.p.x || a.p.z - b.p.z);
  for (const { p } of candidates) {
    const corridor = sweep(a, p, road.radius);
    if (input.reservations.some((r) => hits(r.bounds, corridor))) continue;
    if (!within(town.zone.points, a, p, 0.05)) continue;
    if (!town.fringe.street(corridor)) continue;
    if (surface.wetDistance(interpolate(a, p, 0.5)) < road.radius + 7) continue;
    const adj = streets.filter(
      (r) =>
        r.district === town &&
        (r.a === p || r.b === p || station(r.a) === station(p) || station(r.b) === station(p)),
    );
    const surviving = adj.some((r) => {
      const q = station(r.a) === station(p) ? r.b : r.a;
      return turn(heading(p, a), heading(p, q)) > 1.2 && !crosses(road, r);
    });
    if (!surviving) continue;
    const fit = { ...road, ...corridor, id: address(road.id, "approach", station(a)) };
    const kept = adj.filter((r) => clearsStreet(r, road) && clearsStreet(r, fit));
    if (!kept.length) continue;
    // A nominal distance alone cannot pay for two oblique cuts. Skip an
    // optional outlet before it consumes the last 2 m of asphalt or causes
    // the mandatory course to fail; never move the author's actual endpoint.
    const mouths = trim([road, fit, ...kept]);
    const at = (q: XZ) => mouths.get(station(q))?.radius ?? 0;
    const start = at(a), end = at(p);
    if (distance(a, p) - start - end < 2.01) continue;
    if (fixed.some(other => other !== road && !crossingFits(fit, other, start, end))) continue;
    return fit;
  }
  return undefined;
}

// Subdivision does not need to cut a separate segment at its existing ends.
const splitMargin = 1e-7;

/** @param run - The authored street with one endpoint under consideration.
 * @param end - Its original endpoint, never a point displaced to the kerb.
 * @param authored - Other actual Director roads in the same signed window.
 * @returns True when the native subdivision will attach this endpoint to
 * another road's interior. A near miss, collinear overlap or crossing far
 * from the endpoint does not count as a receiving road. Shared end nodes
 * are already handled by the ordinary degree check in `stitch`. */
function alreadyAttached(run: Run, end: XZ, authored: readonly Run[]) {
  const key = station(end);
  return authored.some((other) => {
    if (other.source === run.source || !touches(run.bounds, other.bounds)) return false;
    const joint = cut(run.a, run.b, other.a, other.b);
    if (!joint || joint.u <= splitMargin || joint.u >= 1 - splitMargin) return false;
    // Use the receiver's actual subdivision point and its micrometre key.
    // Width overlap or even a near-terminal crossing is not an exact mate.
    return station(interpolate(other.a, other.b, joint.u)) === key &&
      station(interpolate(run.a, run.b, joint.t)) === key;
  });
}

/** @param base - Uncut drawing. @param towns - Occupied zones. @param streets - Generated grid.
 * @param input - Active spatial envelope. @param surface - Shared terrain query.
 * @param privateTerminals - Preflighted rail-only continuations of a drawn
 * line. Their reserved land and independent motor frontage are already
 * certified. Do not invent a competing approach through the depot fence.
 * @returns The path extended into a real street graph plus retained secondary
 * streets. When an inferred arm conflicts it yields to the authored strip;
 * never draw two surfaces through one another to simulate an intersection. */
export function stitch(
  base: readonly Run[],
  towns: readonly District[],
  streets: readonly Run[],
  input: SurveyInput,
  surface: Surface,
  privateTerminals?: ReadonlySet<string>,
) {
  const linked = [...base];
  const drawnRoads = new Set(input.map.features.flatMap(f =>
    f.kind === "line" && f.role === "road" && !f.id.startsWith("~auto:") ? [f.id] : []));
  const authored = base.filter(r => drawnRoads.has(r.source));
  const fixed = new Set(
    input.map.features.flatMap((f) =>
      f.kind === "area" && f.enclosure ? [f.enclosure.approach] : [],
    ),
  );
  const ends = new Map<string, number>();
  for (const run of base)
    for (const p of [run.a, run.b]) ends.set(station(p), (ends.get(station(p)) ?? 0) + 1);
  // A 135 m terminal branch may feed a hub whose approach trim is
  // visible up to 105 m into the neighbour. Survey both on both pages.
  const area = expand(input.bounds, 245);
  for (const run of base) {
    // The rural pair has already paid for a direct native mouth at each
    // accounting station. Do not invent a second city approach past it.
    if (run.source.startsWith("~auto:rural-road:town-pair:")) continue;
    for (const [a, b] of [
      [run.a, run.b],
      [run.b, run.a],
    ] as const) {
      if (run.socket || ends.get(station(a)) !== 1 || !inBounds(area, a) || fixed.has(run.source) ||
        privateTerminals?.has(station(a))) continue;
      const town = towns.find((t) => pointInPolygon(a, t.zone.points));
      if (!town) continue;
      const local = input.contextAt?.(a);
      // A Director's modern Russian T is already connected before it is
      // split into geometry. Adding an inferred continuation here can turn
      // it into a four-way hub, or consume both of a wide avenue's mouths.
      // Keep genuine free ends and other regions on their existing rules.
      if (local && regionalAsphalt(local) && drawnRoads.has(run.source) &&
        alreadyAttached(run, a, authored)) continue;
      // The simplifier legitimately removes straight-through knots. A lane
      // ending on that same hard chord already has a receiving street: let
      // subdivide cut the T instead of extending a spur through the opposite
      // frontage. Keep the established circulation of older maps unchanged.
      if (
        input.protectedLand?.([a]) &&
        (town.zone.context?.tradition ?? input.map.context?.tradition) === "warm-masonry" &&
        base.some((r) => r !== run && segmentDistance(a, r.a, r.b) < 1e-7)
      )
        continue;
      const strict = local && regionalAsphalt(local) && drawnRoads.has(run.source);
      const fit = approach(a, b, town, streets, input, run, surface, strict ? base : []);
      if (fit) linked.push(fit);
    }
  }
  // The generated arms are snapped only at the chosen hub. A competing
  // nearly parallel arm would fold its inner sidewalk through the junction.
  let kept = streets.filter((s) => linked.every((r) => clearsStreet(s, r)));
  // At a drawn historic quarter a terminal with no connection to the
  // street graph cannot support a row of doors. Some are two-link elbows:
  // a shared blind end alone does not connect them to a receiving street.
  // Bound the search to TWO pitches so that it remains inside the common
  // neighbour halo. Do not infer global connectivity from a clipped survey.
  const laidOut = new Set(
    towns.filter(
      (town) =>
        // Inter-wall reserves can strand an inferred outlet just outside
        // either belt, regardless of the internal house tradition.
        (!!town.zone.enclosure ||
          (town.zone.context?.tradition ?? input.map.context?.tradition) === "warm-masonry") &&
        (town.zone.context?.era ?? input.map.context?.era) === "medieval" &&
        base.some(
          (line) =>
            pointInPolygon(line.a, town.zone.points) || pointInPolygon(line.b, town.zone.points),
        ),
    ),
  );
  if (laidOut.size) {
    const peers = new Map<string, Run[]>();
    // Linked includes the authored roads, even without an added connector.
    for (const row of [...linked, ...kept])
      for (const v of [row.a, row.b]) {
        const key = station(v);
        const links = peers.get(key);
        if (links) links.push(row);
        else peers.set(key, [row]);
      }
    kept = kept.filter((root) => {
      if (!root.district || !laidOut.has(root.district)) return true;
      const short = new Set([root]);
      for (const row of short)
        for (const v of [row.a, row.b])
          for (const peer of peers.get(station(v)) ?? []) {
            if (peer.district !== root.district) return true;
            short.add(peer);
            if (short.size > 2) return true;
          }
      return false;
    });
  }
  // Only one lateral/continuation span may follow a direct outlet from a
  // core. A reserve, sea inlet or a hard stroke can sever an entire outer
  // street. Drop that street rather than surrounding it with orphan yards.
  // One-neighbour dependence stays inside the signed survey window.
  if (!towns.some((town) => town.fringe.reach)) return { linked, kept };
  const outlets = new Set<string>();
  const remote = new Set<Run>();
  for (const run of kept) {
    const district = run.district;
    if (!district?.fringe.reach) continue;
    const a = district.fringe.gap(run.a) > 0;
    const b = district.fringe.gap(run.b) > 0;
    if (a && b) remote.add(run);
    else if (a || b) outlets.add(station(a ? run.a : run.b));
  }
  return {
    linked,
    kept: kept.filter(
      (run) => !remote.has(run) || outlets.has(station(run.a)) || outlets.has(station(run.b)),
    ),
  };
}

/** @param input - Visible page. @param paths - Precise, full-length corridors.
 * @param taps - Fitted street sockets on the uncut hard spans.
 * @param issues - Source-attributed mandatory failures. @returns Split
 * intervals at true same-grade joints. Distinct IDs cannot hide coincident
 * lanes; no link is made merely because two expanded boxes touch. */
export function subdivide(
  input: SurveyInput,
  paths: readonly Run[],
  issues: Issue[],
  taps?: ReadonlyMap<Run, readonly number[]>,
) {
  const spans: Run[] = [];
  for (const r of paths) {
    const cuts = [0, 1, ...(taps?.get(r) ?? [])];
    const len = distance(r.a, r.b);
    for (const other of paths) {
      if (other === r || !touches(r.bounds, other.bounds)) continue;
      const hit = cut(r.a, r.b, other.a, other.b);
      if (hit) {
        if (hit.t > splitMargin && hit.t < 1 - splitMargin) cuts.push(hit.t);
      } else if (
        r.id < other.id &&
        crosses(r, other) &&
        ![r.a, r.b].some((p) => [other.a, other.b].some((q) => station(p) === station(q))) &&
        hits(input.bounds, r) &&
        hits(input.bounds, other)
      ) {
        issues.push({
          code: "conflict",
          message: "Overlapping road courses: " + r.source + " and " + other.source,
          source: r.source,
          bounds: r.bounds,
        });
      }
    }
    cuts.sort((a, b) => a - b);
    for (const [i, t] of cuts.entries()) {
      const u = cuts[i + 1];
      if (u === undefined || (u - t) * len < 1e-6) continue;
      const a = interpolate(r.a, r.b, t),
        b = interpolate(r.a, r.b, u);
      const strip = sweep(a, b, r.radius);
      if (hits(expand(input.bounds, 210), strip))
        spans.push({
          ...r,
          ...strip,
          baseline: { id: r.id, a: r.a, b: r.b },
          id: address(r.id, station(a), station(b)),
        });
    }
  }
  return spans;
}
