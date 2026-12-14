import type { Vec3 } from "@scenurgy/contracts";

/**
 * Fit a centered right-handed Babylon orbit camera to all corners of a box.
 * @param size - Positive X/Y/Z extents in parent-frame metres.
 * @param alpha - ArcRotate azimuth in radians from +X towards +Z.
 * @param beta - Polar angle in radians from +Y.
 * @param verticalFov - Full vertical field of view in radians.
 * @param aspect - Active render buffer width divided by height.
 * @returns Distance in metres leaving 6% on each side of the viewport.
 */
export function framingRadius(
  size: Vec3,
  alpha: number,
  beta: number,
  verticalFov: number,
  aspect: number,
): number {
  const [width, height, depth] = size;
  const alongX = Math.cos(alpha),
    alongZ = Math.sin(alpha);
  const horizontal = Math.sin(beta),
    vertical = Math.cos(beta);
  const slope = 0.88 * Math.tan(verticalFov / 2);
  let radius = 0;
  // Project the box relative to the target. In perspective each corner has
  // a different depth. A diagonal alone can crop the feet closest to us.
  // All frustum inequalities are linear, so checking the vertices suffices.
  for (const x of [-width / 2, width / 2])
    for (const y of [-height / 2, height / 2])
      for (const z of [-depth / 2, depth / 2]) {
        const radial = x * alongX + z * alongZ;
        const towardEye = radial * horizontal + y * vertical;
        const up = y * horizontal - radial * vertical;
        const side = x * alongZ - z * alongX;
        radius = Math.max(
          radius,
          towardEye + Math.max(Math.abs(side) / aspect, Math.abs(up)) / slope,
        );
      }
  return radius;
}
