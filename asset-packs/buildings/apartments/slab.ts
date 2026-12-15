import type { Draft, V } from "../houses/draft";
import { deck, type Well } from "./interior/plan";
import { edges, type Point } from "./massing";
import type { Apartment } from "./parameters";

/** Physical stock beneath a faceted slab. No extra visible faces or mesh colliders. */
export interface Bearing {
  /** Same occurrence as the rendered slab. */ readonly id: string;
  /** Section-local centre of the contact strip. */ readonly center: V;
  /** Full width, thickness and depth of this strip. */ readonly size: V;
}

/** @param a - Initial point. @param b - Middle station. @param c - New station.
 * @returns Signed twice-area, positive at a left turn. */
function turn(a: Point, b: Point, c: Point) {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

/** @param points - Projected boundaries from either side of a shared slab.
 * @returns Their clockwise convex hull. Sweeping the two sorted chains costs O(n log n).
 * The 10 mm² cutoff removes coincident and almost collinear course joints before
 * conversion to Float32. Connecting both outlines prevents light leaks at setbacks. */
export function hull(points: readonly Point[]): Point[] {
  const sorted = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const chain = (pts: Point[]) => {
    const list: Point[] = [];
    for (const p of pts) {
      while (list.length >= 2 && turn(list.at(-2) as Point, list.at(-1) as Point, p) >= -1e-5)
        list.pop();
      list.push(p);
    }
    list.pop();
    return list;
  };
  return [...chain(sorted), ...chain(sorted.reverse())];
}

/** @param ring - Clockwise stations. @param amount - Outward expansion in metres.
 * @returns Intersection of neighbouring offset support lines. Their bisector has
 * projection 1+dot(n,m) onto either unit normal, so dividing gives the exact width. */
export function offset(ring: readonly Point[], amount: number): Point[] {
  const normals = edges(ring).map(([a, b]): Point => {
    const x = a[1] - b[1],
      z = b[0] - a[0],
      length = Math.hypot(x, z);
    return [x / length, z / length];
  });
  return ring.map(([x, z], i) => {
    const a = normals.at(i - 1) as Point,
      b = normals[i] as Point;
    const k = amount / (1 + a[0] * b[0] + a[1] * b[1]);
    return [x + k * (a[0] + b[0]), z + k * (a[1] + b[1])];
  });
}

/** @param ring - Convex solid fragment. @param axis - X or Z. @param at - Cutting coordinate.
 * @param sign - Positive keeps the greater side, negative the lesser.
 * @returns Ordered clipping result, possibly empty. Only proper crossings need
 * interpolation. A point exactly on the cut already contributes its own endpoint. */
function clip(ring: readonly Point[], axis: 0 | 1, at: number, sign: number): Point[] {
  const out: Point[] = [];
  for (const [a, b] of edges(ring)) {
    const u = sign * (a[axis] - at),
      v = sign * (b[axis] - at);
    if (u >= 0) out.push(a);
    if (u * v < 0) {
      const t = u / (u - v);
      out.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
    }
  }
  return out;
}

/** @param ring - Slab before opening. @param holes - Disjoint vertical reservations.
 * @returns Convex strips around the through-holes. Cutting the leftmost well
 * first leaves the entire following well in the right remainder. */
function split(ring: readonly Point[], holes: readonly Well[]) {
  const pieces: (readonly Point[])[] = [];
  let tail = ring;
  for (const h of holes.slice().sort((a, b) => a.x0 - b.x0)) {
    pieces.push(clip(tail, 0, h.x0, -1));
    const strip = clip(clip(tail, 0, h.x0, 1), 0, h.x1, -1);
    pieces.push(clip(strip, 1, h.z0, -1), clip(strip, 1, h.z1, 1));
    tail = clip(tail, 0, h.x1, 1);
  }
  pieces.push(tail);
  return pieces;
}

/** @param ring - Convex tile without openings. @returns Axis-aligned station limits. */
function bounds(ring: readonly Point[]) {
  const xs = ring.map((p) => p[0]),
    zs = ring.map((p) => p[1]);
  return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
}

/** @param d - Requested level. @param p - Wing controls. @param parent - Owning storey or crown.
 * @param floor - Zero at grade, one past the last occupied floor for the roof.
 * @param ring - Outer visible slab boundary, including fascia allowance.
 * @param holes - Actual stair and shaft reservations in the same unrotated circulation frame.
 * @param bearings - Optional output for static contact strips on the reference pass only.
 * @param seat - Opt-in upper-skin partition for a co-axial stepped guest.
 * Its first panel replaces a patch of finish, not an entire bearing slab.
 * Simple orthogonal tiles use exact boxes. A curved edge is conservatively covered
 * by strips at most 0.65 m deep, cut AFTER the openings so no proxy can bridge a well. */
export function slab(
  d: Draft,
  p: Pick<Apartment, "floors" | "storeyHeight" | "interior" | "fins" | "bands"> & {
    readonly unfinished?: number;
  },
  parent: string,
  floor: number,
  ring: readonly Point[],
  holes: readonly Well[],
  bearings: Bearing[] = [],
  seat?: { readonly well: Well; readonly count: number; readonly insetM: number },
) {
  const top = floor * p.storeyHeight,
    base = top - deck;
  const id = parent + ".slab",
    type = "FloorSlab",
    finish = p.unfinished
      ? "stone"
      : floor === p.floors
        ? "roof"
        : floor === 0
          ? "stone"
          : p.fins > 0.55 && p.bands < 0.5
            ? "panel"
            : "trim";
  const options = { parent };
  const stock = ({ x0, x1, z0, z1 }: Well): Bearing => ({
    id,
    center: [(x0 + x1) / 2, top - deck / 2, (z0 + z1) / 2],
    size: [x1 - x0, deck, z1 - z0],
  });
  const pieces = split(ring, holes);
  // A single rectangular contact and draw suffices when the slab has no wells.
  // With holes, preserve one uninterrupted outer fascia and avoid internal cap faces.
  if (
    !seat &&
    pieces.length === 1 &&
    ring.length === 4 &&
    edges(ring).every(([a, b]) => Math.abs((a[0] - b[0]) * (a[1] - b[1])) < 1e-7)
  ) {
    const box = stock(bounds(ring));
    d.box(id, type, finish, box.center, box.size, { parent, solid: true });
    return;
  }
  if (seat) {
    // A private room keeps its single native supporting rectangle on
    // either side. The two end pieces belong to this very slab but
    // expose *distinct* contact slots consumed by each adjacent link.
    const { x0: left, x1: right, z0: rear, z1: front } = bounds(ring);
    const { x0, x1, z0, z1 } = seat.well;
    const topFace = (a: number, b: number, c: number, e: number, name = id) => {
      if (!(a < b && c < e)) throw RangeError("Collapsed stair bearing");
      d.face(
        name,
        type,
        !floor && name === id ? "stone" : "floor",
        [0, 1, 0],
        [
          [a, top, c],
          [a, top, e],
          [b, top, e],
          [b, top, c],
        ],
        options,
      );
    };
    topFace(left, x0, rear, front);
    topFace(x1, right, rear, front);
    if (!floor) {
      // Ground has NO through-hole. Its underside, perimeter and core
      // all remain. The first guest tread closes the only remaining
      // opening in the top skin between these narrow bearing cheeks.
      const edge = z1 - (z1 - z0) / seat.count;
      topFace(x0, x1, rear, edge);
      topFace(x0, x0 + seat.insetM, edge, z1);
      topFace(x1 - seat.insetM, x1, edge, z1);
    } else
      topFace(x0, x1, rear, z0, "stride." + String(floor - 1) + ".tread." + String(seat.count));
    topFace(x0, x1, z1, front, floor + 1 === p.floors ? id : "stride." + String(floor) + ".origin");
  }
  for (const piece of pieces) {
    const polygon = hull(piece);
    const rect = bounds(polygon);
    const rectangular =
      polygon.length === 4 &&
      edges(polygon).every(([a, b]) => Math.abs((a[0] - b[0]) * (a[1] - b[1])) < 1e-7);
    if (d.level === 0) {
      const n = rectangular ? 1 : Math.ceil((rect.z1 - rect.z0) / 0.65);
      for (let i = 0; i < n; i++) {
        const z = (j: number) => rect.z0 + ((rect.z1 - rect.z0) * j) / n;
        const strip = n === 1 ? polygon : clip(clip(polygon, 1, z(i), 1), 1, z(i + 1), -1);
        bearings.push(stock(bounds(strip)));
      }
    }
    const points = (y: number) => polygon.map(([x, z]): V => [x, y, z]);
    // The cutaway sees this face at almost normal incidence. Give it a diffuse
    // floor finish instead of the fascia's bright metallic paint. Sharing the
    // exact boundary avoids a second coplanar mesh around the wells.
    const surface = p.interior && floor < p.floors ? "floor" : finish;
    if (!seat) d.face(id, type, surface, [0, 1, 0], points(top), options);
    d.face(id, type, finish, [0, -1, 0], points(base), options);
  }
  const side = (a: Point, b: Point) => {
    d.face(
      id,
      type,
      finish,
      [a[1] - b[1], 0, b[0] - a[0]],
      [
        [a[0], base, a[1]],
        [b[0], base, b[1]],
        [b[0], top, b[1]],
        [a[0], top, a[1]],
      ],
      options,
    );
  };
  for (const [a, b] of edges(ring)) side(a, b);
  // Inner rims wind the other way, facing the light inside the stairwell.
  for (const { x0, x1, z0, z1 } of holes)
    for (const [a, b] of edges([
      [x0, z0],
      [x1, z0],
      [x1, z1],
      [x0, z1],
    ]))
      side(a, b);
}
