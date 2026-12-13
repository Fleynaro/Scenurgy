import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";

/** @param a - Validated buffer. @param i - Required index.
 * @returns Checked element; never substitute zero for absent geometry. */
export function at<T>(a: ArrayLike<T>, i: number): T {
  const n = a[i];
  if (n === undefined) throw new RangeError("Missing fracture coordinate");
  return n;
}
/** @param m - Local draw. @param i - Index-stream position. @returns Model-space vertex. */
export function vertex(m: GalleryMesh, i: number): Vec3 {
  const p = m.positions,
    k = at(m.indices, i) * 3;
  return [at(p, k), at(p, k + 1), at(p, k + 2)];
}
/** @param a - First vector. @param b - Second vector. @returns Scalar projection product. */
export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** @param p - Point. @param q - Origin. @returns Displacement from q. */
export const sub = (p: Vec3, q: Vec3): Vec3 => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
/** @param p - Point. @param v - Vector. @param k - Multiplier. @returns Translated point. */
export const offset = (p: Vec3, v: Vec3, k: number): Vec3 => [
  p[0] + k * v[0],
  p[1] + k * v[1],
  p[2] + k * v[2],
];
/** @param a - First edge. @param b - Second. @returns Oriented area vector. */
export const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
/** @param v - Finite local direction. @returns Unit axis. A zero vector is not an axis. */
export function unit(v: Vec3): Vec3 {
  const n = Math.hypot(...v);
  if (!Number.isFinite(n) || n === 0) throw new RangeError("Invalid damage direction");
  return [v[0] / n, v[1] / n, v[2] / n];
}
/** @param seed - Local presentation serial. @returns Independent deterministic jitter source. */
export function jitter(seed: number) {
  let x = seed | 0;
  return () => {
    x = (Math.imul(1664525, x) + 1013904223) | 0;
    return (x >>> 0) / 4294967296;
  };
}
/** @param values - Tuple crossing the worker boundary. @returns True if its
 * runtime coordinates, not just static declaration, form a finite triple. */
export function finiteTriple(values: readonly number[]) {
  return values.length === 3 && values.every(Number.isFinite);
}
