import type { Area, Feature, Line, VectorMap, XZ } from "../contracts";
import { boundsOf, pointInPolygon, segmentDistance } from "../core/geometry";
import { expand, featureBounds, featureWidth, spatialIndex, touches } from "../core/spatial";

type Shape = Area | Line;
type Segment = { a: XZ; b: XZ };
export type WaterOptics = (source: Shape) => boolean;
const inland: WaterOptics = () => false;
// The existing longest littoral fetch probe is 154m. This is a fixed
// coastal-basin admission distance, never an optical fade or a physical cut.
const coastReach = 160;

const isSea = (f: Feature): f is Area => f.kind === "area" && f.role === "sea";
const fresh = (f: Feature): f is Shape =>
  (f.kind === "area" && f.role === "lake") || (f.kind === "line" && f.role === "river");
const dryFill = (f: Feature): f is Area => f.kind === "area" && !f.id.startsWith("~auto:") &&
  (f.role === "land" || f.role === "city" || f.role === "settlement");
const radius = (s: Shape) => s.kind === "line" ? featureWidth(s) / 2 : 0;
const box = (s: Segment) => boundsOf([s.a, s.b]);
const turn = (a: XZ, b: XZ, c: XZ) => (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x);

function nearSegments(a: Segment, b: Segment, gap: number) {
  // Opposite signs on both segments and a closed-box overlap detect true
  // intersections, including collinear touches. Otherwise a closest pair
  // has an endpoint, without resampling at page contours.
  if (touches(box(a), box(b)) && turn(a.a, a.b, b.a) * turn(a.a, a.b, b.b) <= 0 &&
      turn(b.a, b.b, a.a) * turn(b.a, b.b, a.b) <= 0) return true;
  return Math.min(segmentDistance(a.a, b.a, b.b), segmentDistance(a.b, b.a, b.b),
    segmentDistance(b.a, a.a, a.b), segmentDistance(b.b, a.a, a.b)) <= gap;
}

/**
 * @param map - The canonical drawing before any owner filters its terrain halo.
 * @returns Stable coastal-optics membership for each freshwater source.
 * A disconnected inland pond keeps its established material even when an
 * unrelated sea enters a neighbouring owner's feature query. Real
 * coastal enclosures keep their established optical basin, and a river
 * shares its stock with the lakes or streams it physically reaches.
 */
export function coastalWater(map: VectorMap): WaterOptics {
  const seas = map.features.filter(isSea);
  if (!seas.length) return inland;
  const freshSources = map.features.filter(fresh);
  const known = new Map(freshSources.map(f => [f.id, f]));
  const index = <T extends Shape>(features: readonly T[]) =>
    spatialIndex(features.map(value => ({ value, bounds: featureBounds(value) })));
  const seaNear = index(seas), landNear = index(map.features.filter(dryFill));
  const freshNear = index(freshSources);
  type Edges = Readonly<{ segments: Segment[]; query: ReturnType<typeof spatialIndex<Segment>> }>;
  const outlines = new WeakMap<Shape, Edges>();
  function outline(s: Shape): Edges {
    const known = outlines.get(s);
    if (known) return known;
    const segments: Segment[] = [];
    let last = s.kind === "area" ? s.points.at(-1) : undefined;
    for (const p of s.points) {
      if (last) segments.push({ a: last, b: p });
      last = p;
    }
    const result = { segments, query: spatialIndex(segments.map(value => ({ value, bounds: box(value) }))) };
    outlines.set(s, result);
    return result;
  }
  function nearOutline(a: Shape, b: Shape, gap: number): boolean {
    const left = outline(a), right = outline(b);
    const [small, large] = left.segments.length < right.segments.length ? [left, right] : [right, left];
    return small.segments.some(segment => large.query(expand(box(segment), gap))
      .some(other => nearSegments(segment, other, gap)));
  }
  function containsPoint(a: Shape, b: Shape): boolean {
    const first = b.points[0];
    return a.kind === "area" && !!first && pointInPolygon(first, a.points);
  }
  function nearBody(a: Shape, b: Shape, gap: number): boolean {
    return containsPoint(a, b) || containsPoint(b, a) || nearOutline(a, b, gap + radius(a) + radius(b));
  }
  function qualifies(source: Shape): boolean {
    const bounds = featureBounds(source);
    if (!seaNear(expand(bounds, coastReach)).some(sea => nearBody(source, sea, coastReach))) return false;
    // A wide, explicitly dry island can contain a truly inland lake even
    // inside the raw sea polygon. Require one source to certify the
    // complete inner separation. Ambiguous overlapping fills preserve
    // the established coastal stock rather than inventing a divide.
    return !landNear(bounds).some(land => containsPoint(land, source) &&
      !nearOutline(source, land, coastReach + radius(source)));
  }
  const inferred = new WeakMap<Shape, boolean>();
  const settled = new Map<string, boolean>();
  function classify(first: Shape) {
    // Resolve only the requested connected component. Spatial pruning is
    // on whole features/edges, not a row per square kilometre.
    const queue = [first], members = new Set([first.id]);
    let coastal = false;
    for (const f of queue) {
      coastal ||= qualifies(f);
      for (const neighbor of freshNear(featureBounds(f))) {
        if (members.has(neighbor.id) || !nearBody(f, neighbor, 0)) continue;
        members.add(neighbor.id);
        queue.push(neighbor);
      }
    }
    for (const id of members) settled.set(id, coastal);
    return coastal;
  }
  return (source) => {
    const authored = known.get(source.id);
    if (authored) return settled.get(authored.id) ?? classify(authored);
    // Inferred wetlands cannot change the membership of a literal source.
    const existing = inferred.get(source);
    if (existing !== undefined) return existing;
    const result = qualifies(source);
    inferred.set(source, result);
    return result;
  };
}
