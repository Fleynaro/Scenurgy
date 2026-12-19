import type { Draft, Shape, V } from "../../houses/draft";
import { edges, type Point } from "../massing";

/** @param ring - Convex horizontal footprint in site metres.
 * @param z - Horizontal scan station, including the extreme vertices.
 * @returns Closed X interval. Horizontal edges contribute both ends via
 * their adjacent edges. The tolerance only coalesces transformed vertices. */
function chord(ring: readonly Point[], z: number): Point {
  let lo = Infinity,
    hi = -Infinity;
  for (const [[a, b], [x, y]] of edges(ring)) {
    if (Math.abs(y - b) < 1e-8 || z < Math.min(b, y) - 1e-8 || z > Math.max(b, y) + 1e-8) continue;
    const hit = a + (x - a) * Math.max(0, Math.min(1, (z - b) / (y - b)));
    lo = Math.min(lo, hit);
    hi = Math.max(hi, hit);
  }
  if (lo > hi) throw Error("Missing deck chord");
  return [lo, hi];
}

/** @param d - Worker-local stock. @param shape - Surveyed upper face.
 * @param base - Measured underside height in metres. @param polygon - Clockwise
 * residual cheek, disjoint from the bearing rectangle. @returns Nothing.
 * Preserve the exact facade line on swept plans. Wedge faces use a distinct
 * interval so they cannot be mistaken for a sequence of six-face prisms. */
function cheek(d: Draft, shape: Shape, base: number, polygon: readonly Point[]) {
  const clean = polygon.filter(([x, z], i) => {
    const prior = polygon[(i + polygon.length - 1) % polygon.length];
    return prior && Math.hypot(prior[0] - x, prior[1] - z) > 1e-6;
  });
  if (clean.length < 3) return;
  const at = shape.center[1],
    id = shape.id + ".rim";
  for (const [y, sign] of [
    [at, 1],
    [base, -1],
  ] as const)
    d.face(
      id,
      shape.type,
      shape.finish,
      [0, sign, 0],
      clean.map(([x, z]): V => [x, y, z]),
      shape.options,
    );
  for (const [[x, z], [a, b]] of edges(clean))
    d.face(
      id,
      shape.type,
      shape.finish,
      [z - b, 0, a - x],
      [
        [x, at, z],
        [a, at, b],
        [a, base, b],
        [x, base, z],
      ],
      shape.options,
    );
}

/** @param d - Working schedule. @param shape - Single convex slab tile.
 * @param base - Bottom of the surveyed slab. @returns Nothing.
 * A floor plan already split the outline around stairs and shafts. Between
 * consecutive vertex ordinates the two bounds are affine in Z. Their common
 * interval therefore lies inside every intermediate chord. Any remainder is
 * an exact triangular cheek. Subdivide only sloping edges whose lateral
 * excursion exceeds 18 cm so the unwalkable rim stays inside normal wall
 * thickness, with a hard work ceiling for pathological nearly flat returns. */
function fill(d: Draft, shape: Shape, base: number) {
  if (!shape.points) throw Error("Missing upper deck");
  const ring = shape.points.map(([x, , z]): Point => [x, z]);
  const stations = ring.map((p) => p[1]).sort((a, b) => a - b);
  const top = shape.center[1];
  for (let k = 1; k < stations.length; k++) {
    const z0 = Number(stations[k - 1]),
      z1 = Number(stations[k]);
    if (z1 - z0 < 1e-5) continue;
    const [a, b] = chord(ring, z0),
      [u, v] = chord(ring, z1);
    const n = Math.max(
      1,
      Math.min(64, Math.ceil(Math.max(Math.abs(a - u), Math.abs(b - v)) / 0.18)),
    );
    for (let i = 0; i < n; i++) {
      const l = a + ((u - a) * i) / n,
        r = b + ((v - b) * i) / n,
        L = a + ((u - a) * (i + 1)) / n,
        R = b + ((v - b) * (i + 1)) / n;
      const low = z0 + ((z1 - z0) * i) / n,
        high = z0 + ((z1 - z0) * (i + 1)) / n;
      const left = Math.max(l, L),
        right = Math.min(r, R);
      if (right - left <= 1e-5) {
        cheek(d, shape, base, [
          [l, low],
          [L, high],
          [R, high],
          [r, low],
        ]);
        continue;
      }
      d.box(
        shape.id,
        shape.type,
        shape.finish,
        [(left + right) / 2, (top + base) / 2, (low + high) / 2],
        [right - left, top - base, high - low],
        { solid: true, ...(shape.options.parent && { parent: shape.options.parent }) },
      );
      if (Math.abs(l - L) > 1e-5)
        cheek(d, shape, base, [
          [l, low],
          [L, high],
          [left, high],
          [left, low],
        ]);
      if (Math.abs(r - R) > 1e-5)
        cheek(d, shape, base, [
          [right, low],
          [right, high],
          [R, high],
          [r, low],
        ]);
      if (d.shapes.length > 64000) throw RangeError("Closed deck stock budget exceeded");
    }
  }
}

/** @param d - Complete resident survey, before batching.
 * @returns Nothing. Replace only paired faceted slab caps. Existing boxes
 * and independent finishes are already measured stock. Group by semantic
 * owner after all wing transforms, so one wing cannot fill another's well. */
export function closeDecks(d: Draft) {
  const bases = new Map<string, number>(),
    tops = new Set<string>();
  for (const s of d.shapes) {
    if (s.type !== "FloorSlab" || !s.points || !s.outward) continue;
    if (s.outward[1] < -0.99) bases.set(s.id, s.center[1]);
    if (s.outward[1] > 0.99) tops.add(s.id);
  }
  if (!bases.size) return;
  const original = d.shapes.splice(0);
  for (const s of original) {
    const base = bases.get(s.id);
    if (
      base === undefined ||
      !tops.has(s.id) ||
      s.type !== "FloorSlab" ||
      !s.points ||
      !s.outward
    ) {
      d.shapes.push(s);
      continue;
    }
    if (s.outward[1] > 0.99) fill(d, s, base);
  }
}
