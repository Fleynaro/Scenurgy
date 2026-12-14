import type { Vec3 } from "@scenurgy/contracts";

/** The hub sits aft of the overall midpoint. Local drawing coordinates use a
 * thousand units from the aft lip to the tips, and positive Z points ahead. */
export const centre = -114,
  rim = 371,
  hub = 90;
/** @param r - Horizontal radius about the hub. @returns Positive height of the conical primary skin. */
export function deck(r: number): number {
  return 20 + ((rim - r) * 49) / (rim - hub);
}
/** @param x - Lateral position. @param z - Station. @returns Height of the top plate. */
export function surface(x: number, z: number): number {
  return deck(Math.hypot(x, z - centre));
}
/** @param angle - Radians from +Z toward +X. @param r - Distance to the hub.
 * @param y - Signed elevation. @returns A point on a circular course.
 */
export const polar = (angle: number, r: number, y: number): Vec3 => [
  Math.sin(angle) * r,
  y,
  centre + Math.cos(angle) * r,
];

/** @param side - Upper or lower crown. @param half - Left or right strip.
 * @returns Same two corners for the mesh writer and the optional light
 * survey. Older combined saucer batches have no individual strip IDs. */
export function crownStrip(side: number, half: number): readonly [Vec3, Vec3] {
  const x = half * 4;
  return [
    [x - 1.55, Math.min(side * 94, side * 97), centre + 12],
    [x + 1.55, Math.max(side * 94, side * 97), centre + 88],
  ];
}
