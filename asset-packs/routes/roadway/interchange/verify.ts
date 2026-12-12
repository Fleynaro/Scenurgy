import { cross, dot, joinTolerance, sub, validPort } from "../../core/index";
import { routeBudget } from "../../core/skin";
import type { Point, RoutePort } from "../../core/index";

/** Subrange measured in packed XYZ components. */
export interface ContactSpan {
  readonly first: number;
  readonly last: number;
}
/**
 * @param vertices - Actual physical surface, independent of the socket claim.
 * @param range - Own contact indices. @param port - Requested cross-section.
 * @returns Covered width. Check collinear edges of upward triangles; a vertical
 * wall or a coincident underside is not evidence of a drivable connection.
 * Union intervals along local X to reveal a missing island, not just a gap
 * at the centre or one corner. A mismatched height leaves no valid interval.
 */
export function measuredWidth(vertices: ArrayLike<number>, range: ContactSpan, port: RoutePort) {
  // Guard the public probe as well as the internal builder. A malformed range
  // must not extend a survey past the contact buffer or stall its traversal.
  if (
    !validPort(port) ||
    !Number.isSafeInteger(range.first) ||
    !Number.isSafeInteger(range.last) ||
    range.first < 0 ||
    range.first % 9 !== 0 ||
    range.last % 9 !== 0 ||
    range.last <= range.first ||
    range.last > vertices.length ||
    range.last - range.first > 9 * routeBudget.contacts
  )
    throw new RangeError("Invalid contact interval or port");
  const intervals: [number, number][] = [];
  const at = (i: number): Point => [
    vertices[i] ?? NaN,
    vertices[i + 1] ?? NaN,
    vertices[i + 2] ?? NaN,
  ];
  for (let i = range.first; i < range.last; i += 9) {
    const a = at(i),
      b = at(i + 3),
      c = at(i + 6);
    const normal = dot(cross(sub(b, a), sub(c, a)), port.up);
    if (!Number.isFinite(normal)) throw new RangeError("Invalid contact coordinates");
    if (normal <= 0) continue;
    const points: number[] = [];
    for (const v of [a, b, c]) {
      const delta = sub(v, port.center);
      if (
        Math.abs(dot(delta, port.up)) <= joinTolerance &&
        Math.abs(dot(delta, port.forward)) <= joinTolerance
      )
        points.push(dot(delta, port.right));
    }
    if (points.length >= 2) intervals.push([Math.min(...points), Math.max(...points)]);
  }
  let end = -port.width / 2;
  for (const [lo, hi] of intervals.sort(([l], [r]) => l - r)) {
    if (lo > end + joinTolerance) break;
    end = Math.max(end, hi);
  }
  if (end < port.width / 2 - joinTolerance)
    throw new RangeError("No continuous measured support at " + port.id);
  return Math.min(port.width, end + port.width / 2);
}
/** A convex footprint in XZ with a conservative Y envelope. */
export interface Cell {
  /** Owner of the station range. */ readonly owner: string;
  /** Strip or triangular junction cell. */ readonly polygon: readonly Point[];
  /** Bottom of actual course and understructure, metres. */ readonly low: number;
  /** Highest surface demanding traffic headroom. */ readonly top: number;
  /** Explicit span eligible for an overpass. */ readonly deck: boolean;
  /** A shaft blocks the full height. */ readonly shaft?: boolean;
}
/** @param a - First convex polygon. @param b - Second convex polygon.
 * @returns Strict interior intersection by separating axes. Zero-area
 * contact at a clipped mouth is legal. Use a metric tolerance rather than
 * one scaled implicitly by the arbitrary length of each polygon edge. */
function overlaps(a: readonly Point[], b: readonly Point[]) {
  for (const polygon of [a, b])
    for (const [i, p] of polygon.entries()) {
      const q = polygon[(i + 1) % polygon.length];
      if (!q) throw new RangeError("Invalid footprint");
      const x = q[2] - p[2],
        z = p[0] - q[0],
        epsilon = joinTolerance * Math.hypot(x, z);
      if (epsilon === 0) continue;
      const project = (v: Point) => x * v[0] + z * v[2];
      const first = a.map(project),
        second = b.map(project);
      if (
        Math.max(...first) <= Math.min(...second) + epsilon ||
        Math.max(...second) <= Math.min(...first) + epsilon
      )
        return false;
    }
  return true;
}
/** @param cells - Physical footprint samples in metres. @param clearance -
 * Required free headroom. @returns Minimum verified gap per pair. This
 * sweep only visits overlaps of *both* coordinate intervals; a separate
 * work budget prevents an adversarial stack consuming quadratic time. */
export function verifyOverpasses(cells: readonly Cell[], clearance: number) {
  const intervals = cells
    .map((cell) => {
      const xs = cell.polygon.map((p) => p[0]),
        zs = cell.polygon.map((p) => p[2]);
      return {
        cell,
        left: Math.min(...xs),
        right: Math.max(...xs),
        rear: Math.min(...zs),
        front: Math.max(...zs),
      };
    })
    .sort((a, b) => a.left - b.left);
  const gaps = new Map<string, number>();
  let visits = 0;
  for (const [i, a] of intervals.entries()) {
    for (let j = i + 1; j < intervals.length; j++) {
      const b = intervals[j];
      if (!b || b.left >= a.right - joinTolerance) break;
      if (++visits > 500000) throw new RangeError("Crossing survey budget exceeded");
      if (
        a.cell.owner === b.cell.owner ||
        a.front <= b.rear + joinTolerance ||
        a.rear >= b.front - joinTolerance ||
        !overlaps(a.cell.polygon, b.cell.polygon)
      )
        continue;
      const [upper, lower] = a.cell.top > b.cell.top ? [a.cell, b.cell] : [b.cell, a.cell];
      const id = upper.owner + " above " + lower.owner;
      const gap = upper.low - lower.top;
      if (upper.shaft || lower.shaft) throw new RangeError("Blocked by support: " + id);
      if (gap < clearance)
        throw new RangeError(
          "Insufficient clearance; use an explicit junction or lift the span: " + id,
        );
      if (!upper.deck) throw new RangeError("Crossing requires an explicit bridge: " + id);
      gaps.set(id, Math.min(gap, gaps.get(id) ?? Infinity));
    }
  }
  return Array.from(gaps, ([pair, metres]) => ({ pair, metres }));
}
/** @param owner - Platform or deck. @param p - Footing centre.
 * @param r - Envelope radius. @param top - Maximum shaft height coordinate.
 * @returns Conservative square around a foundation, not an optical collision. */
export function shaftCell(owner: string, p: Point, r: number, top: number): Cell {
  const [x, y, z] = p;
  return {
    owner,
    low: y,
    top,
    deck: false,
    shaft: true,
    polygon: [
      [x - r, y, z - r],
      [x - r, y, z + r],
      [x + r, y, z + r],
      [x + r, y, z - r],
    ],
  };
}
