import type { Area, Bounds, Context, Feature, Issue, LandUseQuery, VectorMap, XZ } from "../contracts";
import { boundsOf, pointInPolygon } from "./geometry";
import { compareId, featureBounds, featureWidth, spatialIndex, touches } from "./spatial";

type Edge = Readonly<{ a: XZ; b: XZ; box: Bounds }>;

/** Area controls protect land, not just the point used as an object's pivot.
 * Return the winning authored source, or undefined for unprotected land. */
export type HistoricLand = (loop: readonly XZ[]) => string | undefined;

export class ContextConflict extends Error {
  constructor(readonly issue: Issue) {
    super(issue.message);
  }
}

/** @param loop - A simple boundary in metres. @param box - Query rectangle.
 * @returns Only edges able to cut that rectangle. A polygon completely
 * enclosing the request needs no edges; its interior still wins below. */
function cuts(loop: readonly XZ[], box: Bounds) {
  const edges: Edge[] = [];
  let a = loop.at(-1);
  for (const b of loop) {
    if (a) {
      const test = boundsOf([a, b]);
      if (touches(test, box)) edges.push({ a, b, box: test });
    }
    a = b;
  }
  return edges;
}

type GroundAxis = "era" | "landUse" | "density" | "region";
type Winner = (areas: readonly Area[], at: XZ) => Area | undefined;

/** @param map - Canonical source contours, never a streamed window.
 * @param axis - Independent categorical field whose area boundaries are indexed.
 * @param winner - Same containment, scope and priority as contextAt for this axis.
 * @returns A reusable predicate survey returning the first matching surface owner.
 *
 * Probe a vertical decomposition instead of an arbitrary sampling pitch.
 * Between successive vertex and edge-intersection X values, the order of
 * segment heights cannot change. One point in every occupied interval finds
 * even a thin or fully enclosed strip that all four footprint corners miss.
 * Edge-only contact does not consume a neighbour's land. Bound arrangement
 * work, and report excessive input rather than approving an untested site. */
function groundSurvey<A extends GroundAxis>(map: VectorMap, axis: A, winner: Winner) {
  const regions = map.features.filter((a): a is Area => a.kind === "area" && a.context?.[axis] !== undefined);
  const nearby = spatialIndex(regions.map((value) => ({ value, bounds: featureBounds(value) })));
  return (loop: readonly XZ[], matches: (value: Context[A] | undefined) => boolean) => {
    const base = matches(map.context?.[axis]) ? "world" : undefined;
    const box = boundsOf(loop);
    const regions = nearby(box).sort(compareId);
    if (!regions.length) return base;
    if (!base && !regions.some((a) => matches(a.context?.[axis]))) return;
    const fail = (): never => {
      throw new ContextConflict({
        code: "budget",
        bounds: box,
        message: "Too many overlapping " + axis + " boundaries for a safe footprint survey.",
      });
    };
    if (regions.length > 96) fail();
    const probe = (p: XZ) => {
      const a = winner(
        regions.filter((a) => pointInPolygon(p, a.points)),
        p,
      );
      return a ? (matches(a.context?.[axis]) ? a.id : undefined) : base;
    };
    if (loop.length === 1 && loop[0]) return probe(loop[0]);
    const edges = regions.flatMap((a) => cuts(a.points, box));
    const centre = { x: (box.min.x + box.max.x) / 2, z: (box.min.z + box.max.z) / 2 };
    if (!edges.length) return probe(centre);
    edges.push(...cuts(loop, box));
    if (edges.length > 192) fail();
    const xx = new Set([box.min.x, box.max.x]);
    for (const [i, e] of edges.entries()) {
      const dx = e.b.x - e.a.x,
        dz = e.b.z - e.a.z;
      for (const p of [e.a, e.b]) if (p.x > box.min.x && p.x < box.max.x) xx.add(p.x);
      for (let j = 0; j < i; j++) {
        const f = edges[j];
        if (!f) continue;
        if (!touches(e.box, f.box)) continue;
        const ux = f.b.x - f.a.x,
          uz = f.b.z - f.a.z,
          det = dx * uz - dz * ux;
        if (det === 0) continue;
        const tx = f.a.x - e.a.x,
          tz = f.a.z - e.a.z;
        const t = (tx * uz - tz * ux) / det,
          u = (tx * dz - tz * dx) / det;
        if (t <= 0 || t >= 1 || u <= 0 || u >= 1) continue;
        const x = e.a.x + t * dx;
        if (x > box.min.x && x < box.max.x) xx.add(x);
      }
    }
    if (xx.size > 512) fail();
    const xs = [...xx].sort((a, b) => a - b);
    let work = 0;
    for (let i = 1; i < xs.length; i++) {
      const x0 = xs[i - 1],
        x1 = xs[i];
      if (x0 === undefined || x1 === undefined || x1 - x0 < 1e-7) continue;
      const x = (x0 + x1) / 2;
      const zs: number[] = [];
      for (const e of edges) {
        if (x <= e.box.min.x || x >= e.box.max.x) continue;
        const z = e.a.z + ((x - e.a.x) * (e.b.z - e.a.z)) / (e.b.x - e.a.x);
        if (z >= box.min.z - 1e-7 && z <= box.max.z + 1e-7) zs.push(z);
      }
      zs.sort((a, b) => a - b);
      for (let j = 1; j < zs.length; j++) {
        const lo = zs[j - 1],
          hi = zs[j];
        if (lo === undefined || hi === undefined || hi - lo < 1e-7) continue;
        const p = { x, z: (lo + hi) / 2 };
        if (!pointInPolygon(p, loop)) continue;
        if (++work > 1024) fail();
        const blocker = probe(p);
        if (blocker) return blocker;
      }
    }
    return;
  };
}

/** @param map - Immutable admitted source from which town features may later be inferred.
 * @param winner - Effective era ownership when authored areas overlap.
 * @param inverse - Inspect non-medieval ground for walls wholly inside a medieval area.
 * @returns The existing full-footprint era check, bypassed on unaffected worlds.
 */
export function historicalLand(map: VectorMap, winner: Winner, inverse = false): HistoricLand | undefined {
  const covers = (era: string | undefined) => (era === "medieval") !== inverse;
  if (map.mode !== "exterior") return;
  if (!covers(map.context?.era) && !map.features.some((a) =>
    a.kind === "area" && !!a.context?.era && covers(a.context.era))) return;
  const survey = groundSurvey(map, "era", winner);
  return (loop) => survey(loop, covers);
}

/** @param polygon - A physical footprint in XZ metres, not its bounding box.
 * @returns Whether it encloses any area. Translate before measuring so narrow
 * lots retain precision even at the edge of the World coordinate budget.
 */
function hasArea(polygon: readonly XZ[]) {
  const [a] = polygon;
  if (!a || polygon.length < 3) return false;
  let twice = 0;
  let b = a;
  for (const c of polygon.slice(1)) {
    twice += (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x);
    b = c;
  }
  return Math.abs(twice) > 1e-14;
}

/** @param map - Canonical drawing with explicit exterior land uses only.
 * @param winner - Same effective land-use owner as the point context resolver.
 * @returns Two queries sharing one indexed survey; absent on legacy maps.
 * Whole containment tests for an excluded cell instead of trusting corners.
 */
export function landUseSurvey(map: VectorMap, winner: Winner): {
  landUseOverlap?: LandUseQuery;
  landUseCovers?: LandUseQuery;
} {
  if (map.mode !== "exterior" ||
    (map.context?.landUse === undefined && !map.features.some(
      (a) => a.kind === "area" && a.context?.landUse !== undefined,
    ))) return {};
  const survey = groundSurvey(map, "landUse", winner);
  return {
    landUseOverlap(polygon, uses) {
      return !!uses.length && hasArea(polygon) &&
        !!survey(polygon, (value) => uses.some((use) => value === use));
    },
    landUseCovers(polygon, uses) {
      return !!uses.length && hasArea(polygon) &&
        !survey(polygon, (value) => uses.every((use) => value !== use));
    },
  };
}

/** @param map - Admitted exterior source, not a transient page crop.
 * @param densityOwner - Effective area that owns the Director's density.
 * @param regionOwner - Effective area that owns the building tradition.
 * @returns Exact whole-footprint approval, only where the designer has
 * written a local low-rise context. An internal island or hairline strip
 * of another authority cannot slip past a four-corner check. */
export function quietDensitySurvey(map: VectorMap, densityOwner: Winner, regionOwner: Winner) {
  if (map.mode !== "exterior" || !map.features.some(f =>
    f.kind === "area" && (f.role === "context" || f.role === "district") &&
    typeof f.context?.density === "number" && f.context.density >= 0.32 && f.context.density <= 0.53)) return;
  const density = groundSurvey(map, "density", densityOwner);
  const region = groundSurvey(map, "region", regionOwner);
  return (ring: readonly XZ[], value: number) =>
    hasArea(ring) && !density(ring, (d) => d !== value) &&
    !region(ring, (r) => r !== "russia");
}

/** @param a - First world station. @param b - Last station.
 * @param radius - Half-width in metres. @param cap - Extra reach at sockets.
 * @returns A conservative swept rectangle. The end margin also covers joins
 * and turn hardware, unlike sampling stations or a line's world AABB. */
export function laneEnvelope(a: XZ, b: XZ, radius: number, cap = radius) {
  const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
  const u = (b.x - a.x) / len,
    v = (b.z - a.z) / len;
  const edge = (p: XZ, d: number, w: number) => ({
    x: p.x + u * d - v * w,
    z: p.z + v * d + u * w,
  });
  return [
    edge(a, -cap, -radius),
    edge(b, cap, -radius),
    edge(b, cap, radius),
    edge(a, -cap, radius),
  ];
}

/** @param drawing - Canonical sources, not an observer's clipped roads.
 * @param protect - Optional land survey. @returns A sourced refusal for an
 * indivisible authored line. Never silently chop an incompatible service
 * into disconnected stubs on either side of another era. */
export function corridorIssues(drawing: readonly Feature[], protect?: HistoricLand): Issue[] {
  const issues: Issue[] = [];
  for (const f of drawing) {
    if (
      f.kind !== "line" ||
      (f.role !== "tram" && !(f.role === "road" && f.context?.era && f.context.era !== "medieval"))
    )
      continue;
    const direct = f.role === "tram" && f.context?.era === "medieval";
    if (!protect && !direct) continue;
    for (let i = 1; i < f.points.length; i++) {
      const a = f.points[i - 1],
        b = f.points[i];
      if (!a || !b) continue;
      const loop = laneEnvelope(a, b, featureWidth(f) / 2);
      const origin = direct ? f.id : protect?.(loop);
      if (!origin) continue;
      issues.push({
        code: "conflict",
        source: f.id,
        bounds: boundsOf(loop),
        message: f.role + " " + f.id + " conflicts with medieval land from " + origin + ".",
      });
      break;
    }
  }
  return issues;
}
