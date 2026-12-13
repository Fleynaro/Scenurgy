import type { Vec3 } from "@scenurgy/contracts";
import { mapProfile, turned, type Profile, type Station } from "../shared/profiles";

/** Convert modelling degrees to radians exactly once per posed joint. */
export const rad = (degrees: number) => (degrees * Math.PI) / 180;
/** Rotate around a vertical pivot. +Z turns towards +X. A pose is baked
 * into the mesh, so the measured pickup and collision bounds move with it. */
export function swivel(profile: Profile, angle: number, pivotZ = 0) {
  const s = Math.sin(angle),
    c = Math.cos(angle);
  return mapProfile(profile, ([x, y, z]) => [
    x * c + (z - pivotZ) * s,
    y,
    pivotZ + (z - pivotZ) * c - x * s,
  ]);
}
/** Reference y, half X, half Z, optional offsets x and z. A bevel of .25
 * shaves the outer quarter off each half-edge. The eight corners line up
 * across all stations even when the two ends have different aspect ratios. */
export function armour(rows: readonly Station[], bevel = 0.26): Profile {
  return {
    rows: rows.map(([y, w, d, x = 0, z = 0]) => {
      const u = w * (1 - bevel),
        v = d * (1 - bevel);
      return [
        [x - u, y, z - d],
        [x + u, y, z - d],
        [x + w, y, z - v],
        [x + w, y, z + v],
        [x + u, y, z + d],
        [x - u, y, z + d],
        [x - w, y, z + v],
        [x - w, y, z - v],
      ];
    }),
  };
}
/** Cylinder through a left/right joint. The profile writer computes
 * winding after this permutation, including the two different end caps. */
export function axle([x, y, z]: Vec3, r: number, length: number, n = 16) {
  return mapProfile(
    turned(
      [
        [-length / 2, r, r],
        [length / 2, r, r],
      ],
      n,
    ),
    ([a, b, c]) => [x + b, y + a, z + c],
  );
}
/** A connecting rod with circular section normal to the true joint axis.
 * Pick the first perpendicular in the horizontal plane. A vertical segment
 * has no preferred horizontal normal, so +X is its deterministic fallback. */
export function rod(a: Vec3, b: Vec3, r: number, end = r, n = 16) {
  const x = b[0] - a[0],
    y = b[1] - a[1],
    z = b[2] - a[2],
    len = Math.hypot(x, y, z),
    h = Math.hypot(x, z);
  const u = h < 1e-8 ? 1 : z / h,
    v = h < 1e-8 ? 0 : -x / h;
  return mapProfile(
    turned(
      [
        [0, r, r],
        [1, end, end],
      ],
      n,
    ),
    ([s, t, q]) => [
      a[0] + x * t + u * s - (y * v * q) / len,
      a[1] + y * t + ((x * v - z * u) * q) / len,
      a[2] + z * t + v * s + (y * u * q) / len,
    ],
  );
}
