import type { FractureComponent, GalleryMesh } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { at, cross, jitter, offset, sub, unit, vertex } from "./geometry";
import type { FractureHit } from "./types";

export interface Corner {
  readonly p: Vec3;
  readonly weights: Vec3;
}
interface Plane {
  readonly axis: Vec3;
  readonly limit: number;
}
export interface Stamp {
  readonly point: Vec3;
  readonly normal: Vec3;
  readonly planes: readonly Plane[];
  readonly radius: number;
  readonly depth: number;
  readonly dent: boolean;
}
export interface Cut {
  readonly inside: Corner[];
  readonly retained: Corner[][];
  readonly stamp: Stamp;
}

/** @param hit - Common contact and orientation. @param component - Material response.
 * @param radius - Nominal patch extent. @param force - Unitless gameplay amount.
 * @param serial - Session sequence. @returns A shared rough-edged convex volume.
 * Adjacent triangles use the SAME planes to avoid light leaks at every seam. */
export function stampAt(
  hit: FractureHit,
  component: FractureComponent,
  radius: number,
  force: number,
  serial: number,
): Stamp {
  const n = hit.normal,
    s = unit(cross(n, Math.abs(n[2]) < 0.85 ? [0, 0, 1] : [0, 1, 0])),
    v = cross(n, s);
  const random = jitter(9281 + Math.imul(serial, 15485863)),
    rotation = random() * Math.PI;
  const r = radius * (1 - 0.45 * component.toughness),
    dent = force < 0.78 * component.toughness;
  const depth = Math.min(
    component.recessDepth ?? Infinity,
    Math.min(r * 0.62, Math.max(r * 0.09, component.thickness)) * (dent ? 0.5 : 1),
  );
  const planes: Plane[] = [
    { axis: n, limit: r * 0.8 },
    {
      axis: [-n[0], -n[1], -n[2]],
      limit: dent || component.recessDepth !== undefined ? depth : r * 0.97,
    },
  ];
  for (let i = 0; i < 10; i++) {
    const angle = rotation + ((i + 0.32 * component.roughness * (random() - 0.5)) * Math.PI) / 5;
    const axis = offset(offset([0, 0, 0], s, Math.cos(angle)), v, Math.sin(angle));
    planes.push({ axis, limit: r * (0.9 + component.roughness * 0.31 * (random() - 0.5)) });
  }
  if (component.solid && !dent) {
    // A chipped volume should not read as a perfect flat-bottomed bore.
    // Five independently inclined facets taper the foot of the recess;
    // the small central floor retains full reach. The same half-spaces
    // partition the exterior, old scars and all fresh section boundaries.
    for (let i = 0; i < 5; i++) {
      const angle = rotation + (2 * Math.PI * (i + 0.35 * random())) / 5;
      const slope = 0.32 + random() * 0.46;
      const tangent = offset(offset([0, 0, 0], s, Math.cos(angle)), v, Math.sin(angle));
      planes.push({
        axis: unit(offset(offset([0, 0, 0], n, -1), tangent, slope)),
        limit: (r * (0.99 + random() * 0.12)) / Math.hypot(1, slope),
      });
    }
  }
  return { point: hit.point, normal: n, planes, radius: r, depth, dent };
}
function distance(point: Vec3, origin: Vec3, plane: Plane) {
  const d = plane.axis;
  return (
    (point[0] - origin[0]) * d[0] +
    (point[1] - origin[1]) * d[1] +
    (point[2] - origin[2]) * d[2] -
    plane.limit
  );
}
/** @param a - First corner. @param b - Its successor.
 * @param s - Common cutter. @returns True only for fresh cut edges; never
 * extrude every triangle edge (that would leave internal baffles). */
export function freshEdge(a: Corner, b: Corner, s: Stamp) {
  const eps = s.radius * 1e-7;
  return s.planes.some(
    (p) => Math.abs(distance(a.p, s.point, p)) < eps && Math.abs(distance(b.p, s.point, p)) < eps,
  );
}
function cornerKey({ p }: Corner, stamp: Stamp) {
  return sub(p, stamp.point)
    .map((x) => Math.round(x / (stamp.radius * 1e-7)))
    .join(",");
}
/** @param drafts - Clipped faces of one protected owner, across all draws.
 * @returns Directed starting corners of its exposed perimeter. An inset
 * backing can meet an original panel end before reaching the cutter edge.
 * Seal that return too, or glancing views see past the displaced plate.
 * Count shared edges by position (UV/paint seams duplicate vertices), so
 * neither the tessellation nor a material break adds internal baffles. */
export function recessPerimeter(drafts: ReadonlyMap<number, ReadonlyMap<number, Cut>>) {
  const border = new Set<Corner>();
  const edges = new Map<string, Corner | null>();
  for (const edits of drafts.values())
    for (const { inside, stamp } of edits.values()) {
      let a = at(inside, inside.length - 1);
      let start = cornerKey(a, stamp);
      for (const b of inside) {
        const end = cornerKey(b, stamp);
        if (freshEdge(a, b, stamp)) border.add(a);
        else if (start !== end) {
          const id = start < end ? start + ":" + end : end + ":" + start;
          edges.set(id, edges.has(id) ? null : a);
          if (edges.size > 65536) throw RangeError("Recess perimeter budget exceeded");
        }
        a = b;
        start = end;
      }
    }
  // A return abutting a pre-existing opening must follow the authored
  // footprint, even with several islands sharing one provider identity.
  // Mark both endpoints including duplicated vertices on the next face.
  const original = new Set<string>();
  for (const [id, edge] of edges) {
    if (!edge) continue;
    border.add(edge);
    const split = id.indexOf(":");
    original.add(id.slice(0, split));
    original.add(id.slice(split + 1));
  }
  return {
    has: (v: Corner) => border.has(v),
    natural: (v: Corner, stamp: Stamp) => original.has(cornerKey(v, stamp)),
  };
}
/** @param m - Indexed plate. @param k - Triangle start. @param s - Material cutter.
 * @returns Convex exterior pieces and missing polygon, or no edit.
 * Each plane peels one convex strip from the region still inside every
 * earlier plane. Propagating barycentric weights retains UVs and pigment. */
export function partition(
  m: GalleryMesh,
  k: number,
  s: Pick<Stamp, "planes" | "point" | "radius">,
): Omit<Cut, "stamp"> | undefined {
  const a = vertex(m, k),
    b = vertex(m, k + 1),
    c = vertex(m, k + 2);
  for (const axis of [0, 1, 2] as const) {
    const lo = s.point[axis] - 1.85 * s.radius,
      hi = s.point[axis] + 1.85 * s.radius;
    if (Math.max(a[axis], b[axis], c[axis]) < lo || Math.min(a[axis], b[axis], c[axis]) > hi)
      return;
  }
  let polygon: Corner[] = [
    { p: a, weights: [1, 0, 0] },
    { p: b, weights: [0, 1, 0] },
    { p: c, weights: [0, 0, 1] },
  ];
  const retained: Corner[][] = [];
  const epsilon = s.radius * 1e-9;
  for (const plane of s.planes) {
    let positive = false,
      negative = false;
    for (const corner of polygon) {
      const f = distance(corner.p, s.point, plane);
      positive ||= f > epsilon;
      negative ||= f < -epsilon;
    }
    if (!positive) continue;
    if (!negative) return;
    const inner: Corner[] = [],
      outer: Corner[] = [];
    let u = at(polygon, polygon.length - 1),
      du = distance(u.p, s.point, plane);
    for (const w of polygon) {
      const dw = distance(w.p, s.point, plane);
      if ((du > epsilon && dw < -epsilon) || (du < -epsilon && dw > epsilon)) {
        const fraction = du / (du - dw);
        const joint: Corner = {
          p: offset(u.p, sub(w.p, u.p), fraction),
          weights: offset(u.weights, sub(w.weights, u.weights), fraction),
        };
        inner.push(joint);
        outer.push(joint);
      }
      if (dw <= epsilon) inner.push(w);
      if (dw >= -epsilon) outer.push(w);
      u = w;
      du = dw;
    }
    if (inner.length < 3) return;
    if (outer.length >= 3) retained.push(outer);
    polygon = inner;
  }
  return { inside: polygon, retained };
}

/** @param m - Indexed draw. @param k - Triangle offset. @param s - Cut profile.
 * @returns Partition plus fragment response when the cutter intersects. */
export function carve(m: GalleryMesh, k: number, s: Stamp): Cut | undefined {
  const result = partition(m, k, s);
  return result ? { ...result, stamp: s } : undefined;
}
