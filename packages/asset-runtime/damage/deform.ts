import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { at, cross, dot, offset, sub, unit } from "./geometry";
import { project } from "./projection";
import { partition, type Corner } from "./section";
import { overlaps, type Page } from "./survey";
import type { FractureHit } from "./types";

/** Contact is a continuous piecewise affine field in model space. This is
 * important for welded panel edges: displacing only existing vertices leaves
 * holes where one material has intermediate vertices and another does not.
 * The shoulder goes slightly beyond the original surface, then returns to
 * zero. The shallow centre also makes repeated presses stable. */
const bands = [0.18, 0.65, 0.82];
const zero: Vec3 = [0, 0, 0];

function profile(t: number) {
  if (t <= 0.18) return 1;
  if (t <= 0.65) return 1 - (t - 0.18) * (0.8 / 0.47);
  if (t <= 0.82) return 0.2 - (t - 0.65) * (0.29 / 0.17);
  return t < 1 ? (t - 1) * 0.5 : 0;
}
/** @param hit - Shared contact frame. @returns Facets of the unit envelope.
 * The two depth caps gradually let the underlying material move less.
 * The steepest slope times the maximum depth and axial coefficient is
 * below one: a thin shell's second skin does not overtake its first. */
function axesFor(hit: FractureHit): Vec3[] {
  const n = hit.normal,
    u = unit(cross(n, Math.abs(n[2]) < 0.85 ? [0, 0, 1] : [0, 1, 0])),
    v = cross(n, u);
  const axes: Vec3[] = [offset(zero, n, 0.94), offset(zero, n, -0.94)];
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5;
    axes.push(offset(offset(zero, u, Math.cos(a)), v, Math.sin(a)));
  }
  return axes;
}

/** @param poly - Convex face. @param axis - Projected half-space.
 * @param point - Common origin. @param limit - Signed plane offset.
 * @param eps - Positional tolerance in local units.
 * @param lowWins - Assign coplanar faces to exactly one sector.
 * @returns Lower and higher portions. Reuse the polygon in one-sided cases. */
function bisect(
  poly: Corner[],
  axis: Vec3,
  point: Vec3,
  limit: number,
  eps: number,
  lowWins: boolean,
): [Corner[], Corner[]] {
  const distance = (v: Corner) => dot(sub(v.p, point), axis) - limit;
  let above = false,
    below = false;
  for (const v of poly) {
    const d = distance(v);
    above ||= d > eps;
    below ||= d < -eps;
  }
  if (!above && (below || lowWins)) return [poly, []];
  if (!below) return [[], poly];
  const lo: Corner[] = [],
    hi: Corner[] = [];
  let a = at(poly, poly.length - 1),
    da = distance(a);
  for (const b of poly) {
    const db = distance(b);
    if ((da > eps && db < -eps) || (da < -eps && db > eps)) {
      const t = da / (da - db);
      const q = {
        p: offset(a.p, sub(b.p, a.p), t),
        weights: offset(a.weights, sub(b.weights, a.weights), t),
      };
      lo.push(q);
      hi.push(q);
    }
    if (db <= eps) lo.push(b);
    if (db >= -eps) hi.push(b);
    a = b;
    da = db;
  }
  return [lo, hi];
}

/** @param face - Portion inside the footprint. @param axes - Profile facets.
 * @param point - Contact centre. @param radius - Uniform scale.
 * @param out - Exterior pieces, extended by the entire interior.
 * @returns Nothing. Only add divisions at a change in profile slope or
 * dominant facet. A fine triangle inside one affine region keeps topology. */
function sectors(face: Corner[], axes: Vec3[], point: Vec3, radius: number, out: Corner[][]) {
  // Clip in double precision; a float-sized tolerance at a shared axis
  // would leave a tiny pinhole where angled sectors meet.
  const eps = radius * 1e-12;
  // Start with the dominant facet at a vertex: if it owns every corner,
  // convexity proves it owns the whole face, skipping all other sectors.
  const p = sub(at(face, 0).p, point);
  let first = 0;
  for (let i = 1; i < axes.length; i++)
    if (dot(p, at(axes, i)) > dot(p, at(axes, first))) first = i;
  for (let k = 0; k < axes.length; k++) {
    const i = (first + k) % axes.length,
      axis = at(axes, i);
    let current = face;
    for (let j = 0; j < axes.length && current.length >= 3; j++)
      if (i !== j) {
        const difference = sub(at(axes, j), axis);
        current = bisect(current, difference, point, 0, eps, i < j)[0];
      }
    if (current.length < 3) continue;
    const full = current === face;
    for (const b of bands) {
      const [inner, outer] = bisect(current, axis, point, b * radius, eps, true);
      if (inner.length >= 3) out.push(inner);
      current = outer;
      if (current.length < 3) break;
    }
    if (current.length >= 3) out.push(current);
    if (full) return;
  }
}

/** @param m - Subdivided or original draw. @param axes - Unit contact facets.
 * @param hit - Shared contact frame. @param radius - Model length.
 * @param depth - Maximum inward offset.
 * @returns New streams only where displaced. The inverse-transpose of
 * p' = p + n h(p) transports authored hard or smooth shading. A tiny
 * average at ridges avoids a seam depending on arbitrary sector ordering. */
function displace(
  m: GalleryMesh,
  axes: Vec3[],
  hit: FractureHit,
  radius: number,
  depth: number,
): GalleryMesh {
  const positions = m.positions.slice(),
    normals = m.normals?.slice();
  let changed = false;
  for (let i = 0; i < positions.length; i += 3) {
    const p: Vec3 = [at(positions, i), at(positions, i + 1), at(positions, i + 2)],
      delta = sub(p, hit.point);
    if (dot(delta, delta) > 2.5 * radius * radius) continue;
    let t = 0;
    for (const axis of axes) t = Math.max(t, dot(delta, axis) / radius);
    if (t >= 1) continue;
    positions.set(offset(p, hit.normal, -depth * profile(t)), i);
    changed = true;
    if (!normals) continue;
    let tangent = zero,
      total = 0;
    for (const axis of axes) {
      const w = Math.max(0, 1 - (t - dot(delta, axis) / radius) / 0.085);
      tangent = offset(tangent, axis, w);
      total += w;
    }
    const slope = (profile(t - 0.06) - profile(t + 0.06)) / 0.12;
    const gradient = offset(zero, tangent, (depth * slope) / (total * radius));
    const src: Vec3 = [at(normals, i), at(normals, i + 1), at(normals, i + 2)];
    const corrected = offset(
      offset(src, src, dot(hit.normal, gradient)),
      gradient,
      -dot(src, hit.normal),
    );
    if (dot(corrected, corrected) > 1e-20) normals.set(unit(corrected), i);
  }
  if (!changed) return m;
  return { ...m, positions, ...(normals ? { normals } : {}) };
}

/** @param meshes - Latest live stock, including previous lining.
 * @param pages - Current bounded pages. @param hit - Current contact.
 * @param radius - Nominal display radius.
 * @param permitted - Whether a triangle owner may move. Refuse the entire
 * press on real overlap with protected stock: moving just one side of
 * a welded vertex could tear open a sealed wall or fixed support.
 * @returns A rest-pose projection. Surfaces and UVs follow each new
 * barycentric vertex. No subtraction, support release or filling across gaps. */
export function prepareBend(
  meshes: readonly GalleryMesh[],
  pages: readonly Page[][],
  hit: FractureHit,
  radius: number,
  permitted: (part: string) => boolean,
) {
  const axes = axesFor(hit);
  const volume = {
    point: hit.point,
    radius,
    planes: axes.map((axis) => ({ axis, limit: radius })),
  };
  const prepared = [...meshes],
    touched: number[] = [];
  let faces = 0,
    corners = 0;
  for (const [index, list] of pages.entries()) {
    const mesh = at(meshes, index),
      edits = new Map<number, { retained: Corner[][] }>();
    let active = false;
    for (const page of list) {
      if (!overlaps(page, hit.point, 1.6 * radius)) continue;
      for (let i = page.first; i < page.end; i += 3) {
        const cut = partition(mesh, i, volume);
        if (!cut) continue;
        if (!permitted(page.range.part)) return;
        active = true;
        if (++faces > 100000) throw new RangeError("Deformation face budget exceeded");
        sectors(cut.inside, axes, hit.point, radius, cut.retained);
        if (cut.retained.length <= 1) continue;
        for (const polygon of cut.retained) corners += polygon.length;
        if (corners > 450000) throw new RangeError("Deformation split budget exceeded");
        edits.set(i, cut);
      }
    }
    if (!active) continue;
    if (edits.size) prepared[index] = project(mesh, list, edits, new Set<string>());
    touched.push(index);
  }
  // Keep only this chart and touched draw IDs. Re-pressing the same site
  // evaluates greater depth on the same chart, not a new triangle overlay.
  return (depth: number) => {
    const next = [...prepared];
    for (const index of touched)
      next[index] = displace(at(prepared, index), axes, hit, radius, depth);
    return next;
  };
}
