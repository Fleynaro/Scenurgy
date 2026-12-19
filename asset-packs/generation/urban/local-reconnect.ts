import type { Surface, XZ } from "../contracts";
import { laneEnvelope } from "../core/era";
import { inBounds, segmentDistance } from "../core/geometry";
import { expand, featureWidth } from "../core/spatial";
import type { Run, SurveyInput } from "./district";
import { mouthSetback, station, trim, turn } from "./junction";
import { address, crosses, cut, distance, heading, hits, interpolate, occupies, offset, sweep, within } from "./metric";
import { allocate } from "./projection";
import { regionalAsphalt } from "./street-finish";
import { clearsStreet } from "./strokes";
import type { Sweep } from "./types";

const maxReach = 76;
const probeOffsets = [0, -5, 5, -10, 10, -15, 15, -20, 20, -25, 25, -30, 30];
type Candidate = { feeder: Run; receiver: Run; joint: XZ; length: number; room: number;
  inboundTrim: number; receiverTrim: number; cost: number };

/** @returns Existing, along-street metres to the proposed interior tee.
 * Missing support in the bounded neighbourhood is not evidence for a link.
 * An already short alternative needs no second corridor over the same land. */
function detour(
  start: XZ, receiver: Run, joint: XZ, graph: ReturnType<typeof trim>, limit: number,
) {
  const targets = new Map([
    [station(receiver.a), distance(receiver.a, joint)],
    [station(receiver.b), distance(receiver.b, joint)],
  ]);
  const startKey = station(start), settle = new Map([[startKey, 0]]), frontier = new Map(settle);
  let shortest = Infinity;
  while (frontier.size) {
    let current: string | undefined, best = Infinity;
    for (const [key, cost] of frontier) if (cost < best) { current = key; best = cost; }
    if (current === undefined || best > limit || best >= shortest) break;
    frontier.delete(current);
    const remaining = targets.get(current);
    if (remaining !== undefined) shortest = Math.min(shortest, best + remaining);
    const node = graph.get(current);
    if (!node) continue;
    for (const { toward, run } of node.arms) {
      if (run.transitOnly || run.overRiver || (run.use === "ramp" && current !== station(run.a))) continue;
      const key = station(toward);
      const price = best + distance(node.p, toward);
      if (price > limit || price >= shortest || price >= (settle.get(key) ?? Infinity)) continue;
      settle.set(key, price);
      frontier.set(key, price);
    }
  }
  return shortest;
}

/** @returns The surveyed paved margin and swept lanes keep the Director's
 * reserve, native separation, dry level grade and regional context. A drawn
 * field or tram reservation isn't available merely because it is empty. */
function permitted(
  input: SurveyInput, surface: Surface, a: XZ, b: XZ, radius: number,
  inboundTrim: number, receiverTrim: number,
) {
  const outer = sweep(a, b, radius + 1.25);
  if (input.protectedLand?.(laneEnvelope(a, b, radius + 1.25))) return false;
  const ends = [sweep(a, a, inboundTrim + 1), sweep(b, b, receiverTrim + 1)];
  if (input.reservations.some(r => hits(r.bounds, outer) || ends.some(p => hits(r.bounds, p)))) return false;
  for (const feature of input.map.features) {
    if (feature.kind === "area" && (feature.required?.length || feature.enclosure ||
      feature.role === "field" || feature.role === "forest") &&
      [outer, ...ends].some(run => occupies(feature.points, run))) return false;
    if (feature.kind === "point" && feature.need &&
      [outer, ...ends].some(run => segmentDistance(feature.at, run.a, run.b) <
        run.radius + Math.hypot(feature.width ?? 12, feature.depth ?? 12) / 2)) return false;
    if (feature.kind === "line" && feature.role === "tram" &&
      feature.points.some((p, i) => i > 0 && [outer, ...ends].some(run =>
        crosses(run, sweep(feature.points[i - 1]!, p, featureWidth(feature) / 2 + 2))))) return false;
  }
  let low = Infinity, high = -Infinity;
  const n = Math.ceil(distance(a, b) / 6);
  for (let i = 0; i <= n; ++i) {
    const p = interpolate(a, b, i / n);
    const c = input.contextAt?.(p) ?? input.map.context ?? {};
    if (!regionalAsphalt(c) || (c.urbanRelief ?? 0) > 0 ||
      c.landUse === "service" || c.landUse === "industrial" ||
      surface.wetDistance(p) <= radius + 28 ||
      (surface.seaDistance?.(p) ?? Infinity) <= radius + 44 ||
      Math.abs(surface.urbanLiftAt?.(p) ?? 0) > .02) return false;
    const y = surface.groundAt(p);
    low = Math.min(low, y); high = Math.max(high, y);
  }
  return high - low <= .21;
}

/**
 * @param input - Local authority and Director overrides.
 * @param surface - Native wet/grade survey.
 * @param receiver - Existing unmodified, at-grade public carriageway.
 * @param joint - Proposed original-line station, in metres.
 * @param clearance - Distance along the avenue from the native junction lip.
 * @returns True only for continuous, flat, four-lane city stock. An
 * interchange, reduced lane count, pedestrian district or planted banks
 * must not be converted into an avenue entrance just because it is wide.
 */
function keepsAvenue(input: SurveyInput, surface: Surface, receiver: Run, joint: XZ, clearance: number) {
  const along = heading(receiver.a, receiver.b);
  const section = { from: 0, to: 1, width: receiver.width,
    ...(receiver.walks && { walks: receiver.walks }) };
  for (const u of [-clearance, 0, clearance]) {
    const at = offset(joint, along, 0, u);
    const c = input.contextAt?.(at) ?? input.map.context ?? {};
    const lanes = allocate(section, c);
    if (lanes.lanes !== 4 || lanes.laneWidth < 3 || surface.wetDistance(at) <= receiver.radius + 20 ||
        (surface.seaDistance?.(at) ?? Infinity) <= receiver.radius + 42) return false;
    // Qualify both sidewalks, not only the arterial's centre. The
    // authored cross-section stays unchanged even where the context ends.
    for (const lateral of [-receiver.radius, 0, receiver.radius]) {
      const bank = offset(at, along, lateral, 0);
      const context = input.contextAt?.(bank) ?? c;
      if (!regionalAsphalt(context) || context.urbanDetail === 0 ||
          (context.urbanRelief ?? 0) !== 0 || Math.abs(surface.urbanLiftAt?.(bank) ?? 0) > .02)
        return false;
    }
  }
  return true;
}

/** @param input - Page-local source authority and protected parcels.
 * @param surface - Signed wet and grade fields, in world metres.
 * @param original - Full local chords that passed the initial land survey.
 * @param retained - Subset surviving the authoritative sources and shortcuts.
 * @param edges - Motor/rail projection before native cuts and turnarounds.
 * @param tram - Already allocated shared or exclusive rail corridors.
 * @param structural - Separate interchange footprint sweeps.
 * @returns The unmodified array unless a real interrupted local street can
 * reach an existing public collector or four-lane avenue. The new side street uses a full native
 * T, not intersecting painted meshes, and never moves a Director station. */
export function closeInterruptedStreets(
  input: SurveyInput, surface: Surface, original: readonly Run[], retained: readonly Run[],
  edges: Run[], tram: ReadonlyMap<Run, unknown>, structural: readonly Sweep[],
): Run[] {
  const drawn = new Set(input.map.features.flatMap(f =>
    f.kind === "line" && f.role === "road" && !f.id.startsWith("~auto:") ? [f.id] : []));
  if (!drawn.size || !retained.length) return edges;
  const receivers = edges.filter(r => r.hard && r.baseline && drawn.has(r.source) && r.width >= 10.6 &&
    r.width <= 22 && !r.use && !r.overRiver && !r.transitOnly && !tram.has(r));
  if (!receivers.length) return edges;
  const kept = new Set(retained);
  const lost = original.filter(r => !kept.has(r) && !r.socket);
  const interrupted = new Map<string, Run[]>();
  for (const r of lost) for (const p of [r.a, r.b]) {
    const id = station(p), list = interrupted.get(id) ?? [];
    list.push(r);
    interrupted.set(id, list);
  }
  if (!interrupted.size) return edges;
  const graph = trim(edges), candidates: Candidate[] = [];
  const area = expand(input.bounds, 155);
  // Resolve the same physical station on all owners; no mutable PRNG, demand
  // quadrant quota or nearest feature ID inferred from a page coordinate.
  for (const [id, node] of graph) {
    if (node.arms.length !== 1 || !inBounds(area, node.p)) continue;
    const { p } = node, { run: source, toward, angle: towardAngle } = node.arms[0]!;
    if (!kept.has(source) || source.width < 7.8 || source.width > 9.5 || source.socket ||
      source.use || source.overRiver || source.transitOnly || tram.has(source) ||
      !source.district || source.district.pitch < 60 || source.district.density < .28) continue;
    const district = source.district;
    // Restore only a road direction displaced by a drawn public corridor;
    // leave estate ends, hills, forest margins and intentional rural stubs.
    if (!interrupted.get(id)?.some(r => receivers.some(to => !clearsStreet(r, to)))) continue;
    const farTrim = graph.get(station(toward))?.radius ?? 0;
    const sourceRoom = distance(p, toward) - farTrim;
    const max = Math.min(maxReach, district.pitch * 1.07);
    const possible: Candidate[] = [];
    for (const receiver of receivers) {
      if (segmentDistance(p, receiver.a, receiver.b) > max) continue;
      const bearing = heading(receiver.a, receiver.b), length = distance(receiver.a, receiver.b);
      const p0 = (p.x - receiver.a.x) * Math.sin(bearing) + (p.z - receiver.a.z) * Math.cos(bearing);
      const examined = new Set<number>();
      for (const shift of probeOffsets) {
        const s = Math.max(13, Math.min(length - 13, p0 + shift));
        if (s < 13 || length - s < 13 || examined.has(s)) continue;
        examined.add(s);
        const joint = interpolate(receiver.a, receiver.b, s / length);
        const reach = distance(p, joint);
        if (reach < 23 || reach > max || !within(district.zone.points, p, joint, source.radius + 11)) continue;
        const direction = heading(p, joint), inAngle = turn(towardAngle, direction),
          skew = turn(bearing, direction), along = Math.min(skew, Math.PI - skew);
        if (inAngle < 2.05 || along < 1.04 ||
          // Preserve the identity of any intersected native line. A feasible
          // junction is never justified by jumping another carriageway.
          !cut(receiver.a, receiver.b, p, joint)) continue;
        const inboundTrim = mouthSetback(source.radius, Math.min(inAngle, Math.PI / 2));
        const receiverTrim = mouthSetback(Math.max(receiver.radius, source.radius), along);
        const remain = reach - inboundTrim - receiverTrim;
        const avenue = receiver.width >= 17;
        // A broad artery needs a real block of full-width carriageway
        // behind both deflected corners, not two immediately adjacent
        // cutbacks fighting for the same sidewalk and through lanes.
        const receivingRoom = avenue ? receiver.width : 5.5;
        if (remain < (avenue ? source.width + 2 : 5.5) || sourceRoom - inboundTrim < 5.5 ||
          s - receiverTrim - (graph.get(station(receiver.a))?.radius ?? 0) < receivingRoom ||
          length - s - receiverTrim - (graph.get(station(receiver.b))?.radius ?? 0) < receivingRoom) continue;
        if (avenue && !keepsAvenue(input, surface, receiver, joint, receiverTrim + receivingRoom / 2)) continue;
        const band = sweep(p, joint, source.radius + 1.25);
        if (edges.some(r => r !== source && r !== receiver && (
          crosses(band, r) || segmentDistance(p, r.a, r.b) < inboundTrim + r.radius ||
          segmentDistance(joint, r.a, r.b) < receiverTrim + r.radius
        )) || structural.some(r => crosses(band, r)) ||
          !permitted(input, surface, p, joint, source.radius, inboundTrim, receiverTrim)) continue;
        const walks = source.walks;
        const reverse = station(source.a) === id;
        const feeder: Run = {
          ...sweep(p, joint, source.radius), width: source.width, source: source.source,
          id: address("recovered-local", source.id, id, receiver.baseline!.id, station(joint)),
          ...(walks && { walks: reverse ? [walks[1], walks[0]] : walks }),
          socket: true, district,
        };
        possible.push({ feeder, receiver, joint, length: reach, room: remain, inboundTrim, receiverTrim,
          cost: reach + 13 * (Math.PI / 2 - along) + 5 * (Math.PI - inAngle) });
      }
    }
    possible.sort((a, b) => a.cost - b.cost || b.room - a.room ||
      (a.feeder.id < b.feeder.id ? -1 : a.feeder.id > b.feeder.id ? 1 : 0));
    for (const option of possible) {
      const old = detour(p, option.receiver, option.joint, graph, 520);
      if (old < Infinity && old > Math.max(option.length * 2.15, option.length + 65)) {
        candidates.push(option);
        break;
      }
    }
  }
  if (!candidates.length) return edges;
  // Two candidates don't get to spend the same untouched collector length.
  // Resolve conflicts symmetrically; a different page enumeration cannot
  // award the throat to one proposal but cut two on the next page.
  const chosen = candidates.filter(a => !candidates.some(b => b !== a &&
    (a.receiver === b.receiver ||
     crosses(sweep(a.feeder.a, a.feeder.b, a.feeder.radius + 1), b.feeder) ||
     [a.feeder.a, a.joint].some((p, i) => [b.feeder.a, b.joint].some((q, j) =>
       distance(p, q) < (i ? a.receiverTrim : a.inboundTrim) + (j ? b.receiverTrim : b.inboundTrim) + 4)))));
  if (!chosen.length) return edges;
  const stations = new Map(chosen.map(c => [c.receiver, c.joint]));
  return [...edges.flatMap(r => {
    const at = stations.get(r);
    if (!at) return [r];
    return [[r.a, at], [at, r.b]].map(([a,b]) => ({
      ...r, ...sweep(a!, b!, r.radius), id: address(r.baseline!.id, station(a!), station(b!)),
    }));
  }), ...chosen.map(c => c.feeder)];
}
