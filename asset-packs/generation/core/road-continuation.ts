import type { Area, Bounds, Feature, Line, VectorMap, XZ } from "../contracts";
import { LandSurface, Landscape } from "../terrain/fields";
import { ruralRiverSpan, type RuralRiverSpan } from "./rural-river";
import { boundsOf, dice, LIMITS, pointInPolygon, segmentDistance } from "./geometry";
import { compareId, expand, featureBounds, featureWidth, spatialIndex, touches, type Entry } from "./spatial";

type End = "start" | "end";
type Span = Readonly<{ a: XZ; b: XZ; bounds: Bounds }>;
type Town = Area & Readonly<{ role: "city" | "settlement" }>;
type Right = Readonly<{ feature: Feature; edges: readonly Span[]; pad: number }>;
type Destination = Readonly<{ at: XZ; target: Town | Line; socket?: Span; score: number }>;
/** A through receiver certifies both original halves of a signed chord.
 * A town socket certifies one direct shared junction with existing streets.
 * If it names an existing signed collector, that street must also still
 * be reachable from the new mouth without leaving the old local network. */
export type RuralReceiver = string
  | Readonly<{ id: string; shortEnd: XZ; width: number }>
  | Readonly<{ id: string; dryCourse: Readonly<{ end: XZ; road: string }> }>
  | Readonly<{ id: string; chord: readonly [XZ, XZ] }>
  | Readonly<{ id: string; socket: readonly XZ[]; collector?: string; ruralTee?: true }>;
const maxReach = 780;
const apron = 5;
const m = (a: XZ, b: XZ) => Math.hypot(a.x - b.x, a.z - b.z);
const cross = (a: XZ, b: XZ, c: XZ) => (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x);
const span = (a: XZ, b: XZ): Span => ({ a, b, bounds: boundsOf([a, b]) });
const mm = (n: number) => Math.round(n * 1000) / 1000 || 0;
const lerp = (a: XZ, b: XZ, t: number): XZ => ({
  x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t,
});
const tailId = (source: Line, end: End) => "~auto:road-continuation:" + source.id + ":" + end;

function polyline(f: Readonly<{ kind: "area" | "line"; points: readonly XZ[] }>) {
  const spans: Span[] = [];
  let a = f.kind === "area" ? f.points.at(-1) : undefined;
  for (const b of f.points) {
    if (a) spans.push(span(a, b));
    a = b;
  }
  return spans;
}

function separation(p: Span, q: Span) {
  const { a, b } = p, { a: c, b: d } = q;
  if (touches(p.bounds, q.bounds) && cross(a, b, c) * cross(a, b, d) <= 0 &&
      cross(c, d, a) * cross(c, d, b) <= 0) return 0;
  return Math.min(segmentDistance(a, c, d), segmentDistance(b, c, d),
    segmentDistance(c, a, b), segmentDistance(d, a, b));
}

/** @returns Smallest known clearance from a reserved signed boundary. */
function edgeDistance(at: XZ, area: Area) {
  return Math.min(...polyline(area).map(({ a, b }) => segmentDistance(at, a, b)));
}

function town(f: Feature): f is Town {
  return f.kind === "area" &&
    (f.role === "city" || f.role === "settlement") &&
    (f.context?.density ?? 1) > 0 &&
    !f.enclosure && !["industrial", "service", "recreation"].includes(f.context?.landUse ?? "");
}

function outward(a: XZ, b: XZ, at: XZ) {
  const len = m(a, b) * m(a, at);
  return len === 0 ? 1 :
    ((a.x - b.x) * (at.x - a.x) + (a.z - b.z) * (at.z - a.z)) / len;
}

/** Find an actual address in a neighbouring plan or a receiving motor way.
 * The destination is not an arbitrary distance marker in empty woods. */
function destinations(a: XZ, b: XZ, source: Line, around: readonly Feature[]) {
  const out: Destination[] = [];
  const width = featureWidth(source);
  for (const f of around) {
    if (town(f) && !pointInPolygon(a, f.points)) {
      const box = featureBounds(f), center = lerp(box.min, box.max, 0.5);
      if (m(a, center) < 62 || m(a, center) > maxReach + 270 || outward(a, b, center) < 0.65) continue;
      // Aim into the signed land, not into an empty bounding-box corner.
      // Leave enough depth for the native local access to find a real hub.
      const aim = [center, ...f.points.map((p) => lerp(center, p, 0.52))];
      const legal: Destination[] = [];
      for (const toward of aim) {
        const length = m(a, toward);
        if (!(length > 0) || outward(a, b, toward) < 0.71) continue;
        let found: XZ | undefined;
        for (let d = 64; d <= Math.min(length, maxReach); d += 8) {
          const p = lerp(a, toward, d / length);
          if (pointInPolygon(p, f.points) && edgeDistance(p, f) >= Math.max(31, width * 2.2)) {
            found = { x: mm(p.x), z: mm(p.z) };
            break;
          }
        }
        if (found) legal.push({ at: found, target: f,
          score: m(a, found) * (1 + (1 - outward(a, b, found)) * 1.8) + 38 });
      }
      out.push(...legal.sort((p, q) => p.score - q.score).slice(0, 2));
    } else if (f.kind === "line" && f.role === "road" && f !== source &&
        !f.id.startsWith("~auto:road-continuation:")) {
      for (const [from, next] of [[f.points[0], f.points[1]],
        [f.points.at(-1), f.points.at(-2)]] as const) {
        if (!from || !next || m(from, next) < 24) continue;
        const distance = m(a, from);
        if (distance < 54 || distance > maxReach || outward(a, b, from) < 0.73 ||
            outward(from, next, a) < 0.11) continue;
        out.push({ at: from, socket: span(from, next), target: f,
          score: distance * (1 + (1 - outward(a, b, from)) * 1.75) });
      }
    }
  }
  return out.sort((p, q) =>
    p.score - q.score || compareId(p.target, q.target) || p.at.x - q.at.x || p.at.z - q.at.z);
}

/** Last resort for a signed motor route still missing an external outlet:
 * a perpendicular or lightly skewed T inside an existing collector. Move
 * no Director vertex. Quantize the station, not its two world coordinates,
 * so oblique through roads still receive the exact same native endpoint. */
function interiorDestinations(a:XZ,b:XZ,source:Line,around:readonly Feature[]) {
  const width=featureWidth(source);
  if(width<6.4||(source.height??0)!==0 ||
      around.some(f=>f.id!==source.id&&f.kind==="line"&&f.role==="road"&&
        polyline(f).some(e=>segmentDistance(a,e.a,e.b)<.001)))return [];
  const out:Destination[]=[];
  const travel=m(a,b), ux=(a.x-b.x)/travel,uz=(a.z-b.z)/travel;
  for(const f of around) {
    if(f.id===source.id||f.kind!=="line"||f.role!=="road"||f.id.startsWith("~auto:")||
        (f.height??0)!==0||featureWidth(f)<Math.max(10,width+.4))continue;
    const margin=Math.max(30,featureWidth(f)*2.2+7);
    for(const edge of polyline(f)) {
      const length=m(edge.a,edge.b);
      if(length<2*margin+4||segmentDistance(a,edge.a,edge.b)>maxReach)continue;
      const vx=(edge.b.x-edge.a.x)/length,vz=(edge.b.z-edge.a.z)/length;
      const x=a.x-edge.a.x,z=a.z-edge.a.z;
      const snap=x*vx+z*vz, den=ux*vz-uz*vx;
      const ray=Math.abs(den)>.12?(z*ux-x*uz)/den:snap;
      const options=new Set([ray,snap,ray-20,ray+20,ray-38,ray+38]
        .map(s=>mm(Math.max(margin,Math.min(length-margin,s)))));
      for(const s of options) {
        const at=lerp(edge.a,edge.b,s/length), distance=m(a,at), along=outward(a,b,at);
        if(distance<72||distance>maxReach||along<.74)continue;
        if(!teeAngle(a,at,edge))continue;
        out.push({at,target:f,socket:edge,
          score:distance*(1+(1-along)*1.95)+48+Math.abs(s-ray)*.13});
      }
    }
  }
  return out.sort((p,q)=>p.score-q.score||compareId(p.target,q.target)||p.at.x-q.at.x||p.at.z-q.at.z);
}

/** A safe remaining terminal bay, checked again on the actual final chord. */
function teeAngle(from:XZ,to:XZ,edge:Span) {
  const cosine=((to.x-from.x)*(edge.b.x-edge.a.x)+(to.z-from.z)*(edge.b.z-edge.a.z))/
    (m(from,to)*m(edge.a,edge.b));
  return Math.abs(cosine)<=.55;
}

function publicReservations(nearby: readonly Feature[], skipAuthoredTowns = false, preserveAuthoredLots = false) {
  return spatialIndex(nearby.flatMap<Entry<Right>>((f) => {
    if (f.kind === "point") {
      const pad = Math.hypot((f.width ?? 32)/2, (f.depth ?? 32)/2) + (preserveAuthoredLots ? 35 : 3);
      return [{ bounds: expand(featureBounds(f), preserveAuthoredLots ? Math.max(96,pad+12) : 96),
        value: { feature:f, edges:[] as readonly Span[], pad } }];
    }
    if (f.kind === "line") {
      if (f.role !== "road" && f.role !== "tram") return [];
      return [{ bounds: expand(featureBounds(f), 12),
        value: { feature: f, edges: polyline(f), pad: featureWidth(f) / 2 + 3 } }];
    }
    const lot = preserveAuthoredLots && f.role==="district" &&
      !f.id.startsWith("~auto:") && f.context?.landUse!==undefined;
    if (!lot && !f.required?.length && !f.enclosure &&
        !(skipAuthoredTowns && town(f) && !f.id.startsWith("~auto:")) &&
        !["cave","mountain"].includes(f.role) &&
        !["industrial","service","recreation"].includes(f.context?.landUse ?? "")) return [];
    // The optional outlet must keep its grading fan out of a signed
    // plot as well as its asphalt. The native grade fades over 8+26 m
    // from the road edge; keep a further two metres of support margin.
    const pad = preserveAuthoredLots && (lot || f.required?.length || f.enclosure)
      ? 36 : f.role === "mountain" ? 19 : 8;
    return [{ bounds: expand(featureBounds(f), pad + 12),
      value: { feature: f, edges: polyline(f), pad } }];
  }));
}

type Local = ReturnType<typeof publicReservations>;

/** @param corridor - Complete proposed centreline, before it grades the terrain.
 * @param surface - Original signed terrain and already reserved road settings.
 * @returns No mesh and no changed source on a refusal. World-space native
 * width + clearance (not a point query at the centre), guarded against
 * both water and an implausibly deep cut into otherwise ungraded land. */
function accepts(points: readonly XZ[], width: number, survey: LandSurface, land: Local,
  before?: Line, first?: Span, destination?: Destination, endpointsOwn = false, bridge?: RuralRiverSpan) {
  const radius = width / 2;
  for (const [i, a] of points.entries()) {
    const b = points[i + 1];
    if (!b) continue;
    const axis = span(a, b);
    if (Math.max(Math.abs(b.x), Math.abs(b.z)) + radius + 8 > LIMITS.coordinate) return false;
    const len = m(a, b);
    if (len < 18) return false;
    const cx = (b.x - a.x) / len, cz = (b.z - a.z) / len;
    if (i > 0 && outward(a, points[i - 1]!, b) < 0.875) return false;
    for (const { feature, edges, pad } of land(expand(axis.bounds, radius + 2))) {
      const distance = radius + pad;
      if (feature.kind === "point") {
        if (segmentDistance(feature.at, a, b) <= distance) return false;
      } else {
        if (feature.kind === "area" && [a,b].some(p => pointInPolygon(p, feature.points))) return false;
        for (const e of edges) {
          const shares = (p: XZ, q: XZ) => m(p,q) < 0.0004;
          const hooked = (from: XZ, towards: XZ) => {
            const opposite = shares(e.a,from) ? e.b : shares(e.b,from) ? e.a : undefined;
            // Opposite rays (a straight-through road) pass; shallow folds
            // against an existing arm do not earn an artificial shared port.
            return opposite && outward(from,opposite,towards) > -0.26;
          };
          const ownMouth = (i === 0 && feature === before && first &&
              (e.a === first.b || e.b === first.b) && (e.a === first.a || e.b === first.a)) ||
            (i === points.length - 2 && destination && feature === destination.target &&
              destination.socket && (e.a === destination.socket.a || e.b === destination.socket.a) &&
              (e.a === destination.socket.b || e.b === destination.socket.b)) ||
            (endpointsOwn && feature.kind === "line" && feature.role === "road" &&
              ((i === 0 && hooked(a,b)) || (i === points.length - 2 && hooked(b,a))));
          if (!ownMouth && separation(axis, e) <= distance) return false;
        }
      }
    }
    const n = Math.ceil(len / 4);
    for (let j = 0; j <= n; j++) {
      const p = lerp(a,b,j/n);
      const station = (len*j)/n;
      if (bridge?.chord === i && station >= bridge.allowance[0] && station <= bridge.allowance[1]) continue;
      // Four metres is the native ground support grid. The extra dry
      // shoulder allowance exceeds both the triangle diagonal and the
      // possible crossing between neighbouring course samples.
      if (survey.wetDistance(p) < radius + 10) return false;
      for (const side of [-radius,0,radius]) {
        const y = survey.groundAt({x:p.x-side*cz,z:p.z+side*cx});
        if (y < apron-1.5 || y > apron+8.25) return false;
      }
    }
  }
  return true;
}

/** Add a slight, long bend while retaining the exact authored tangent at
 * the first complete segment. All stations are quantized world positions. */
function curvature(a: XZ, b: XZ, to: XZ, lateral: number) {
  const head = m(a,b), distance = m(a,to);
  const cx = (to.x-a.x)/distance, cz=(to.z-a.z)/distance;
  const start = { x: mm(a.x+(a.x-b.x)*27/head), z: mm(a.z+(a.z-b.z)*27/head) };
  const n = Math.max(1, Math.ceil(m(start,to)/65));
  return [a,start,...Array.from({ length:n-1 },(_,i)=>{
    const t=(i+1)/n, ease=Math.sin(Math.PI*t)**2, p=lerp(start,to,t);
    return { x:mm(p.x-cz*lateral*ease), z:mm(p.z+cx*lateral*ease) };
  }),to];
}


type ShortEnd = Readonly<{ source: Line; end: End; at: XZ; from: XZ; width: number }>;
const shortReach = 54;
const endKey = (p: XZ) => p.x + ":" + p.z;

/** Two opted-in original road tips can delimit one short missing interval,
 * rather than two different termini. This comes *after* the existing tail
 * and collector policies. Choosing only a unique mutual partner prevents
 * a view window or a tied neighbouring street from assigning a shortcut. */
function closeShortBreaks(
  draft: VectorMap,
  requested: readonly Line[],
  local: (box: Bounds) => readonly Feature[],
  emitted: Line[],
  native: (road: Line, end: XZ, previous: readonly Line[], receiver?: RuralReceiver) => boolean,
) {
  const ends = authorTerminals(requested);
  if (ends.length < 2) return;
  const index = spatialIndex(ends.map((value) => ({ bounds: boundsOf([value.at]), value })));
  const claimed = usedTerminals(emitted);
  const mates = (source: ShortEnd) => index(expand(boundsOf([source.at]), shortReach)).filter((other) => {
    if (other.source === source.source || other.width !== source.width) return false;
    const length = m(source.at, other.at);
    return length >= Math.max(27, source.width * 3) && length < shortReach &&
      // No severe bends or substitute junction: each drawn tangent has to
      // face the new axis within about 13°, in the signed travel direction.
      outward(source.at, source.from, other.at) >= .974 &&
      outward(other.at, other.from, source.at) >= .974;
  });
  for (const one of ends) {
    if (claimed.has(endKey(one.at))) continue;
    const options = mates(one);
    const [other] = options;
    if (options.length !== 1 || !other || claimed.has(endKey(other.at))) continue;
    const incoming = mates(other);
    if (incoming.length !== 1 || incoming[0] !== one) continue;
    const points = [one.at, other.at];
    const box = expand(boundsOf(points), 192);
    const around = [...local(box), ...emitted.filter(r => touches(box, featureBounds(r)))].sort(compareId);
    const surface = new LandSurface(new Landscape({ ...draft, features: around }));
    const first = span(one.at, one.from);
    const next = { at: other.at, target: other.source, socket: span(other.at, other.from), score: 0 };
    if (!accepts(points, one.width, surface, publicReservations(around, false, true), one.source, first, next))
      continue;
    const road = {
      kind: "line", role: "road", id: tailId(one.source, one.end) + ":short-seam", width: one.width, points,
    } satisfies Line;
    if (!native(road, one.at, emitted, { id: one.source.id, shortEnd: one.from, width: one.width }) ||
        !native(road, other.at, emitted, { id: other.source.id, shortEnd: other.from, width: one.width }))
      continue;
    emitted.push(road);
    claimed.add(endKey(one.at));
    claimed.add(endKey(other.at));
  }
}


function authorTerminals(requested: readonly Line[]) {
  const ends: ShortEnd[] = [];
  for (const source of requested) {
    const width = featureWidth(source);
    if (source.id.startsWith("~auto:") || (source.height ?? 0) !== 0 || width < 7.2 || width >= 10.6)
      continue;
    for (const end of ["start", "end"] as const) {
      if (source.continuation !== end && source.continuation !== "both") continue;
      const at = source.points.at(end === "start" ? 0 : -1);
      const from = source.points.at(end === "start" ? 1 : -2);
      if (at && from && m(at, from) >= 24) ends.push({ source, end, at, from, width });
    }
  }
  return ends;
}
const usedTerminals = (emitted: readonly Line[]) => new Set(emitted.flatMap(road =>
  [endKey(road.points[0]!), endKey(road.points.at(-1)!)],
));


const lakeReach = 620;
const minimumTurnCosine = .927; // Keep changes of bearing within 22°, including departure and return.

function singleBlockingLake(a: XZ, b: XZ, width: number, near: readonly Feature[]) {
  const course = span(a, b);
  const hits = near.filter(f => {
    if (f.kind === "point" || (f.role !== "lake" && f.role !== "sea" && f.role !== "river")) return false;
    const gap = width / 2 + (f.kind === "line" ? featureWidth(f) / 2 : 0);
    return (f.kind === "area" && f.points.length >= 3 &&
      [a, b].some(p => pointInPolygon(p, f.points))) ||
      polyline(f).some(e => separation(course, e) <= gap);
  });
  const [lake] = hits;
  return hits.length === 1 && lake?.kind === "area" && lake.role === "lake" &&
    !lake.id.startsWith("~auto:") ? lake : undefined;
}

/** Build either flank from the authored shoreline envelope in the original
 * road frame. These are dry alternatives, not a river span or an excuse
 * to resize or fill the lake. Damp ground and acquired rights are surveyed
 * again on every finished course before spending either socket. */
function lakeCurves(one: ShortEnd, other: ShortEnd, lake: Area) {
  const { at: a, width } = one, { at: b } = other, length = m(a, b);
  const cx = (b.x - a.x) / length, cz = (b.z - a.z) / length;
  const local = lake.points.map(p => ({
    along: (p.x - a.x) * cx + (p.z - a.z) * cz,
    across: (p.z - a.z) * cx - (p.x - a.x) * cz,
  }));
  const margin = width / 2 + 14, tangent = 28;
  const entry = Math.min(...local.map(p => p.along)) - margin - 6;
  const exit = Math.max(...local.map(p => p.along)) + margin + 6;
  if (entry <= 83 || length - exit <= 83) return [];
  const ranks = [
    Math.min(...local.map(p => p.across)) - margin,
    Math.max(...local.map(p => p.across)) + margin,
  ].sort((x, y) => Math.abs(x) - Math.abs(y));
  const lead = ({ at, from }: ShortEnd) => {
    const d = tangent / m(at, from);
    return { x: mm(at.x + (at.x - from.x) * d), z: mm(at.z + (at.z - from.z) * d) };
  };
  const stops = [tangent, entry, exit, length - tangent], stations: number[] = [];
  const ease = (v: number) => v * v * (3 - 2 * v);
  for (let i = 0; i < 3; i++) {
    const left = stops[i]!, right = stops[i + 1]!, n = Math.ceil((right - left) / 38);
    if (n < 1) return [];
    for (let k = 1; k <= n; k++) {
      if (i === 2 && k === n) break;
      stations.push(left + (right - left) * (k / n));
    }
  }
  return ranks.flatMap(side => {
    // Shed a high-angle diversion that would have to trade a harmless gap
    // for a new mountain pass or a long loop around the wrong shore.
    if (Math.abs(side) > Math.min(128, .78 * Math.min(entry - tangent, length - exit - tangent)))
      return [];
    const points = [a, lead(one), ...stations.map(s => {
      const f = s < entry ? ease((s - tangent) / (entry - tangent))
        : s > exit ? ease((length - tangent - s) / (length - tangent - exit)) : 1;
      return { x: mm(a.x + s * cx - side * f * cz), z: mm(a.z + s * cz + side * f * cx) };
    }), lead(other), b];
    let cost = 0;
    for (const [i, p] of points.entries()) {
      const next = points[i + 1], previous = points[i - 1];
      if (next) cost += m(p, next);
      if (next && previous && outward(p, previous, next) < minimumTurnCosine) return [];
    }
    return cost <= length * 1.25 ? [{ points, cost }] : [];
  }).sort((x, y) => x.cost - y.cost);
}

function closeLakeBreaks(
  draft: VectorMap,
  requested: readonly Line[],
  local: (box: Bounds) => readonly Feature[],
  emitted: Line[],
  native: (road: Line, end: XZ, previous: readonly Line[], receiver?: RuralReceiver) => boolean,
) {
  const ends = authorTerminals(requested);
  if (ends.length < 2) return;
  const index = spatialIndex(ends.map(value => ({ bounds: boundsOf([value.at]), value })));
  const claimed = usedTerminals(emitted);
  const compatible = (source: ShortEnd) => index(expand(boundsOf([source.at]), lakeReach)).filter(other => {
    if (source.source === other.source || source.width !== other.width) return false;
    const length = m(source.at, other.at);
    return length >= 280 && length <= lakeReach &&
      outward(source.at, source.from, other.at) >= .996 &&
      outward(other.at, other.from, source.at) >= .996;
  });
  for (const one of ends) {
    if (claimed.has(endKey(one.at))) continue;
    const candidates = compatible(one), other = candidates[0];
    if (candidates.length !== 1 || !other || claimed.has(endKey(other.at))) continue;
    const matches = compatible(other);
    if (matches.length !== 1 || matches[0] !== one) continue;
    const { at: a, width } = one, { at: b } = other;
    const box = expand(boundsOf([a, b]), 174);
    const around = [...local(box), ...emitted.filter(r => touches(box, featureBounds(r)))].sort(compareId);
    const lake = singleBlockingLake(a, b, width, around);
    if (!lake) continue;
    const alternatives = lakeCurves(one, other, lake);
    if (!alternatives.length) continue;
    const rights = publicReservations(around, false, true);
    const land = new LandSurface(new Landscape({ ...draft, features: around }));
    const first = span(a, one.from), destination = { at: b, target: other.source, socket: span(b, other.from), score: 0 };
    for (const { points } of alternatives) {
      if (!accepts(points, width, land, rights, one.source, first, destination)) continue;
      const road = {
        kind: "line", role: "road", id: tailId(one.source, one.end) + ":lake-bypass", width, points,
      } satisfies Line;
      if (!native(road, a, emitted, { id: one.source.id, dryCourse: { end: b, road: other.source.id } }))
        continue;
      emitted.push(road);
      claimed.add(endKey(a));
      claimed.add(endKey(b));
      break;
    }
  }
}

/** Drawn coordinates and paved legacy roles remain authoritative. Like a
 * river tail, a road tail is independently indexed and not serialized into
 * the authored map. Failed calls never emit stub pavement. */
export function continueRoads(draft: VectorMap, local: (box: Bounds) => readonly Feature[],
  fixed: ReadonlySet<string>, native: (road: Line, end: XZ, prior: readonly Line[], receiver?: RuralReceiver)=>boolean) {
  const emitted: Line[] = [];
  const requested = draft.features.filter((f): f is Line =>
    f.kind === "line" && f.role === "road" && !!f.continuation && !fixed.has(f.id)).sort(compareId);
  for (const source of requested) {
    for (const end of ["start","end"] as const) {
      if (source.continuation !== end && source.continuation !== "both") continue;
      const a = source.points.at(end === "start" ? 0 : -1), b = source.points.at(end === "start" ? 1 : -2);
      if (!a || !b || m(a,b)<4) continue;
      const id=tailId(source,end), width=featureWidth(source);
      const box=expand(boundsOf([a]),maxReach+142);
      const near=[...local(box),...emitted].sort(compareId);
      const rights=publicReservations(near);
      const land=new LandSurface(new Landscape({ ...draft, features:near }));
      const first=span(a,b);
      const previous=emitted.length;
      for (const dst of destinations(a,b,source,near).slice(0,8)) {
        const distance=m(a,dst.at), bend=Math.min(98,distance*0.145);
        const sign=dice(draft.seed,id+":"+dst.target.id)<.5?-1:1;
        let chosen: readonly XZ[] | undefined;
        for (const offset of [0,sign*bend,-sign*bend,sign*bend*.55,-sign*bend*.55]) {
          const points=curvature(a,b,dst.at,offset);
          if (accepts(points,width,land,rights,source,first,dst)) { chosen=points;break; }
        }
        if (!chosen) continue;
        const proposal: Line={ kind:"line", role:"road", id,width,points:chosen };
        if(!native(proposal,a,emitted)||!native(proposal,dst.at,emitted))continue;
        emitted.push(proposal);
        break;
      }
      // Keep the older endpoint and town result when it already works.
      // A new interior connection must fit the real left *and* right half
      // of its collector, not just any road that touches the final point.
      if(emitted.length!==previous)continue;
      const candidates=interiorDestinations(a,b,source,near).slice(0,7);
      if(!candidates.length)continue;
      const protectedRights=publicReservations(near,false,true);
      let checked=0;
      search: for(const dst of candidates) {
        const edge=dst.socket!;
        const wave=Math.min(61,m(a,dst.at)*.09);
        const sign=dice(draft.seed,id+":tee:"+dst.target.id)<.5?-1:1;
        const receiver={id:dst.target.id,chord:[edge.a,edge.b] as const};
        let joined:Line|undefined;
        for(const bend of [0,sign*wave,-sign*wave,sign*wave*.5,-sign*wave*.5]) {
          const points=curvature(a,b,dst.at,bend);
          if(!teeAngle(points.at(-2)!,dst.at,edge)||
              !accepts(points,width,land,protectedRights,source,first,dst))continue;
          if(++checked>9)break search;
          const proposal={kind:"line",role:"road",id,width,points} satisfies Line;
          if(native(proposal,a,emitted,source.id)&&native(proposal,dst.at,emitted,receiver)) {
            joined=proposal;break;
          }
        }
        if(joined){emitted.push(joined);break;}
      }
    }
  }
  closeShortBreaks(draft, requested, local, emitted, native);
  closeLakeBreaks(draft, requested, local, emitted, native);
  return emitted;
}


/** Both surveyed corners and proper crossings are authority: a near miss
 * does not create an alternative synthetic exit for the same town. */
export function townRoadContact(area: Area, road: Line) {
  const edges = polyline(area);
  return road.points.some(p=>pointInPolygon(p,area.points)) ||
    polyline(road).some(s=>edges.some(e=>separation(s,e)<=(road.width ?? 7)/2));
}

/** Two independently fitted optional routes cannot own the same shoulders. */
export function ruralCorridorsOverlap(a: Line, b: Line) {
  const width = (featureWidth(a)+featureWidth(b))/2+2;
  if (!touches(expand(featureBounds(a),width),featureBounds(b))) return false;
  const spans = polyline(b);
  return polyline(a).some(x=>spans.some(y=>separation(x,y)<=width));
}

/** @param map - Admitted, immutable context and seed.
 * @param a - Exact departure station on the native road graph, world metres.
 * @param b - Exact receiving station on the native road graph, world metres.
 * @param id - Canonical source identity independent of the viewport.
 * @param near - Complete signed surroundings for the course and terrain.
 * @param towns - Optional compact authored origin and receiving town with
 * certified public mouths. Only those envelopes are traversable; signed
 * lots and all other authored reservations still have priority.
 * @returns A full dry corridor between known stations or no road. This
 * never grows a graph from the viewing boundary. */
export function fitRuralCorridor(
  map: VectorMap, a: XZ, b: XZ, id: string, near: readonly Feature[],
  towns?: readonly [origin: Area, destination?: Area],
) {
  return fitCorridor(map, a, b, id, near, towns);
}

/** Only the mutually selected authored pair may ask for this fallback.
 * Required river/water geometry and existing reserves remain unchanged. */
export function fitRuralRiverCorridor(
  map: VectorMap, a: XZ, b: XZ, id: string, near: readonly Feature[],
  towns: readonly [Area, Area],
  native: (road: Line, span: RuralRiverSpan) => boolean,
) {
  return fitCorridor(map, a, b, id, near, towns, native);
}

/** A subordinate arm stays two-lane but never widens its existing
 * receiving road. It uses the same dry clearance as ordinary pairs. */
export function fitRuralFeederCorridor(
  map: VectorMap, a: XZ, b: XZ, id: string, near: readonly Feature[],
  source: Area, parent: Line,
) {
  const width = Math.floor((featureWidth(parent) - .4) * 5 + 1e-6) / 5;
  if (width < 6.2) return;
  return fitCorridor(map, a, b, id, near, [source], undefined, width);
}

function fitCorridor(
  map: VectorMap, a: XZ, b: XZ, id: string, near: readonly Feature[],
  towns?: readonly [origin: Area, destination?: Area],
  bridge?: (road: Line, span: RuralRiverSpan) => boolean,
  widthLimit = Infinity,
): Line | undefined {
  const distance = m(a,b);
  if (distance < (towns ? 220 : 1180) || distance > 2420) return;
  const width = Math.min(widthLimit,6.8 + Math.floor(dice(map.seed,id+":width") * 1.15 * 5) / 5);
  const ground = new LandSurface(new Landscape({ ...map, features: near }));
  // A public mouth permits entering only its own town envelope. Keep
  // both areas in the terrain survey so their actual grades stay intact.
  const rights = publicReservations(towns ? near.filter((f) =>
    f.id !== towns[0].id && f.id !== towns[1]?.id) : near, true, !!towns);
  const samples = Math.ceil(distance/84), cx=(b.x-a.x)/distance, cz=(b.z-a.z)/distance;
  const sign=dice(map.seed,id+":curve")<.5?-1:1;
  const size=Math.min(140,distance*.086);
  for (const choice of [0,size*sign,-size*sign,size*sign*.47,-size*sign*.47]) {
    const points = [a,...Array.from({length:samples-1},(_,i)=>{
      const t=(i+1)/samples,p=lerp(a,b,t);
      const shift=choice*Math.sin(Math.PI*t)**2;
      return {x:mm(p.x-shift*cz),z:mm(p.z+shift*cx)};
    }),b];
    const permit = bridge ? ruralRiverSpan(points, width, ground, near) : undefined;
    if (bridge && !permit) continue;
    if (!accepts(points,width,ground,rights,undefined,undefined,undefined,true,permit)) continue;
    const road = { id, kind:"line", role:"road", width, points } satisfies Line;
    if (!permit || bridge?.(road,permit)) return road;
  }
  return undefined;
}
