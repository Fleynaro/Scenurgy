import type { Bounds, Issue, XZ, Surface } from "../contracts";
import { authoredDepots } from "./authored-depot";
import type { Depot } from "./depot";
import { services } from "./service";
import type { District, Run, SurveyInput } from "./district";
import { distance, heading, hits, interpolate } from "./metric";
import { mouthSetback, turn } from "./junction";
import { station } from "./strokes";
import type { TramCourse } from "./types";
import { allocate } from "./projection";
import { raisedRailMotorPartition, raisedRailRoadEnvelope, type RaisedRailMotorPartition } from "@scenurgy/routes-pack/roadway";

/** Distance from the original line start, not from the clipped owner.
 * A later crossing may cut a road in two but must not restart its climb. */
interface Approach {
  readonly id: string;
  readonly start: number;
  readonly length: number;
  readonly width: number;
  readonly height: number;
  readonly roadBands?: true;
  readonly automatic?: true;
  readonly garage?: true;
  /** Along a signed grid edge the service may run against address order. */
  readonly reverseLength?: number;
  readonly first?: boolean;
  readonly last?: boolean;
}

/**
 * @param points - Whole admitted authored stroke, not its page-clipped runs.
 * @param width - Unchanged corridor width (m). @param shoulder - Native
 * shoulder outside each motor lane (m). @param fit - Original signed bands.
 * @returns Whether every authored two-mouth bend fits a conservative stock
 * enclosure. At the bald ends of a simple bend the two radius vectors share
 * a bisector. The quadratic departs from their chord by at most
 * R sin(delta/2) / 2; the projected transverse stock has cos(delta/2) of its
 * original width. Never assume the extra berth of a crossing on other pages.
 */
function hasRaisedRoadTurnRoom(
  points: readonly XZ[], width: number, shoulder: number, fit: RaisedRailMotorPartition,
) {
  const first = points[0], last = points.at(-1);
  const closed = !!first && !!last && station(first) === station(last);
  const ring = closed ? points.slice(0, -1) : points;
  const r = mouthSetback(width * 0.5, Math.PI / 2);
  for (const [i, b] of ring.entries()) {
    const a = ring[i - 1] ?? (closed ? ring.at(-1) : undefined);
    const c = ring[i + 1] ?? (closed ? ring[0] : undefined);
    if (!a || !c) continue;
    const deflection = turn(heading(a, b), heading(b, c));
    const c0 = Math.cos(deflection / 2), drift = r * Math.sin(deflection / 2) / 2;
    if (Math.cos(deflection) < 0.73 ||
        fit.reserve * c0 - drift < raisedRailRoadEnvelope.deckHalf + raisedRailRoadEnvelope.safety ||
        (fit.laneWidth + shoulder) * c0 < raisedRailRoadEnvelope.lane) return false;
  }
  return true;
}

/** @param input - Fully admitted sources and a stable centre survey.
 * @param surface - Terrain survey. @param towns - Local district candidates.
 * @param drawing - Only original strokes, not optional last-mile connectors.
 * @param runs - Edges split by incident streets, before physical setback.
 * @param area - Visibility window. @param issues - Explicit refusals.
 * @param campuses - Preflighted signed terminations with independent motor access.
 * @returns Transit associated with the same roads that reserve urban ground.
 * Survey collector circuits around dense cores. No service follows a slip,
 * isolated block or a wet bank. An authored service replaces the defaults. */
export function tramPlan(
  input: SurveyInput,
  surface: Surface,
  towns: readonly District[],
  drawing: readonly Run[],
  runs: readonly Run[],
  area: Bounds,
  issues: Issue[],
  campuses: readonly Depot[],
) {
  const { map } = input;
  const plan = new Map<Run, Approach>();
  const authored = new Map<string, Map<string, Approach>>();
  for (const line of map.features) {
    if (line.kind !== "line" || line.role !== "tram") continue;
    const length = line.points.reduce((s, p, i) => s + distance(p, line.points[i - 1] ?? p), 0);
    const height = line.height ?? 0;
    const width = line.width ?? (height ? 20 : 12);
    // Authored raised stock currently uses the modern default transverse
    // section. Apply the same physical fit at projection in local context.
    // The signed width fixes both edges. The old general-road lane count
    // is inferred, so the native survey can spend spare guiding reserve on
    // the two outer lanes. Insufficient room or curvature is still reported.
    const section = height > 0 ? allocate({ width, from: 0, to: 1 }) : undefined;
    const fit = section?.lanes !== undefined && section.laneWidth !== undefined
      ? raisedRailMotorPartition(section.lanes, section.laneWidth, true) : undefined;
    const roadBands = !!section && !!fit && hasRaisedRoadTurnRoom(line.points, width, section.shoulder ?? 0, fit);
    const anchors = new Map<string, Approach>();
    let start = 0;
    for (const [i, p] of line.points.entries()) {
      start += distance(p, line.points[i - 1] ?? p);
      // A closing point belongs to the end of the previous span and to
      // the beginning of the very first. Do not overwrite station zero.
      if (anchors.has(station(p))) continue;
      anchors.set(station(p), {
        id: line.id,
        start,
        length,
        height,
        width,
        ...(roadBands && { roadBands: true }),
      });
    }
    if (height > 0 && length < 40 * height + 40) {
      issues.push({
        code: "unsupported",
        source: line.id,
        message:
          "Raised tram line needs two graded approaches (20 times the rise each) and a 40 m deck.",
      });
      continue;
    }
    if (height > 0 && !roadBands) issues.push({
      code: "unsupported",
      source: line.id,
      message: fit
        ? "Raised tram bend cannot retain the full outer motor envelope at the drawn width; ease the authored turn."
        : "Raised tram corridor cannot retain two 3.30 m outer motor lanes clear of its guideway at the drawn width.",
    });
    authored.set(line.id, anchors);
  }
  const originals = new Set(drawing.map((r) => r.id));
  const count = new Map<string, number>();
  const keyOf = (p: XZ, service: string) => service + "@" + station(p);
  const automatic = new Map<string, Approach>();
  const campusSources = new Set(campuses.map(site => site.line));
  const remaining = authoredDepots(input, surface, runs).filter(site => !campusSources.has(site.line));
  const acceptedAuthored = [...campuses, ...remaining].filter(site => {
    const anchor = authored.get(site.line)?.get(station(site.siding.a));
    if (!anchor || !hits(area, site.siding)) return false;
    const lead = site.siding;
    automatic.set(lead.id, {
      ...anchor,
      garage: true,
      start: anchor.length,
      length: anchor.length + distance(lead.a, lead.b),
    });
    return true;
  });
  const routes = services(input, surface, towns);
  for (const service of routes) {
    let start = 0;
    const lead = service.depot?.siding;
    const yard = lead ? distance(lead.a, lead.b) : 0;
    const length = service.path.reduce((sum, r) => sum + distance(r.a, r.b), yard);
    if (lead) {
      const inbound = !!service.depot?.entry;
      automatic.set(lead.id, {
        id: service.id,
        automatic: true,
        garage: true,
        start: inbound ? 0 : length - yard,
        width: lead.width,
        length,
        height: 0,
        ...(inbound && { reverseLength: yard }),
      });
      if (inbound) start = yard;
    }
    for (const { a, b, edge } of service.path) {
      const metres = distance(a, b);
      automatic.set(edge.id, {
        id: service.id,
        automatic: true,
        start,
        width: edge.width,
        length,
        height: 0,
        ...(station(edge.a) !== station(a) && { reverseLength: metres }),
      });
      start += metres;
    }
  }
  const depots = [
    ...acceptedAuthored,
    ...routes.flatMap((s) => (s.depot && hits(area, s.depot.siding) ? [s.depot] : [])),
  ];
  const spans = routes.flatMap((s) => (s.bridge && hits(area, s.bridge) ? [s.bridge] : []));
  for (const run of [...runs, ...depots.map((d) => d.siding), ...spans]) {
    const base = run.baseline;
    if (base && originals.has(base.id)) {
      const approach = authored.get(run.source)?.get(station(base.a));
      if (approach) plan.set(run, approach);
    } else {
      const approach = automatic.get(run.id);
      if (approach && hits(area, run)) plan.set(run, approach);
    }
  }
  // Count uncut approaches, not clipped mesh chunks. If a lake or
  // mandatory road interrupts a belt, terminate the affected service
  // before the intersection instead of leaving rails in its centre.
  count.clear();
  for (const [r, t] of plan)
    for (const p of [r.a, r.b]) {
      const key = keyOf(p, t.id);
      count.set(key, (count.get(key) ?? 0) + 1);
    }
  for (const [r, t] of plan)
    plan.set(r, {
      ...t,
      first: count.get(keyOf(r.a, t.id)) === 1,
      last: count.get(keyOf(r.b, t.id)) === 1,
    });
  return { plan, depots, spans };
}

/** @param track - Line station and metre controls. @param first - Start
 * chainage measured along the whole authored chord. @param last - End.
 * @param lower - First trimmed station of this edge. @param upper - Final station.
 * @returns A straight, local-metre segment before provider projection. */
export function spanCourse(
  track: Approach,
  first: number,
  last: number,
  lower: number,
  upper: number,
): TramCourse {
  const left = !!track.first && Math.abs(first - lower) < 1e-5;
  const right = !!track.last && Math.abs(last - upper) < 1e-5;
  const reverse = track.reverseLength;
  const start = track.start + (reverse ? reverse - last : first);
  const half = ((reverse ? -1 : 1) * (last - first)) / 2;
  return {
    id: track.id,
    width: track.width,
    ...(track.garage && { garage: true as const }),
    height: track.height,
    length: track.length,
    ...((reverse ? right : left) && { terminalA: true as const }),
    ...((reverse ? left : right) && { terminalB: true as const }),
    start,
    end: start + (last - first),
    a: { x: 0, z: -half },
    b: { x: 0, z: half },
  };
}

/** @param track - Whole corridor elevation prescription.
 * @param s - Metres from original line origin. @returns Cubic-eased
 * height; 1.5 times rise over 20 rises bounds the tangent to 7.5%.
 * The first and last 20 m remain level for curbside platforms. */
export function tramHeight(track: Pick<TramCourse, "length" | "height">, s: number) {
  if (!track.height) return 0;
  const t = Math.min(1, Math.max(0, (Math.min(s, track.length - s) - 20) / (20 * track.height)));
  return track.height * t * t * (3 - 2 * t);
}

/** Hub slopes and deck panels have the same sampling stations. */
export const tramHubBays = 8;

/** @param track - An open rising or falling tram course over a live road.
 * @param t - Fraction of the actual straight centreline. @returns The
 * installed rail datum; a native deck panel interpolates between precisely
 * these two samples, not the underlying cubic gradient between panels. */
function installedTramHeight(track: TramCourse, t: number) {
  const k = Math.min(tramHubBays - 1, Math.floor(t * tramHubBays));
  const first = tramHeight(track, track.start + (track.end - track.start) * k / tramHubBays);
  const next = tramHeight(track, track.start + (track.end - track.start) * (k + 1) / tramHubBays);
  return first + (next - first) * (t * tramHubBays - k);
}

/** @param plan - Transit membership. @param arms - Surveyed radial legs.
 * @param mouths - Their trimmed endpoints relative to the hub, in arm order.
 * @param p - World centre of the road intersection. @param issues - Invalid crossings.
 * @param aperture - Optional flat-road survey of the native drivable
 * fan; never a request to move either source course or lower its limit.
 * @returns The same track gauge and terminal tangents as the approach spans.
 * A quadratic from trimmed socket to trimmed socket bends through the
 * junction; the radial origin controls its tangent but isn't a hard kink. */
export function hubCourses(
  plan: ReturnType<typeof tramPlan>["plan"],
  arms: readonly { run: Run }[],
  mouths: readonly XZ[],
  p: XZ,
  issues: Issue[],
  aperture?: (course: TramCourse) => readonly [number, number] | undefined,
) {
  const pairs = new Map<
    string,
    { mouth: XZ; chain: number; track: Approach; incoming: boolean }[]
  >();
  for (const [i, { run }] of arms.entries()) {
    const track = plan.get(run),
      mouth = mouths[i];
    if (!track || !mouth) continue;
    const incoming = station(p) === station(track.reverseLength ? run.a : run.b);
    const chain =
      track.start +
      distance(track.reverseLength ? (run.baseline?.b ?? run.b) : (run.baseline?.a ?? run.a), p) +
      (incoming ? -1 : 1) * Math.hypot(mouth.x, mouth.z);
    const group = pairs.get(track.id) ?? [];
    group.push({ mouth, chain, track, incoming });
    pairs.set(track.id, group);
  }
  const result: TramCourse[] = [];
  for (const group of pairs.values()) {
    const a = group.find((arm) => arm.incoming) ?? group[0];
    if (!a) continue;
    const b = group.find((arm) => arm !== a);
    if (!b) continue;
    const track = a.track;
    const start = a.chain;
    const end = b.chain < start ? track.length + b.chain : b.chain;
    const tip = b.mouth;
    if (
      a.mouth.x * tip.x + a.mouth.z * tip.z >
      (track.automatic ? 0.56 : -0.73) * Math.hypot(a.mouth.x, a.mouth.z) * Math.hypot(tip.x, tip.z)
    ) {
      issues.push({
        code: "unsupported",
        source: track.id,
        message: "Tram corner too tight. Add intermediate points to ease the bend.",
      });
      continue;
    }
    const course: TramCourse = {
      id: track.id,
      width: track.width,
      height: track.height,
      length: track.length,
      a: a.mouth,
      b: tip,
      start,
      end,
      hub: true,
      bend: true,
    };
    if (arms.length > 2 && track.height > 0) {
      const low = Math.min(tramHeight(track, start), tramHeight(track, end));
      const high = Math.max(tramHeight(track, start), tramHeight(track, end));
      // The lower street can carry overhead wires. Their full messenger
      // envelope must fit, not just the height of an ordinary road vehicle.
      const clearance = [...pairs.keys()].some((other) => other !== track.id) ? 6.4 : 5.55;
      if (high > 0 && low < clearance) {
        // A branch containing a wire, a branch without separated bands, or
        // a steep/ambiguous site still needs the older whole-hub clearance.
        // Only an ordinary signed road gets the smaller, measured aperture.
        const window = !track.automatic && pairs.size === 1 && group.length === 2 &&
          start >= 0 && end <= track.length && end > start &&
          arms.every(({ run }) => run.hard && !run.socket && !run.overRiver) &&
          group.every(({ track: leg }) => leg.roadBands)
          ? aperture?.(course) : undefined;
        // The open authored profile rises to a plateau, then falls. Its
        // sampled linear stock has no interior minimum below both edges.
        if (!window || Math.min(installedTramHeight(course, window[0]),
          installedTramHeight(course, window[1])) < clearance + 1e-5) {
          issues.push({
            code: "conflict",
            source: track.id,
            message:
              "Tram climb obstructs cross-street headroom; move the junction to the level section.",
          });
          continue;
        }
      }
    }
    result.push(course);
  }
  if (result.filter((track) => track.height > 0).length > 1)
    issues.push({
      code: "conflict",
      message: "Two elevated tram decks cannot share one crossing.",
    });
  return result;
}

/** @param track - Trimmed local course. @param t - Fraction from start to end.
 * @returns Datum and lateral right vector. Shoulders, rails and horizon use
 * one sampled frame so a shift of LOD cannot change track position. */
export function tramFrame(track: TramCourse, t: number) {
  const { a, b, bend } = track;
  const p = bend
    ? { x: a.x * (1 - t) ** 2 + b.x * t * t, z: a.z * (1 - t) ** 2 + b.z * t * t }
    : interpolate(a, b, t);
  const dx = bend ? b.x * t - a.x * (1 - t) : b.x - a.x,
    dz = bend ? b.z * t - a.z * (1 - t) : b.z - a.z;
  const n = Math.hypot(dx, dz);
  const y = tramHeight(track, track.start + (track.end - track.start) * t);
  return { ...p, y, rx: dz / n, rz: -dx / n };
}
