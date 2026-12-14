import type { Vec3 } from "@scenurgy/contracts";
/** @param yaw - Positive angle turns +Z towards +X.
 * @param v - Local direction. @returns Rotated vector with no translation. */
export function rotate(yaw: number, [x, y, z]: Vec3): Vec3 {
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  return [x * c + z * s, y, z * c - x * s];
}
/** @param d - Unit whose front reference point defines translation.
 * @param point - Coordinates in the unit frame. @returns Unscaled assembly coordinates. */
export function place(d: { readonly yaw: number; readonly origin: Vec3 }, point: Vec3): Vec3 {
  const [x, y, z] = rotate(d.yaw, point);
  return [x + d.origin[0], y + d.origin[1], z + d.origin[2]];
}
