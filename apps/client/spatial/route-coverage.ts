import type { Axis, Face, Point } from "./route-mesh";

/** Surface rectangle with an explicit outward normal, either an upward support or a west riser. */
export interface FacePatch {
  readonly normal: Axis;
  readonly sign: 1 | -1;
  readonly plane: number;
  readonly u: Axis;
  readonly v: Axis;
  readonly u0: number;
  readonly u1: number;
  readonly v0: number;
  readonly v1: number;
}
export const maxCoverFaces = 48;
type Fraction = readonly [bigint, bigint];
type Rail = readonly [Fraction, Fraction];
interface Slice {
  readonly lo: Rail;
  readonly hi: Rail;
}

/** Compare exact rational coordinates, never accepting tiny gaps by close-enough rounding. */
const order = (a: Fraction, b: Fraction) => a[0] * b[1] - b[0] * a[1];
const atMost = (a: Rail, b: Rail) => order(a[0], b[0]) <= 0n && order(a[1], b[1]) <= 0n;

/** @param a - Lower-u endpoint of an edge. @param b - Higher-u endpoint.
 * @param plane - Requested (u,v) coordinate axes. @param at - Location of the u slice.
 * @returns Exact v-coordinate where this edge meets the slice, positive denominator. */
function valueAt(a: Point, b: Point, plane: FacePatch, at: number): Fraction {
  const { u, v } = plane,
    dx = b[u] - a[u];
  return [BigInt(dx) * BigInt(a[v]) + BigInt(at - a[u]) * BigInt(b[v] - a[v]), BigInt(dx)];
}

/** @param face - Coplanar face whose u projection meets the open strip.
 * @param patch - Plane axes. @param left - Left strip limit. @param right - Right limit.
 * @returns The two affine endpoint tracks of this triangle's cross-section. A single point
 * on an event plane does not become support for the interior of the strip. */
function interval(face: Face, patch: FacePatch, left: number, right: number): Slice | undefined {
  const rails: Rail[] = [];
  const [a, b, c] = face.points;
  for (const [p, q] of [
    [a, b],
    [b, c],
    [c, a],
  ] as const) {
    const [s, t] = p[patch.u] < q[patch.u] ? [p, q] : [q, p];
    if (s[patch.u] <= left && t[patch.u] >= right)
      rails.push([valueAt(s, t, patch, left), valueAt(s, t, patch, right)]);
  }
  const [first, second] = rails;
  return first && second && rails.length === 2
    ? atMost(first, second)
      ? { lo: first, hi: second }
      : { lo: second, hi: first }
    : undefined;
}

/**
 * For every normalized u in [0,1], prove that at least one rail is on the required side of
 * the target. Each affine inequality holds on a prefix, a suffix, the whole interval or nowhere.
 * The largest prefix and smallest suffix must meet. In particular a diagonal may hand a boundary
 * over to a neighboring triangle at an exact nonintegral u without creating any hole.
 * @param rails - Lower or upper endpoint tracks from one persistently connected component.
 * @param bound - The requested v boundary in half-mm ticks.
 * @param side - 1 for value <= bound, -1 for value >= bound.
 * @returns Whether their union certifies this boundary throughout the entire strip. */
function spansLimit(rails: readonly Rail[], bound: number, side: 1 | -1): boolean {
  const z = BigInt(bound),
    sign = BigInt(side);
  let prefix: Fraction | undefined, suffix: Fraction | undefined;
  for (const [low, high] of rails) {
    // Put both signed endpoint differences over one positive denominator. Their linear
    // interpolation has the same sign and its zero is exactly at a/(a-b).
    const a = sign * (low[0] - z * low[1]) * high[1],
      b = sign * (high[0] - z * high[1]) * low[1];
    if (a <= 0n && b <= 0n) return true;
    if (a <= 0n && b > 0n) {
      const stop: Fraction = [-a, b - a];
      if (!prefix || order(prefix, stop) < 0n) prefix = stop;
    } else if (a > 0n && b <= 0n) {
      const begin: Fraction = [a, a - b];
      if (!suffix || order(begin, suffix) < 0n) suffix = begin;
    }
  }
  return prefix !== undefined && suffix !== undefined && order(prefix, suffix) >= 0n;
}

/** @param slices - Triangle intervals with affine endpoints throughout one strip.
 * @param low - Lower target v. @param high - Upper target v.
 * @returns Whether a continuously overlapping connected component covers the full strip:
 * pairwise overlap at both ends implies overlap at every interior u by affine interpolation.
 * The lower/upper envelope may change its contributing face inside the strip. Duplicated
 * triangles cannot compensate for a gap, including one hidden by equality of aggregate areas. */
function bridged(slices: readonly Slice[], low: number, high: number): boolean {
  const visited = new Set<number>();
  const overlaps = (a: Slice, b: Slice) => atMost(a.lo, b.hi) && atMost(b.lo, a.hi);
  for (const [seed] of slices.entries()) {
    if (visited.has(seed)) continue;
    visited.add(seed);
    const queue = [seed],
      lowRails: Rail[] = [],
      highRails: Rail[] = [];
    for (let i = 0; i < queue.length; i++) {
      const ind = queue[i],
        s = ind === undefined ? undefined : slices[ind];
      if (!s) return false;
      lowRails.push(s.lo);
      highRails.push(s.hi);
      for (const [j, t] of slices.entries())
        if (!visited.has(j) && overlaps(s, t)) {
          visited.add(j);
          queue.push(j);
        }
    }
    if (spansLimit(lowRails, low, 1) && spansLimit(highRails, high, -1)) return true;
  }
  return false;
}

/**
 * Certify a closed planar rectangle from actual upward-facing/west-facing triangles (no samples).
 * @param faces - One owner's indexed faces, in local half-millimetres.
 * @param patch - Surface orientation, rectangle and expected plane.
 * @returns Covered, missing geometrical proof, or an explicit work-budget refusal. Every strip
 * includes its two limiting sections, so a seam cannot be covered by an opposite-wound or
 * differently elevated face, and no extrapolation is made from the vertices at the two ends.
 */
export function covers(faces: readonly Face[], patch: FacePatch): "Covered" | "Missing" | "Budget" {
  const p = patch;
  const selected: Face[] = [];
  const breaks = new Set<number>([p.u0, p.u1]);
  for (const f of faces) {
    if (
      f.min[p.normal] !== p.plane ||
      f.max[p.normal] !== p.plane ||
      f.normal[p.normal] * p.sign <= 0 ||
      f.max[p.u] <= p.u0 ||
      f.min[p.u] >= p.u1 ||
      f.max[p.v] <= p.v0 ||
      f.min[p.v] >= p.v1
    )
      continue;
    if (selected.length >= maxCoverFaces) return "Budget";
    selected.push(f);
    for (const point of f.points)
      if (point[p.u] > p.u0 && point[p.u] < p.u1) breaks.add(point[p.u]);
  }
  const events = [...breaks].sort((a, b) => a - b);
  for (let i = 1; i < events.length; i++) {
    const a = events[i - 1],
      b = events[i];
    if (a === undefined || b === undefined) return "Missing";
    const slices = selected.flatMap((f) => {
      const s = interval(f, p, a, b);
      return s ? [s] : [];
    });
    if (!bridged(slices, p.v0, p.v1)) return "Missing";
  }
  return "Covered";
}
