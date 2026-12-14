import type { Draft, Finish, V } from "../../houses/draft";
import { edges } from "../../apartments/massing";
import { offset } from "../../apartments/slab";
import type { Hall, Point } from "../plan";

/** A vertical 16 cm sandwich depth gives every slanted joint exactly the same
 * edge on both skins. The outer gauge normal to a slope is smaller by cos(pitch). */
export const gauge = 0.16;
/** In metres. Keep distinct stock cuts above a Float32 unit at the farthest
 * permitted campus corner. A near-tangent cut snaps to the incident vertex. */
export const tolerance = 0.0002;

/** Centred right-handed u,Y,v frame. u crosses ridges, v follows them. Turning the
 * roof rotates its frame relative to the same world walls rather than exchanging
 * independent width/depth guesses. No mutable data survives the current survey. */
export class RoofFrame {
  /** Parent of all trims, slopes and frames over one hall. */ readonly id: string;
  /** Top of the supporting wall, in metres above grade. */ readonly base: number;
  /** Clear clockwise inside line of the wall. */ readonly inside: readonly Point[];
  /** Gable outside line, including true mitred wall thickness. */ readonly outside: readonly Point[];
  /** Projected contour of both roof skins and the fascia. */ readonly rim: readonly Point[];
  /** Half-span across the expanded cover in metres. */ readonly half: number;
  /** Half-length of the expanded cover along a ridge. */ readonly length: number;
  /** Material of the visible rafters. */ readonly frame: Finish;
  /** Light-coloured or contrast band above the eaves. */ readonly band: Finish;

  /** @param d - The current level's geometry sink.
   * @param hall - A fitted, convex hall in shared site coordinates. */
  constructor(
    readonly d: Draft,
    readonly hall: Hall,
  ) {
    const { p, x, z, ring } = hall;
    this.id = hall.id + ".roof";
    this.base = p.storeyHeight * p.floors;
    this.inside = ring.map(([a, b]): Point => (p.transverseRoof ? [b - z, x - a] : [a - x, b - z]));
    this.outside = offset(this.inside, p.wallThickness);
    this.rim = offset(this.inside, p.wallThickness + p.overhang);
    this.half = Math.max(...this.rim.map(([u]) => u));
    this.length = Math.max(...this.rim.map(([, v]) => v));
    this.frame =
      Math.max(p.vernacular, p.medieval) > 0.5 || p.roofStock === "wood" ? "beam" : "panel";
    this.band =
      Math.max(p.steampunk, p.constructivist, p.highTech, p.cyberpunk) > 0.5 ? "accent" : "trim";
    d.group(this.id, "Roof", [x, this.base, z], hall.id);
  }
  /** @param u - Across the ridge. @param y - Elevation above grade. @param v - Along ridge.
   * @returns Absolute metres. A quarter turn about negative Y sends local X into site +Z. */
  at(u: number, y: number, v: number): V {
    const { x, z, p } = this.hall;
    return p.transverseRoof ? [x - v, y, z + u] : [x + u, y, z + v];
  }
  /** @param a - First edge station. @param b - Next clockwise station.
   * @param sign - Flip to see the lining from inside the shed.
   * @returns An outward half-space hint in absolute axes. The left normal of a
   * clockwise plan is exterior. The mesh emitter computes the true face normal. */
  normal(a: Point, b: Point, sign = 1): V {
    const u = sign * (a[1] - b[1]),
      v = sign * (b[0] - a[0]);
    return this.hall.p.transverseRoof ? [-v, 0, u] : [u, 0, v];
  }
}

/** @param ring - Clockwise polygon in the local horizontal frame.
 * @param a - First cut, inclusive. @param b - Last cut, inclusive.
 * @param axis - 0 for u, 1 for v.
 * @returns Convex strip formed by two parallel lines. Each proper crossing is
 * inserted in traversal order, including when a single edge spans both cuts.
 * Half-open crossing tests avoid producing a vertex twice at a tangent. */
export function strip(ring: readonly Point[], a: number, b: number, axis: 0 | 1 = 0): Point[] {
  const result: Point[] = [];
  const other = (1 - axis) as 0 | 1;
  const snap = (u: number) =>
    Math.abs(u - a) < tolerance ? a : Math.abs(u - b) < tolerance ? b : u;
  for (const [from, to] of edges(ring)) {
    const u = snap(from[axis]),
      v = snap(to[axis]);
    if (u >= a && u <= b) result.push(axis === 0 ? [u, from[other]] : [from[other], u]);
    if (u === v) continue;
    for (const x of u < v ? [a, b] : [b, a]) {
      if ((x - u) * (x - v) >= 0) continue;
      const t = (x - u) / (v - u),
        c = from[other] + t * (to[other] - from[other]);
      result.push(axis === 0 ? [x, c] : [c, x]);
    }
  }
  return result;
}

/** @param ring - Convex contour. @param axis - Coordinate that is held fixed.
 * @param at - A station between the two support lines of the contour.
 * @returns Measured limits on the other axis. Use the extreme intersections,
 * including an entire coincident edge, so a rib fits a curved wall too. */
export function chord(ring: readonly Point[], axis: 0 | 1, at: number): Point {
  let lo = Infinity,
    hi = -Infinity;
  const other = (1 - axis) as 0 | 1;
  for (const [a, b] of edges(ring)) {
    const x = a[axis] - at,
      y = b[axis] - at;
    if (x * y > 0) continue;
    const p = x === y ? a[other] : a[other] + ((b[other] - a[other]) * x) / (x - y);
    lo = Math.min(lo, p);
    hi = Math.max(hi, p);
  }
  return [lo, hi];
}
