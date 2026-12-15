import type { Issue, Line, Surface, XZ } from "../contracts";
import { inBounds, pointInPolygon, segmentDistance } from "../core";
import { expand, featureWidth } from "../core/spatial";
import { roadY, type Run, type SurveyInput } from "./district";
import { trim } from "./junction";
import type { Depot } from "./depot";
import { depotFootprint } from "./depot";
import {
  address,
  crosses,
  cut,
  distance,
  heading,
  hits,
  interpolate,
  offset,
  relative,
  sweep,
  within,
} from "./metric";
import { station, turn } from "./strokes";

// Size classes apply only to inferred connections. An authored
// centreline never acquires, loses or moves a socket because of them.
const localLimit = 80;
const districtSpan = {
  riverLimit: 144,
  spacing: 590,
  maxChord: 320,
  minNormal: 0.89,
  width: 12.2,
  shoulder: 42,
  lateral: 170,
  reach: 184,
  // Include both shoulders at a maximum-reach station. Two wide
  // crossings need room for all four cut hubs, even on a meander.
  halo: 194,
  separation: 408,
  exclusion: 320,
};
interface Berth {
  id: string;
  center: XZ;
  width: number;
  yaw: number;
  river: Line;
}
interface Survey {
  edges: readonly Run[];
  tram: { has: (edge: Run) => boolean };
  depots: readonly Depot[];
}
type Scan = (input: SurveyInput, surface: Surface, issues: Issue[]) => Survey;
const cache = new WeakMap<object, Map<string, Run | null>>();

// Arclength belongs to the original waterline, never to its clipped page.
// Project only a local interval into pitch indices, even for a 200 km stroke.
function berths(input: SurveyInput, interval = 365) {
  const c = interpolate(input.bounds.min, input.bounds.max, 0.5);
  const reach = distance(input.bounds.min, input.bounds.max) / 2 + 740;
  const sites: Berth[] = [];
  for (const line of input.map.features) {
    if (line.kind !== "line" || line.role !== "river" || line.id.startsWith("~auto:")) continue;
    const width = featureWidth(line);
    if (width > districtSpan.riverLimit || line.context?.density === 0) continue;
    const total = line.points.reduce((s, b, i) => s + distance(line.points[i - 1] ?? b, b), 0);
    if (total < 90) continue;
    const pitch =
      total /
      Math.max(
        1,
        Math.floor(
          total / (width > localLimit ? Math.max(interval, districtSpan.spacing) : interval),
        ),
      );
    let start = 0;
    for (const [i, b] of line.points.entries()) {
      const a = line.points[i - 1];
      if (!a) continue;
      const len = distance(a, b),
        yaw = heading(a, b);
      if (len > 0 && segmentDistance(c, a, b) < reach) {
        const at = relative(a, yaw, c).z;
        const lo = Math.ceil((start + Math.max(0, at - reach)) / pitch - 0.5),
          hi = Math.floor((start + Math.min(len, at + reach)) / pitch - 0.5);
        for (let index = lo; index <= hi; index++) {
          const s = (index + 0.5) * pitch - start;
          if (s >= len) continue;
          const center = interpolate(a, b, s / len);
          if (distance(center, c) > reach) continue;
          sites.push({ id: address(line.id, "bank-link", index), center, width, yaw, river: line });
        }
      }
      start += len;
    }
  }
  return sites;
}
interface Joint {
  p: XZ;
  edges: Run[];
  x: number;
  z: number;
}

// A protected bank, depot, established streetcar service or mandatory route
// may occupy the most tempting approach. Do not shorten it to fit a crossing.
function joints(site: Berth, survey: Survey, surface: Surface) {
  const wide = site.width > localLimit;
  const nodes = new Map<string, Joint>();
  // Build only local addresses; a loose remnant of a shoreline spur is not
  // a destination. At least a block of retained dry street has to continue
  // behind each mouth, and no water edge can help it pass this witness.
  const streets = new Map<string, Set<string>>();
  for (const r of survey.edges) {
    if (!r.district || r.socket) continue;
    for (const [a, b] of [
      [r.a, r.b],
      [r.b, r.a],
    ] as const) {
      const key = station(a);
      let row = streets.get(key);
      if (!row) {
        row = new Set();
        streets.set(key, row);
      }
      row.add(station(b));
    }
  }
  function connected(p: XZ) {
    const seen = new Set([station(p)]);
    for (const k of seen) {
      for (const to of streets.get(k) ?? []) seen.add(to);
      if (seen.size >= 5) return true;
    }
    return false;
  }

  for (const r of survey.edges) {
    for (const p of [r.a, r.b]) {
      const key = station(p);
      let node = nodes.get(key);
      if (!node) {
        const v = relative(site.center, site.yaw, p);
        if (
          Math.abs(v.z) > 98 ||
          Math.abs(v.x) > (wide ? districtSpan.lateral : 135) ||
          Math.abs(v.x) < site.width / 2 + 26 ||
          distance(p, site.center) > (wide ? districtSpan.reach : 145)
        )
          continue;
        node = { p, edges: [], ...v };
        nodes.set(key, node);
      }
      node.edges.push(r);
    }
  }
  return [...nodes.values()].filter(
    ({ p, edges }) =>
      edges.length < 4 &&
      edges.every(
        (edge) =>
          edge.district &&
          !edge.hard &&
          !edge.socket &&
          !edge.use &&
          !edge.tap &&
          !survey.tram.has(edge) &&
          distance(edge.a, edge.b) > 38,
      ) &&
      connected(p) &&
      surface.wetDistance(p) > (wide ? districtSpan.shoulder : 31) &&
      (surface.seaDistance?.(p) ?? Infinity) > 46,
  );
}

/** Reject isolated cul-de-sacs and check the receiving approach will not be
 * swallowed by the new radial trim. Stronger heading continuity costs less. */
function mouth(at: Joint, to: XZ) {
  const axis = heading(at.p, to);
  let min = Math.PI,
    max = 0;
  for (const edge of at.edges) {
    const angle = turn(axis, heading(at.p, station(at.p) === station(edge.a) ? edge.b : edge.a));
    min = Math.min(min, angle);
    max = Math.max(max, angle);
  }
  if (min < 1.14 || max < (at.edges.length === 1 ? 2.4 : 1.34)) return;
  return Math.PI - max + (at.edges.length === 1 ? 0.52 : 0);
}

function landings(a: XZ, b: XZ, inset: (p: XZ) => number, s: Surface, width: number) {
  for (const [p, q] of [
    [a, b],
    [b, a],
  ] as const) {
    const axis = heading(p, q);
    for (const side of [-width / 2, 0, width / 2]) {
      for (const run of [0, inset(p), inset(p) + 5]) {
        const at = offset(p, axis, side, run);
        if (s.wetDistance(at) < 18 || Math.abs(roadY - s.groundAt(at) - 0.08) > 0.04) return false;
      }
    }
  }
  return true;
}
function choose(
  input: SurveyInput,
  surface: Surface,
  site: Berth,
  scan: Scan,
  use?: { source: string; serves: (a: XZ, b: XZ) => boolean },
) {
  const wide = site.width > localLimit;
  const region = expand({ min: site.center, max: site.center }, wide ? districtSpan.halo : 152);
  const view = input.transitAt?.(region);
  const local: SurveyInput = view
    ? {
        ...view,
        ...(input.surveyAt && { surveyAt: input.surveyAt }),
        ...(input.transitAt && { transitAt: input.transitAt }),
      }
    : { ...input, bounds: region };
  const s = view?.surface ?? surface;
  if (
    s.wetDistance(site.center) > 0 ||
    (s.seaDistance?.(site.center) ?? Infinity) < (wide ? 206 : 157)
  )
    return;
  const limit = wide ? districtSpan.exclusion : 278;
  // A river inside a lake or crossing another channel needs its own survey.
  // Keep the new bridge away from existing authored road or rail crossings.
  for (const f of local.map.features) {
    if (
      f.kind === "area" &&
      f.role === "lake" &&
      (pointInPolygon(site.center, f.points) ||
        f.points.some(
          (p, i) =>
            segmentDistance(site.center, p, f.points[(i + 1) % f.points.length] ?? p) <
            (wide ? districtSpan.halo + 4 : 155),
        ))
    )
      return;
    if (f.kind !== "line" || f.id === site.river.id) continue;
    if (
      f.role === "river" &&
      f.points.some(
        (p, i) =>
          i > 0 &&
          segmentDistance(site.center, f.points[i - 1] ?? p, p) <
            (wide ? districtSpan.halo + 4 : 154) + featureWidth(f) / 2,
      )
    )
      return;
    if (f.role !== "road" && f.role !== "tram") continue;
    for (const [i, p] of f.points.entries()) {
      const a = f.points[i - 1];
      if (!a || segmentDistance(site.center, a, p) > limit) continue;
      for (const [j, b] of site.river.points.entries()) {
        const c = site.river.points[j - 1];
        if (!c) continue;
        const hit = cut(a, p, c, b);
        if (hit && distance(site.center, interpolate(a, p, hit.t)) < limit) return;
      }
    }
  }
  const survey = scan(local, s, []);
  // A streetcar connection occupies a real corridor. Do not put a second
  // bridge beside it simply because the highway survey ran afterwards.
  if (
    survey.edges.some(
      (e) =>
        e.overRiver && distance(site.center, interpolate(e.a, e.b, 0.5)) < (wide ? limit : 260),
    )
  )
    return;
  const banks = joints(site, survey, s);
  let selected: Run | undefined,
    best = Infinity;
  for (const left of banks) {
    if (left.x >= 0) continue;
    const town = left.edges[0]?.district;
    if (!town || town.pitch < 60 || (use && use.source !== town.zone.id)) continue;
    for (const right of banks) {
      if (right.x <= 0 || right.edges[0]?.district !== town) continue;
      const a = left.p,
        b = right.p,
        length = distance(a, b);
      if (
        length > (wide ? districtSpan.maxChord : 238) ||
        right.x - left.x < length * (wide ? districtSpan.minNormal : 0.8) ||
        (use && !use.serves(a, b))
      )
        continue;
      const l = mouth(left, b),
        r = mouth(right, a);
      if (l === undefined || r === undefined) continue;
      const cost =
        length + 0.6 * Math.abs(left.z + right.z) + 0.9 * Math.abs(left.z - right.z) + 32 * (l + r);
      if (cost >= best) continue;
      const width = wide
        ? districtSpan.width
        : Math.min(
            12,
            Math.max(
              use ? 12 : 9.6,
              ...left.edges.map((e) => e.width),
              ...right.edges.map((e) => e.width),
            ),
          );
      const band = sweep(a, b, width / 2 + 1.2);
      if (
        !within(town.zone.points, a, b, band.radius) ||
        !town.fringe.street(band) ||
        local.reservations.some((pin) => hits(pin.bounds, band))
      )
        continue;
      if (survey.depots.some((d) => crosses(depotFootprint(d).run, band))) continue;
      if (
        survey.edges.some(
          (e) => !left.edges.includes(e) && !right.edges.includes(e) && crosses(e, band),
        )
      )
        continue;
      const n = Math.ceil(length / 3);
      let incisions = 0,
        wet = false,
        count = 0;
      for (let i = 0; i <= n; i++) {
        const next = s.wetDistance(interpolate(a, b, i / n)) < 0;
        if (next && !wet) incisions++;
        if (next) count++;
        wet = next;
      }
      if (incisions !== 1 || (count * length) / n > site.width * 1.35 + 4) continue;
      const span = {
        source: town.zone.id,
        id: use ? address(site.id, "tram") : site.id,
        width,
        ...sweep(a, b, width / 2),
      };
      // Dry lips must clear the actual cut hub, not the untrimmed centre.
      // Save those setbacks: another observer can omit the opposite hub.
      const nodes = trim([...survey.edges, span]);
      const inset = (p: XZ) => nodes.get(station(p))?.radius ?? 0;
      if (
        [left, right].some(
          (j) =>
            s.wetDistance(j.p) < inset(j.p) + 23 ||
            j.edges.some((e) => distance(e.a, e.b) - inset(e.a) - inset(e.b) < 4),
        )
      )
        continue;
      if (wide) {
        // A long crossing needs real dry support along *both edges* of
        // both entrances, instead of relying on the axis between a pair
        // of private cul-de-sacs. Reject sea, carve-outs and steep lips.
        if (!landings(a, b, inset, s, width)) continue;
      }
      selected = {
        ...span,
        ...(wide && { throughTruss: true as const }),
        overRiver: [inset(a), inset(b)],
      };
      best = cost;
    }
  }
  return selected;
}

/** @param input - Original map or a view of that immutable revision.
 * @param surface - Shared hydrology. @param scan - Same dry bed planner as road projection.
 * @returns Inferred two-bank connections. A single site owns both bridgeheads,
 * so neighbouring pages never select their nearest bank independently. */
export function riverStreets(input: SurveyInput, surface: Surface, scan: Scan) {
  const out: Run[] = [];
  const sites = berths(input);
  if (!sites.length) return out;
  const owner = input.transitAt ?? (input.reservations.length ? input : input.map);
  let memory = cache.get(owner);
  if (!memory) {
    memory = new Map();
    cache.set(owner, memory);
  }
  // A visible mouth may lie 184 m from its river station. The 740 m
  // survey halo above sees every such candidate (315 m from demand)
  // and its 408 m competitor even when the far bank is not on this page.
  const coverage = expand(input.bounds, 275);
  const centre = interpolate(input.bounds.min, input.bounds.max, 0.5);
  const reach = 315 + distance(input.bounds.min, input.bounds.max) * 0.5;
  for (const site of sites) {
    if (
      site.width > localLimit
        ? distance(site.center, centre) > reach
        : !inBounds(coverage, site.center)
    )
      continue;
    if (
      sites.some(
        (other) =>
          site.river.id === other.river.id &&
          site.id > other.id &&
          distance(site.center, other.center) <
            (site.width > localLimit ? districtSpan.separation : 318),
      )
    )
      continue;
    let span = memory.get(site.id);
    if (span === undefined) {
      span = choose(input, surface, site, scan) ?? null;
      if (memory.size >= 48) {
        const first = memory.keys().next().value;
        if (first !== undefined) memory.delete(first);
      }
      memory.set(site.id, span);
    }
    if (span) out.push(span);
  }
  return out;
}

/** @param input - One canonical service district, independent of page crops.
 * @param surface - Its common coast and reservations.
 * @param source - Town whose dry stops can be served.
 * @param edges - Existing retained streets and mandatory corridors.
 * @param serves - Terminus eligibility on each bank.
 * @returns Water crossings usable by a new service, without modifying
 * the public road survey or recursively requesting a transit plan. */
export function railwaySites(
  input: SurveyInput,
  surface: Surface,
  source: string,
  edges: readonly Run[],
  serves: (a: XZ, b: XZ) => boolean,
) {
  const survey = { edges, tram: { has: () => false }, depots: [] };
  const result: Run[] = [];
  // Candidate mouths are on their own steel alignment and must both lie
  // within the same survey. Neither can borrow a stop from an unloaded cell.
  const c = interpolate(input.bounds.min, input.bounds.max, 0.5);
  const shortlist = berths(input, 510)
    .filter((site) => inBounds(input.bounds, site.center))
    .sort((a, b) => distance(a.center, c) - distance(b.center, c))
    .slice(0, 5);
  for (const site of shortlist) {
    const span = choose(input, surface, site, () => survey, { source, serves });
    if (span) result.push(span);
  }
  return result;
}
