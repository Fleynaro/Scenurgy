import type { Vec3 } from "@scenurgy/contracts";
import type { Atmosphere } from "./parameters";

/** Full turns and degrees have distinct call sites; all trigonometry uses radians. */
export const turn = 2 * Math.PI;
export const degree = turn / 360;

/** Analytic observer-relative directions in right-handed, Y-up coordinates. */
export interface CelestialFrame {
  /** Solar time normalized to [0,24). */
  readonly hour: number;
  /** Local hour angle in radians, zero at upper culmination. */
  readonly angle: number;
  /** Unit vector from observer to sun, including below-horizon positions. */
  readonly sun: Vec3;
  /** Unit vector to the satellite; its offset also controls the visual terminator. */
  readonly moon: Vec3;
  /** Satellite orbital normal. A stable up-axis for a synchronous visible face. */
  readonly lunarPole: Vec3;
  /** Northern celestial pole for the stellar field, independent of hour. */
  readonly pole: Vec3;
  /** Projected illuminated lunar area, in [0,1]. */
  readonly illuminated: number;
}

/**
 * @param p - Admitted, immutable geographic and clock parameters.
 * @param seconds - Nonnegative elapsed time, in presentation seconds.
 * @returns Continuous, nonsingular solar, lunar and star-frame geometry.
 */
export function celestial(p: Atmosphere, seconds: number): CelestialFrame {
  if (!Number.isFinite(seconds) || seconds < 0) throw new RangeError("Invalid sky time");
  // Modulo before multiplication limits precision loss and overflow on long seeks.
  const cycle = p.daySeconds === 0 ? 0 : (seconds % p.daySeconds) / p.daySeconds;
  const hour = (p.hour + 24 * cycle) % 24;
  const angle = (hour / 24 - 0.5) * turn;
  const sinH = Math.sin(angle),
    cosH = Math.cos(angle);
  const sinLat = Math.sin(p.latitude * degree),
    cosLat = Math.cos(p.latitude * degree);
  const sinDec = Math.sin(p.declination * degree),
    cosDec = Math.cos(p.declination * degree);
  const sinN = Math.sin(p.north * degree),
    cosN = Math.cos(p.north * degree);
  /** @param x - East. @param y - Zenith. @param z - South.
   * @returns Bearing-adjusted world vector. Rotating all three directions
   * together preserves both phase and pole angle under a map rotation. */
  const rotate = (x: number, y: number, z: number): Vec3 => [
    cosN * x - sinN * z,
    y,
    sinN * x + cosN * z,
  ];
  // Project the rotating equatorial direction onto the observer's basis.
  // Avoid inverse tangent / azimuth even at a geographic pole or directly overhead.
  const sun = rotate(
    -sinH * cosDec,
    sinLat * sinDec + cosLat * cosDec * cosH,
    sinLat * cosDec * cosH - cosLat * sinDec,
  );
  // The tangent along decreasing hour angle is orthogonal to the sun for
  // every declination. Mixing this orthonormal pair by phase yields an exact
  // great-circle offset even when a cross product with 'up' would be zero.
  const tangent = rotate(cosH, cosLat * sinH, sinLat * sinH);
  // Cross the two *basis* vectors, not sun and moon. The latter pair
  // goes parallel at both full and new moon, precisely when even a tiny
  // phase edit would otherwise flip a surface texture by a half-turn.
  const lunarPole: Vec3 = [
    sun[1] * tangent[2] - sun[2] * tangent[1],
    sun[2] * tangent[0] - sun[0] * tangent[2],
    sun[0] * tangent[1] - sun[1] * tangent[0],
  ];
  const offset = p.phase * turn,
    along = Math.cos(offset),
    across = Math.sin(offset);
  const moon: Vec3 = [
    along * sun[0] + across * tangent[0],
    along * sun[1] + across * tangent[1],
    along * sun[2] + across * tangent[2],
  ];
  return {
    hour,
    angle,
    sun,
    moon,
    lunarPole,
    pole: rotate(0, sinLat, -cosLat),
    illuminated: (1 - along) / 2,
  };
}
