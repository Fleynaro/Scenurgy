import { parseLocalId } from "@scenurgy/contracts";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { CosmosVec3 } from "../geometry";

/** Editor angles are degrees; math functions take radians. */
export const DEG = Math.PI / 180;
/** One complete azimuth about the local north axis. */
export const TURN = 2 * Math.PI;
/** One pick range per physical feature, not per triangle or GPU draw. */
export type BoundSurfaces = NonNullable<GalleryMesh["surfaces"]>[number][];
/** @param part - Stable construction owner. @param firstIndex - Index offset, not bytes.
 * @param indexCount - Complete triangle indices. @param material - Shared optical slot.
 * @returns A validated SDK surface mapping for an emitted, nonempty feature. */
export function surface(part: string, firstIndex: number, indexCount: number, material: string) {
  return { part, firstIndex, indexCount, slot: parseLocalId(material, "/cosmos/starlight/slot") };
}

/**
 * @param kelvin - Positive surface colour temperature in K.
 * @returns Relative linear RGB. This is a three-sample Planck approximation, not
 * a CIE colour matching function. Sample red/green/blue at 620, 535 and 455 nm.
 * Dividing each radiance by that of a 6500 K reference cancels wavelength^-5
 * and the first radiation constant. c2 = hc/k = 1.438776877e7 nm K.
 * Peak normalisation preserves chromaticity while allowing separate exposure.
 */
export function stellarColour(kelvin: number): CosmosVec3 {
  const r = Math.expm1(1.438776877e7 / (620 * 6500)) / Math.expm1(1.438776877e7 / (620 * kelvin));
  const g = Math.expm1(1.438776877e7 / (535 * 6500)) / Math.expm1(1.438776877e7 / (535 * kelvin));
  const b = Math.expm1(1.438776877e7 / (455 * 6500)) / Math.expm1(1.438776877e7 / (455 * kelvin));
  const peak = Math.max(r, g, b);
  return [r / peak, g / peak, b / peak];
}

/** @param a - Unit azimuth from +X toward +Z (radians). @param y - Sine of latitude.
 * @returns [radial direction, increasing azimuth, increasing latitude].
 * The east cross north points inward, matching a spherical observer's point field.
 * The analytic basis stays orthonormal even at the poles (no fragile cross with +Y).
 */
export function frame(a: number, y: number): readonly [CosmosVec3, CosmosVec3, CosmosVec3] {
  const c = Math.cos(a),
    s = Math.sin(a),
    r = Math.sqrt(Math.max(0, 1 - y * y));
  return [
    [r * c, y, r * s],
    [-s, 0, c],
    [-y * c, r, -y * s],
  ];
}
/** @param p - A vector in the right-handed frame. @param axis - Unit rotation axis in the XZ equator
 * described by [cos(tilt),sin(tilt),cos(yaw),sin(yaw)]. @returns The vector tilted about +Z
 * then yawed about +Y. Both rotations preserve lengths, normals and winding. */
export function orient(
  [x, y, z]: CosmosVec3,
  [c, s, h, k]: readonly [number, number, number, number],
): CosmosVec3 {
  const u = x * c - y * s;
  return [u * h + z * k, x * s + y * c, z * h - u * k];
}
/** @param tilt - Degrees from +Y. @param yaw - Position angle in degrees.
 * @returns The shared trig factors for all points and normals of a build. */
export function rotation(tilt: number, yaw: number): readonly [number, number, number, number] {
  return [Math.cos(tilt * DEG), Math.sin(tilt * DEG), Math.cos(yaw * DEG), Math.sin(yaw * DEG)];
}
