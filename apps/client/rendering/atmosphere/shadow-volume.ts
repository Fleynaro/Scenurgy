import type { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import type { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
import type { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Vec3 } from "@scenurgy/contracts";

/** Mutable framing shared with the solar projection, never a World extent. */
export interface Aperture {
  readonly center: Vector3;
  span: number;
}

/** @param sun - Native sun. @param shadows - Its existing cached map.
 * @param volume - Render-local bounds consumed by the daylight lease.
 * @param size - X/Y/Z metres of the complete displayed field.
 * Keep the original survey's depth settings in both frames. The box diagonal
 * fits any sun angle, with a 13% pad to soften the filter at the outer edge. */
export function sizeShadows(
  sun: DirectionalLight,
  shadows: ShadowGenerator,
  volume: Aperture,
  size: Vec3,
): void {
  const span = Math.max(...size);
  volume.span = span;
  sun.shadowMinZ = span * 0.4;
  sun.shadowMaxZ = span * 3.6;
  sun.shadowFrustumSize = Math.hypot(...size) * 1.13;
  // Compensate the larger depth footprint of a wide aperture in metres,
  // without changing the native map precision, resolution or PCF profile.
  shadows.normalBias = Math.max(0.002, span * 0.00024);
}
