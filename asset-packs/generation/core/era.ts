import type { Area, Bounds, Feature, Issue, VectorMap, XZ } from "../contracts";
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

/** @param map - Immutable admitted drawing before settlement inference.
 * @param winner - Same containment, scope and priority as contextAt, restricted
 * to area-era values. A point/line is not permission to change the ground.
 * @param inverse - Inspect non-medieval ground instead, for walls that must fit wholly inside.
 * @returns No survey for an indoor world or a drawing with no matching ground.
 *
 * Probe a vertical decomposition instead of an arbitrary sampling pitch.
 * Between successive vertex and edge-intersection X values, the order of
 * segment heights cannot change. One point in every occupied interval finds
 * even a thin or fully enclosed strip that all four footprint corners miss.
 * Edge-only contact does not consume a neighbour's land. Bound arrangement
 * work, and report excessive input rather than approving an untested site. */
export function historicalLand(
  map: VectorMap,
  winner: (areas: readonly Area[], at: XZ) => Area | undefined,
  inverse = false,
): HistoricLand | undefined {
  const covers = (era: string | undefined) => (era === "medieval") !== inverse;
  const base = covers(map.context?.era) ? "world" : undefined;
  if (map.mode !== "exterior") return;
  const regions = map.features.filter((a): a is Area => a.kind === "area" && !!a.context?.era);
  if (!base && !regions.some((a) => covers(a.context?.era))) return;
  const nearby = spatialIndex(regions.map((value) => ({ value, bounds: featureBounds(value) })));
  return (loop) => {
    const box = boundsOf(loop);
    const regions = nearby(box).sort(compareId);
    if (!regions.length) return base;
    if (!base && !regions.some((a) => covers(a.context?.era))) return;
    const fail = (): never => {
      throw new ContextConflict({
        code: "budget",
        bounds: box,
        message: "Too many overlapping era boundaries for a safe footprint survey.",
      });
    };
    if (regions.length > 96) fail();
    const probe = (p: XZ) => {
      const a = winner(
        regions.filter((a) => pointInPolygon(p, a.points)),
        p,
      );
      return a ? (covers(a.context?.era) ? a.id : undefined) : base;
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
