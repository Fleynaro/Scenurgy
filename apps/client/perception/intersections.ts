import type { AssetBounds } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { cross, dot, subtract } from "./geometry";
import type { OpticalTriangle } from "./geometry";

/** Distances are in right-handed metre coordinates, measured along a unit direction. */
export interface Segment {
  readonly origin: Vec3;
  readonly direction: Vec3;
  readonly length: number;
}
/** Coincident geometry from distinct interfaces cannot be ordered below this reference resolution. */
export const crossingTolerance = 1e-7;

/**
 * Intersect a closed segment with all three closed slabs. Parallel axes have
 * no lower/upper cut only when the ray lies in that slab. No inflated bounds
 * are used to infer coverage: two almost-adjacent cells can leave a real gap.
 * @param ray - Normalized ray and physical length.
 * @param bounds - One fully covered cell or one conservative triangle box.
 * @returns Entry and exit in metres, or no intersection.
 */
export function interval(ray: Segment, bounds: AssetBounds): readonly [number, number] | undefined {
  let entry = 0,
    exit = ray.length;
  for (const i of [0, 1, 2] as const) {
    const origin = ray.origin[i],
      d = ray.direction[i];
    if (d === 0) {
      if (origin < bounds.min[i] || origin > bounds.max[i]) return undefined;
      continue;
    }
    const t1 = (bounds.min[i] - origin) / d,
      t2 = (bounds.max[i] - origin) / d;
    entry = Math.max(entry, Math.min(t1, t2));
    exit = Math.min(exit, Math.max(t1, t2));
    if (entry > exit) return undefined;
  }
  return [entry, exit];
}

/** @param ray - Bounded segment. @param cells - Certified boxes in the sampled frame.
 * @returns Length of the continuously covered prefix; later isolated zones cannot bridge a cold gap. */
export function coveredPrefix(ray: Segment, cells: readonly AssetBounds[]): number {
  const spans = cells.flatMap((cell) => {
    const hit = interval(ray, cell);
    return hit === undefined ? [] : [hit];
  });
  spans.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
  let through = 0;
  for (const [start, end] of spans) {
    if (start > through) break;
    through = Math.max(through, end);
  }
  return through;
}

export interface Crossing {
  readonly distance: number;
  readonly triangle: OpticalTriangle;
  readonly uncertain: boolean;
}

/**
 * Two-sided Möller–Trumbore with inclusive triangle edges. A shared diagonal
 * may yield two hits; interface grouping, not triangle ordering, deduplicates it.
 * A nearly coplanar ray that intersects the box is conservatively uncertain.
 * @param ray - Segment in the triangle's frame.
 * @param tri - Measured indexed triangle.
 * @returns One prospective intersection or no overlap.
 */
export function intersect(ray: Segment, tri: OpticalTriangle): Crossing | undefined {
  const span = interval(ray, tri.bounds);
  if (span === undefined) return undefined;
  const delta = subtract(ray.origin, tri.a);
  if (Math.abs(dot(tri.normal, ray.direction)) < 1e-12) {
    if (Math.abs(dot(tri.normal, delta)) > crossingTolerance + ray.length * 1e-12) return undefined;
    return { distance: span[0], triangle: tri, uncertain: true };
  }
  const p = cross(ray.direction, tri.ac),
    det = dot(tri.ab, p);
  const q = cross(delta, tri.ab);
  const u = dot(delta, p) / det,
    v = dot(ray.direction, q) / det;
  const distance = dot(tri.ac, q) / det,
    margin = Math.min(u, v, 1 - u - v);
  if (!Number.isFinite(distance) || !Number.isFinite(margin))
    return { distance: span[0], triangle: tri, uncertain: true };
  if (margin < -1e-12 || distance < -crossingTolerance || distance > ray.length + crossingTolerance)
    return undefined;
  return {
    distance: Math.min(ray.length, Math.max(0, distance)),
    triangle: tri,
    uncertain: margin < 0 || distance <= crossingTolerance || distance > ray.length,
  };
}
