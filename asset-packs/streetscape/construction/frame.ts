import { type Vec3, parseLocalId, parseSymbol } from "@scenurgy/contracts";
import type { LocalPose } from "@scenurgy/asset-sdk";

/** Asset space, metres. Right-handed X,Y,Z; Y up, Z facing the viewer. */
export type V = Vec3;
/** Requested tessellation only; not an instruction to change poses or damage. */
export type Level = 0 | 1 | 2;
/** @param value - Local semantic address, never a transient triangle ordinal. */
export const local = (value: string) => parseLocalId(value, "/streetscape/part");
/** @param value - Registered vocabulary item, distinct from each occurrence. */
export const key = (value: string) => parseSymbol("streetscape:" + value, "/streetscape/symbol");
/** @param a - Origin. @param b - Vector, optionally scaled by @param k - factor. */
export const add = (a: V, b: V, k = 1): V => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
/** @param a - Direction. @param k - Scalar. @returns Product, not normalized. */
export const mul = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k];
/** @param a - First side. @param b - Second side. @returns Oriented area. */
export const cross = ([a, b, c]: V, [x, y, z]: V): V => [
  b * z - c * y,
  c * x - a * z,
  a * y - b * x,
];
/** @param a - Nonzero direction. @returns Normalized vector or a strict failure.
 * The tolerance protects against collapsed faces, not a geometric snap. */
export function unit(a: V): V {
  const length = Math.hypot(...a);
  if (!(length > 1e-12) || !Number.isFinite(length)) throw RangeError("Empty street axis");
  return mul(a, 1 / length);
}
/** @param p - Foot or member centre. @param angle - Radians from +X toward +Z;
 * the Y component is negative because our local drawing angle is clockwise
 * with respect to the SDK positive Y rotation. */
export const pose = (p: V, angle = 0): LocalPose => ({
  position: p,
  rotation: [0, -Math.sin(angle / 2), 0, Math.cos(angle / 2)],
});
/** @param seed - Recipe seed. @param address - Stable local purpose/occurrence.
 * FNV-1a with an integer avalanche avoids correlated adjacent plank lengths.
 * @returns A deterministic fraction in [0,1), unaffected by disabled siblings. */
export function sample(seed: number, address: string) {
  let h = 2166136261 ^ seed;
  for (let i = 0; i < address.length; i++) h = Math.imul(h ^ address.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Minimal structural port. An SDK host can pass a sampled road, rail or
 * footpath frame without importing that pack here. Axes are unit vectors. */
export interface StreetFrame {
  /** Surface in a shared local metre frame. */ readonly center: V;
  /** Positive cross-street direction (may be banked). */ readonly right: V;
  /** Up along the surface normal. */ readonly up: V;
  /** Increasing station tangent. */ readonly forward: V;
}
/** @param frame - Sampled location. @param lateral - Signed full-width offset
 * from centre in metres. @param lift - Local-normal offset to a mounting pad.
 * @returns A gravity-upright pose with local X along the horizontal tangent
 * and local +Z toward the left verge. Negative lateral positions can reverse
 * facing by setting @param flip - true. This does not reserve a footprint. */
export function curbMount(frame: StreetFrame, lateral: number, lift = 0, flip = false): LocalPose {
  const { center, right, up, forward } = frame;
  const axes = [right, up, forward];
  if (
    ![...center, ...axes.flat(), lateral, lift].every(Number.isFinite) ||
    axes.some((v) => Math.abs(Math.hypot(...v) - 1) > 1e-5) ||
    Math.hypot(...add(cross(right, up), forward, -1)) > 1e-5 ||
    Math.hypot(forward[0], forward[2]) < 1e-5
  )
    throw RangeError("Invalid mounting frame");
  return pose(
    add(add(center, right, lateral), up, lift),
    Math.atan2(forward[2], forward[0]) + (flip ? Math.PI : 0),
  );
}
