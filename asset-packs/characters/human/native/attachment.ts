import { Face } from "../head/frame";
import type { V, Skin } from "../mesh";
import { atlas, read, type Binding, type Triangle } from "./atlas";
import type { Sculpt } from "./sculpt";

/** A rest-space registration, not a per-frame ray cast. Preserve the
 * triangle's source IDs and barycentric coordinates through every blend. */
interface Anchor {
  /** IDs on the paired Studio base, shared by male and female. */
  readonly corners: Triangle["corners"];
  /** Positive simplex weights, in the same winding as corners. */
  readonly weights: V;
}

/** @param a - Left vector. @param b - Right vector.
 * @returns Difference in the common chart units. */
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
/** @param a - First vector. @param b - Second vector.
 * @returns Oriented area vector in the right-handed bind frame. */
const cross = (a: V, b: V): V => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
/** @param a - First vector. @param b - Second vector.
 * @returns Signed projection for unit b, otherwise scalar product. */
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// All probes here have a finite, authored set of directions and stations,
// independent of an instance's dimensions, so the worker cache is bounded.
const anchors = new Map<string, Anchor>();
// Front cloth panels often require hundreds of rays, yet each can
// only intersect the triangles crossing its horizontal strip. Index
// bands lazily once; preserve triangle order at coplanar ties.
let strips: Map<number, Triangle[]> | undefined;
/** @param y - Canonical height (mm). @returns Conservative candidate list. */
function band(y: number) {
  const cell = (h: number) => Math.floor(h / 24);
  if (!strips) {
    strips = new Map();
    const { bindings, faces } = atlas();
    for (const face of faces(0)) {
      const yy = face.corners.map((index) => read(bindings, index).male[1]);
      const end = cell(Math.max(...yy));
      for (let k = cell(Math.min(...yy)); k <= end; k++) {
        const list = strips.get(k) ?? [];
        list.push(face);
        strips.set(k, list);
      }
    }
  }
  return strips.get(cell(y)) ?? [];
}
/** @param origin - Inside the canonical neutral surface in millimetres.
 * @param axis - Fixed outward ray. @param region - Optional part filter.
 * @returns Outermost intersected triangle with durable coordinates. */
function register(origin: V, axis: V, region?: string): Anchor {
  const key = [region, ...origin, ...axis].join("/");
  const cached = anchors.get(key);
  if (cached) return cached;
  const { faces, bindings } = atlas();
  const at = (id: number) => read(bindings, id).male;
  let best = 0,
    hit: Anchor | undefined;
  for (const { corners, region: part } of axis[1] ? faces(0) : band(origin[1])) {
    if (region && part !== region) continue;
    const a = at(corners[0]),
      b = at(corners[1]),
      c = at(corners[2]);
    // Skip distant bands before doing the ray/triangle determinant.
    if (
      !axis[1] &&
      (origin[1] < Math.min(a[1], b[1], c[1]) || origin[1] > Math.max(a[1], b[1], c[1]))
    )
      continue;
    const ab = sub(b, a),
      ac = sub(c, a),
      p = cross(axis, ac),
      det = dot(ab, p);
    if (Math.abs(det) < 1e-10) continue;
    const ao = sub(origin, a),
      u = dot(ao, p) / det;
    if (u < -1e-8 || u > 1 + 1e-8) continue;
    const q = cross(ao, ab),
      v = dot(axis, q) / det;
    if (v < -1e-8 || u + v > 1 + 1e-8) continue;
    const distance = dot(ac, q) / det;
    if (distance > best) {
      best = distance;
      hit = { corners, weights: [1 - u - v, u, v] };
    }
  }
  if (!hit) throw Error("Missed native attachment " + key);
  anchors.set(key, hit);
  return hit;
}

/** @param fit - Current posed-shape mapping, before animation.
 * @param origin - Canonical fixed anchor origin in mm. @param axis - Ray.
 * @param region - Restrict to one anatomical owner if neighboring parts overlap.
 * @param finish - Optional drape over the same source vertices.
 * @returns A point on the deformed cage in metres, not on a proxy head. */
export function anchored(
  fit: Sculpt,
  origin: V,
  axis: V,
  region?: string,
  finish?: (f: Sculpt, v: Binding) => V,
): V {
  const { corners, weights } = register(origin, axis, region);
  const point = (i: number) => {
    const v = read(atlas().bindings, i);
    return finish ? finish(fit, v) : fit.position(v);
  };
  const a = point(corners[0]),
    b = point(corners[1]),
    c = point(corners[2]);
  const k = (i: 0 | 1 | 2) => a[i] * weights[0] + b[i] * weights[1] + c[i] * weights[2];
  return [k(0), k(1), k(2)];
}

/** Adapt the existing crown sweeps without reusing the old analytical
 * skin. Root stations are barycentric on the Studio head. Relative travel
 * remains linear in local skull units so thin spikes cannot acquire the
 * vault deformation twice or come loose when a parent weight changes. */
export class Scalp extends Face {
  private readonly pole: V;
  /** @param fit - Deformed Studio cage. Keep native head scale. */
  constructor(readonly fit: Sculpt) {
    super(fit.p);
    this.pole = fit.head([0, 1760, 43]);
  }
  override shell(angle: number, y: number): V {
    const p = anchored(
      this.fit,
      [0, 1760 + (y - 230) * 1.05, 43],
      [Math.sin(angle), 0, Math.cos(angle)],
    );
    return this.local(p);
  }
  /** @param p - Joint-space attachment position.
   * @returns Inverse of pos() in the shared crown coordinate system. */
  local(p: V): V {
    return [
      (p[0] - this.pole[0]) / this.k,
      230 + (p[1] - this.pole[1]) / this.k,
      -6 + (p[2] - this.pole[2]) / (this.k * this.depth),
    ];
  }
  override pos([x, y, z]: V): V {
    return [
      this.pole[0] + x * this.k,
      this.pole[1] + (y - 230) * this.k,
      this.pole[2] + (z + 6) * this.depth * this.k,
    ];
  }
}

/** @param weights - Resolved influences of each original source vertex.
 * @param origin - Canonical station. @param axis - Outward sampling ray.
 * @param region - Optional limb owner, avoiding accidental body hits.
 * @returns Interpolated joint influences at an appendage, compressed to the
 * same four-influence budget as the body. The chart is shared with anchored(). */
export function anchorSkin(weights: readonly Skin[], origin: V, axis: V, region?: string): Skin {
  const hit = register(origin, axis, region);
  const influence = new Map<string, number>();
  for (const [i, id] of hit.corners.entries()) {
    const input = read(weights, id);
    const joints = typeof input === "string" ? [[input, 1] as const] : input;
    for (const [name, fraction] of joints)
      influence.set(name, (influence.get(name) ?? 0) + fraction * read(hit.weights, i));
  }
  const best = [...influence]
    .filter(([, w]) => w > 1e-7)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4);
  const sum = best.reduce((s, [, w]) => s + w, 0);
  if (!sum) throw Error("Unbound native attachment");
  return best.map(([name, w]) => [name, w / sum] as const);
}
