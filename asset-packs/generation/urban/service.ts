import { laneEnvelope } from "../core/era";
import { hasAlternate } from "./alternate";
import { crossTown } from "./river-line";
import { streetAccess } from "./access";
import { hasService } from "./fabric";
import type { Surface, XZ } from "../contracts";
import { boundsOf, dice, inBounds, pointInPolygon } from "../core";
import { expand, touches } from "../core/spatial";
import { districts, type District, type Run, type SurveyInput } from "./district";
import { address, corners, distance, heading, within } from "./metric";
import { station, stitch, strokes, turn } from "./strokes";
import { depotSite, type Depot } from "./depot";

export interface Stop extends XZ {
  score: number;
  links: Map<Stop, Run>;
}
export interface Limb {
  edge: Run;
  a: Stop;
  b: Stop;
}
interface Service {
  id: string;
  path: Limb[];
  closed: boolean;
  depot?: Depot;
  bridge?: Run;
}
const compiled = new WeakMap<object, Map<string, Service | null>>();

/** @param origin - Real station in a connected district graph.
 * @param target - Real destination. @param reserved - Previously visited stations.
 * @returns Cheapest viable path. Streets have positive metric lengths.
 * Frequent turns cost time and a switchback cannot fit the available
 * fan of an intersection. No direct fallback chord is ever inserted. */
function path(origin: Stop, target: Stop, reserved: Set<Stop>) {
  const pending = new Map([[origin, 0]]),
    cost = new Map(pending);
  const prev = new Map<Stop, Limb>();
  while (pending.size) {
    let a: Stop | undefined,
      low = Infinity;
    for (const [v, n] of pending)
      if (n < low) {
        low = n;
        a = v;
      }
    if (!a) break;
    if (a === target) {
      const chain: Limb[] = [];
      let item = prev.get(target);
      while (item) {
        chain.push(item);
        item = prev.get(item.a);
      }
      return chain.reverse();
    }
    pending.delete(a);
    const from = prev.get(a)?.a;
    for (const [b, edge] of a.links) {
      if (b === from || (b !== target && reserved.has(b))) continue;
      const angle = from ? turn(heading(from, a), heading(a, b)) : 0;
      if (angle > 2.09) continue;
      const n = low + distance(a, b) * (1.09 - b.score * 0.06) + (angle > 0.5 ? 28 : 0) * angle;
      if (n >= (cost.get(b) ?? Infinity)) continue;
      pending.set(b, n);
      cost.set(b, n);
      prev.set(b, { edge, a, b });
    }
  }
  return [];
}

/** @param nodes - One reachable component. @param linear - Long and
 * narrow cities benefit from a diametral through service instead of
 * duplicating the same street in reverse to force a ring.
 * @returns A spine or a simple cycle through distinct activity centres.
 * No clock or local paging order participates in route selection. */
function itinerary(nodes: Stop[], linear: boolean) {
  let choices = nodes;
  function choose(weight: (v: Stop) => number) {
    return choices.reduce((a, b) => (weight(a) >= weight(b) ? a : b));
  }
  const first = choose((v) => v.score);
  const far = (v: Stop) => choose((p) => distance(v, p) * (1 + p.score * 0.15));
  const head = far(first),
    tail = far(head);
  const direct = () => path(head, tail, new Set());
  if (linear) return direct();
  // A station with only one way out cannot serve a circuit. Peeling
  // those chains also removes neighbourhood spurs attached to a viable
  // backbone without changing the graph used by a diametral service.
  const degree = new Map(nodes.map((p) => [p, p.links.size]));
  const queue = nodes.filter((n) => n.links.size <= 1);
  for (const leaf of queue) {
    degree.delete(leaf);
    for (const n of leaf.links.keys()) {
      const count = degree.get(n);
      if (!count) continue;
      degree.set(n, count - 1);
      if (count === 2) queue.push(n);
    }
  }
  if (degree.size < 8) return direct();
  choices = [...degree.keys()];
  const a = far(first),
    b = far(a);
  const axis = heading(a, b);
  const reach = (p: Stop) => Math.sin(heading(a, p) - axis) * distance(a, p);
  const c = choose((v) => reach(v) * (1 + v.score * 0.18)),
    d = choose((v) => -reach(v) * (1 + v.score * 0.18));
  // Hubs on opposite banks of the long axis make a broad circuit only
  // where both districts are genuinely reachable. Otherwise try one side.
  for (const anchors of [
    [a, c, b, d, a],
    [a, c, b, a],
    [a, b, d, a],
  ]) {
    if (new Set(anchors).size !== anchors.length - 1) continue;
    const used = new Set(anchors),
      route: Limb[] = [];
    let ok = true;
    for (const [j, end] of anchors.entries()) {
      const start = anchors[j - 1];
      if (!start) continue;
      const section = path(start, end, used);
      if (!section.length) {
        ok = false;
        break;
      }
      route.push(...section);
      for (const r of section) used.add(r.b);
    }
    if (!ok || route.length < 8) continue;
    if (
      route.every(({ a, b }, i) => {
        const next = route[(i + 1) % route.length];
        return next && turn(heading(a, b), heading(b, next.b)) < 2.09;
      })
    )
      return route;
  }
  return direct();
}

/** @param input - Source survey of one finite service area.
 * @param surface - Terrain of this same survey. @param district - Host.
 * @param id - Service identity; independent of seed and streamed page.
 * @returns A selected route over genuinely retained dry streets only.
 * No nested calls to streets(), asset providers or required placements. */
function design(
  input: SurveyInput,
  surface: Surface,
  district: District,
  id: string,
): Service | null {
  const { map, bounds } = input;
  if (hasService(map, district.zone)) return null;
  // Huge drawings fail closed, rather than consuming the whole urban
  // budget to lay optional tracks. Ordinary streets still work there.
  if (
    map.features.filter((f) => f.kind === "area" && (f.role === "city" || f.role === "settlement"))
      .length > 8
  )
    return null;
  const drawing = strokes(input);
  const { towns, runs } = districts(input, surface, drawing);
  const { linked, kept } = stitch(drawing, towns, runs, input, surface);

  const stops = new Map<string, Stop>();
  const districtsHere = map.features.filter((f) => f.kind === "area" && f.role === "district");
  function stop(p: XZ) {
    const key = station(p);
    let v = stops.get(key);
    if (!v) {
      let score = dice(map.seed, id + ":" + key) * 0.84;
      for (const area of districtsHere)
        if (area.kind === "area" && pointInPolygon(p, area.points))
          score += (area.context?.density ?? 0.5) * 1.35;
      const wet = surface.wetDistance(p);
      if (wet > 18 && wet < 125) score += 0.5;
      v = { x: p.x, z: p.z, score: Math.min(4, score), links: new Map() };
      stops.set(key, v);
    }
    return v;
  }
  for (const r of kept) {
    if (r.district?.zone.id !== district.zone.id || r.use || r.width < 10.6 || r.socket) continue;
    if (
      !inBounds(bounds, r.a) ||
      !inBounds(bounds, r.b) ||
      !within(district.zone.points, r.a, r.b, r.radius)
    )
      continue;
    const a = stop(r.a),
      b = stop(r.b);
    a.links.set(b, r);
    b.links.set(a, r);
  }
  // A continuous trans-river line is competitive only if both approaches
  // have passengers and a valid rail path. No fishing for a second path
  // when the far shore, the chord or the service envelope is prohibited.
  if (
    stops.size >= 10 &&
    map.features.some((f) => f.kind === "line" && f.role === "river" && !f.id.startsWith("~auto:"))
  ) {
    const { legs, taps } = streetAccess(input, linked, runs, kept, surface);
    const crossing = crossTown(input, surface, district.zone.id, stops, [
      ...kept,
      ...linked,
      ...legs,
    ]);
    if (crossing) {
      const bridge = hasAlternate(input, surface, crossing.bridge, [...kept, ...legs], linked, taps)
        ? { ...crossing.bridge, transitOnly: true as const }
        : crossing.bridge;
      return { id, path: crossing.path, bridge, closed: false };
    }
  }
  // Split by connectivity before scoring. A high-value but disconnected
  // pair of banks is not an excuse to invent an unplanned crossing.
  const seen = new Set<Stop>();
  let selected: Stop[] = [],
    best = 0;
  for (const root of stops.values()) {
    if (seen.has(root)) continue;
    const component = new Set([root]);
    let weight = 0;
    for (const point of component) {
      seen.add(point);
      point.score += 0.25 * point.links.size;
      weight += 1 + point.score;
      for (const n of point.links.keys()) component.add(n);
    }
    if (weight > best) {
      best = weight;
      selected = [...component];
    }
  }
  if (selected.length < 6) return null;
  const box = boundsOf(district.zone.points),
    w = box.max.x - box.min.x,
    h = box.max.z - box.min.z;
  const route = itinerary(selected, Math.max(w, h) > Math.min(w, h) * 1.64);
  if (route.length < 5) return null;
  const start = route[0],
    end = route.at(-1);
  if (!start || !end) return null;
  const closed = start.a === end.b;
  if (!closed) {
    const active = [...linked, ...runs];
    const depot =
      depotSite(input, surface, active, id, start.edge, start.a, true) ??
      depotSite(input, surface, active, id, end.edge, end.b, false);
    if (depot) return { id, path: route, closed, depot };
  }
  return { id, path: route, closed };
}

/** @param input - Page-local drawing. @param surface - Public sampler.
 * @param towns - Existing signed address frames within demand.
 * @returns Reusable plans for nearby neighbourhoods; a one-page halo
 * never chooses the direction or endpoints of a city service. */
export function services(input: SurveyInput, surface: Surface, towns: readonly District[]) {
  const jobs: Service[] = [];
  const stable = input.transitAt ?? (!input.reservations.length ? surface : input);
  let plans = compiled.get(stable);
  if (!plans) {
    plans = new Map();
    compiled.set(stable, plans);
  }
  // Keep survey and cache independent of the size of a continental polygon.
  // Intercity trains and a live timetable are deliberately not simulated.
  const side = 1040;
  const demand = expand(input.bounds, 210);
  for (const town of towns) {
    if (town.density < 0.65 || town.pitch < 60 || town.radius < 280) continue;
    const orig = town.center;
    const extent = boundsOf(town.zone.points);
    for (
      let i = Math.floor((demand.min.x - orig.x) / side + 0.5);
      i <= Math.floor((demand.max.x - orig.x) / side + 0.5);
      i++
    )
      for (
        let j = Math.floor((demand.min.z - orig.z) / side + 0.5);
        j <= Math.floor((demand.max.z - orig.z) / side + 0.5);
        j++
      ) {
        const center = { x: orig.x + i * side, z: orig.z + j * side };
        const region = expand({ min: center, max: center }, side * 0.5 - 31);
        if (!touches(region, extent)) continue;
        const wide = Math.min(extent.max.x, region.max.x) - Math.max(extent.min.x, region.min.x);
        const deep = Math.min(extent.max.z, region.max.z) - Math.max(extent.min.z, region.min.z);
        if (Math.min(wide, deep) < 250) continue;
        const id = address(town.zone.id, "tram-service", i, j);
        let job = plans.get(id);
        if (job === undefined) {
          const window = input.transitAt?.(region);
          const full: SurveyInput = window
            ? { ...window, ...(input.surveyAt && { surveyAt: input.surveyAt }) }
            : { ...input, bounds: region };
          job = design(full, window?.surface ?? surface, town, id);
          // Do not clip a loop per page. Approve the complete service,
          // including its dry approaches, turnout and terminal at once.
          const land = input.protectedLand;
          if (job && land) {
            const blocked = (r: Run) => land(laneEnvelope(r.a, r.b, r.width / 2 + 1));
            if (
              job.path.some(({ edge }) => blocked(edge)) ||
              (job.bridge && blocked(job.bridge)) ||
              (job.depot &&
                (blocked(job.depot.siding) || land(corners(job.depot.at, job.depot.yaw, 27, 35))))
            )
              job = null;
          }
          if (plans.size >= 48) {
            const oldest = plans.keys().next();
            if (!oldest.done) plans.delete(oldest.value);
          }
          plans.set(id, job);
        }
        if (job) jobs.push(job);
      }
  }
  return jobs;
}
