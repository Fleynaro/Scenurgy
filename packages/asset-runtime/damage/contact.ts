import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { at, cross, dot, sub, unit, vertex } from "./geometry";

export interface Box {
  readonly lo: Vec3;
  readonly hi: Vec3;
}
export interface Facet extends Box {
  readonly draw: number;
  readonly offset: number;
  readonly part: string;
  readonly p: readonly [Vec3, Vec3, Vec3];
  readonly n: Vec3;
  readonly center: Vec3;
  readonly area: number;
}

/** @param mesh - Material draw. @param draw - Its stable local index.
 * @param offset - First index within the draw. @param part - Physical binding.
 * @returns Exact geometric witness, ignoring collapsed Float32 slivers. */
export function face(
  mesh: GalleryMesh,
  draw: number,
  offset: number,
  part: string,
): Facet | undefined {
  const a = vertex(mesh, offset),
    b = vertex(mesh, offset + 1),
    c = vertex(mesh, offset + 2);
  const n = cross(sub(b, a), sub(c, a)),
    area = Math.hypot(...n) * 0.5;
  if (!(area > 0)) return;
  const lo: Vec3 = [
    Math.min(a[0], b[0], c[0]),
    Math.min(a[1], b[1], c[1]),
    Math.min(a[2], b[2], c[2]),
  ];
  const hi: Vec3 = [
    Math.max(a[0], b[0], c[0]),
    Math.max(a[1], b[1], c[1]),
    Math.max(a[2], b[2], c[2]),
  ];
  const center: Vec3 = [
    (a[0] + b[0] + c[0]) / 3,
    (a[1] + b[1] + c[1]) / 3,
    (a[2] + b[2] + c[2]) / 3,
  ];
  return { draw, offset, part, lo, hi, p: [a, b, c], n: unit(n), area, center };
}
function span(axis: Vec3, v: Vec3, origin: Vec3) {
  return (v[0] - origin[0]) * axis[0] + (v[1] - origin[1]) * axis[1] + (v[2] - origin[2]) * axis[2];
}
/** Project the opposite polygon onto each inward edge axis. If the contact is
 * only tangent, require a segment of positive length: touching at a point
 * must not keep a separated section suspended. */
function overlapsPlane(a: Facet, b: Facet, eps: number) {
  for (let i = 0; i < 3; i++) {
    const p = at(a.p, i),
      q = at(a.p, (i + 1) % 3),
      edge = sub(q, p);
    const length = Math.sqrt(dot(edge, edge)),
      inward = cross(a.n, edge);
    const x = span(inward, b.p[0], p),
      y = span(inward, b.p[1], p),
      z = span(inward, b.p[2], p);
    const high = Math.max(x, y, z),
      margin = eps * length;
    if (high < -margin) return false;
    if (high > margin) continue;
    let lo = Infinity,
      hi = -Infinity;
    for (const v of b.p)
      if (Math.abs(span(inward, v, p)) <= margin) {
        const t = span(edge, v, p) / length;
        lo = Math.min(lo, t);
        hi = Math.max(hi, t);
      }
    if (Math.min(length, hi) - Math.max(0, lo) <= eps) return false;
  }
  return true;
}
/** @param a - Triangle to section. @param b - Opposing plane.
 * @param axis - Common intersection line. @param eps - Drawing tolerance.
 * @returns Signed interval along the line, or undefined if separated. */
function chord(a: Facet, b: Facet, axis: Vec3, eps: number) {
  let lo = Infinity,
    hi = -Infinity;
  let prev = a.p[2],
    dp = span(b.n, prev, b.p[0]);
  for (const v of a.p) {
    const d = span(b.n, v, b.p[0]);
    if (Math.abs(d) <= eps) {
      const t = dot(axis, v);
      lo = Math.min(lo, t);
      hi = Math.max(hi, t);
    } else if ((dp < -eps && d > eps) || (dp > eps && d < -eps)) {
      const t = dot(axis, prev) + (span(axis, v, prev) * dp) / (dp - d);
      lo = Math.min(lo, t);
      hi = Math.max(hi, t);
    }
    prev = v;
    dp = d;
  }
  return hi - lo > eps ? { lo, hi } : undefined;
}
/** @param a - Carrier face. @param b - Candidate. @param eps - Tolerance
 * tied to the Float32 drawing scale, never the visual effect radius.
 * @returns True for geometric edge/area contact, including non-conforming
 * T seams. Neither common paint nor a common part ID is evidence. */
export function touches(a: Facet, b: Facet, eps: number) {
  const x = span(a.n, b.p[0], a.p[0]),
    y = span(a.n, b.p[1], a.p[0]),
    z = span(a.n, b.p[2], a.p[0]);
  if (Math.min(x, y, z) > eps || Math.max(x, y, z) < -eps) return false;
  if (Math.abs(x) <= eps && Math.abs(y) <= eps && Math.abs(z) <= eps)
    return overlapsPlane(a, b, eps) && overlapsPlane(b, a, eps);
  const dir = cross(a.n, b.n);
  if (dot(dir, dir) < 1e-22) return false;
  const axis = unit(dir),
    s = chord(a, b, axis, eps);
  if (!s) return false;
  const t = chord(b, a, axis, eps);
  return t !== undefined && Math.min(s.hi, t.hi) - Math.max(s.lo, t.lo) > eps;
}

/** @param f - Carrier witness. @param p - Point to attach.
 * @returns Squared distance to the actual triangle, not its centre. */
export function distanceToFace(f: Facet, p: Vec3) {
  let outside = false,
    best = Infinity;
  for (let k = 0; k < 3; k++) {
    const a = at(f.p, k),
      edge = sub(at(f.p, (k + 1) % 3), a),
      q = sub(p, a);
    if (dot(cross(edge, q), f.n) < 0) outside = true;
    const t = Math.max(0, Math.min(1, dot(edge, q) / dot(edge, edge)));
    const x = q[0] - edge[0] * t,
      y = q[1] - edge[1] * t,
      z = q[2] - edge[2] * t;
    best = Math.min(best, x * x + y * y + z * z);
  }
  const h = span(f.n, p, f.p[0]);
  return outside ? best : h * h;
}

/** @param a - First face. @param b - Second face. @param gap - Maximum shallow seam gap.
 * @returns A positive contact segment, or a nearly parallel pair with a
 * finite interior patch. Never turn a corner, a shared material, a near
 * vertex, or just overlapping page boxes into an inferred attachment. */
export function bearing(a: Facet, b: Facet, gap: number) {
  // A complete T-seam need not have opposing normals or shared vertices.
  if (touches(a, b, gap * 0.035)) return true;
  if (Math.abs(dot(a.n, b.n)) < 0.9999) return false;
  // Separating axes of both projected triangles. Use *negative* padding:
  // a near-parallel pair must actually overlap beyond the drawing tolerance.
  for (const [left, right] of [
    [a, b],
    [b, a],
  ] as const) {
    for (const p of right.p) if (Math.abs(span(left.n, p, left.p[0])) > gap) return false;
    for (let i = 0; i < 3; i++) {
      const p = at(left.p, i),
        edge = sub(at(left.p, (i + 1) % 3), p);
      const axis = cross(left.n, edge),
        margin = gap * 2 * Math.sqrt(dot(edge, edge));
      if (
        Math.max(span(axis, right.p[0], p), span(axis, right.p[1], p), span(axis, right.p[2], p)) <=
        margin
      )
        return false;
    }
  }
  return true;
}
