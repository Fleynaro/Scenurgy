import type { Vec3 } from "@scenurgy/contracts";
import type { DeathStarParameters } from "./parameters";

/** The drawing uses unit radius, metres enter only at the buffer and contact boundaries. */
export const turn = 2 * Math.PI;
const yaw = 0.405,
  pitch = 0.57;
const east: Vec3 = [Math.cos(yaw), 0, -Math.sin(yaw)];
const north: Vec3 = [
  -Math.sin(yaw) * Math.sin(pitch),
  Math.cos(pitch),
  -Math.cos(yaw) * Math.sin(pitch),
];
export const axis: Vec3 = [
  Math.sin(yaw) * Math.cos(pitch),
  Math.sin(pitch),
  Math.cos(yaw) * Math.cos(pitch),
];
export const dishRadius = 0.3,
  seat = Math.sqrt(1 - dishRadius * dishRadius);

/** @param p - Station controls. @returns Carriage displacement in station radii. */
export const lift = (p: DeathStarParameters) => (0.16 * p.dishHeight) / 100;

/** @param radius - Distance from the dish axis. @param angle - Radians from local east.
 * @param depth - Absolute axial coordinate from the station centre.
 * @returns A point on a circle parallel to the seat, in the station frame.
 */
export function dishPoint(radius: number, angle: number, depth: number): Vec3 {
  const u = radius * Math.cos(angle),
    v = radius * Math.sin(angle);
  const at = (i: 0 | 1 | 2) => axis[i] * depth + east[i] * u + north[i] * v;
  return [at(0), at(1), at(2)];
}

/** @param point - Station-local point. @returns Signed distance to the aperture plane. */
export const fromSeat = (point: Vec3) =>
  axis[0] * point[0] + axis[1] * point[1] + axis[2] * point[2] - seat;

/** @param a - Start of segment. @param b - End of segment. @param t - Interpolation fraction.
 * @returns A point on the mesh edge, including when a lamp is laid on a flat panel.
 */
export function mix(a: Vec3, b: Vec3, t: number): Vec3 {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
