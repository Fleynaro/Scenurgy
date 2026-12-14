import type { Camera } from "@babylonjs/core/Cameras/camera";
import type { Tuple } from "@babylonjs/core/types";
import type { Vector3 } from "@babylonjs/core/Maths/math.vector";

/** @param elements - Immutable Babylon matrix storage.
 * @returns Whether all sixteen coefficients can be safely indexed under strict TypeScript. */
function finiteMatrix(elements: readonly number[]): elements is Tuple<number, 16> {
  return elements.length === 16 && elements.every(Number.isFinite);
}

/**
 * Bound the apparent size of a metre parallel to the image plane over a world-space box.
 * @param camera - Babylon camera supplying the current view, projection and drawing-buffer viewport.
 * @param bounds - Eight finite corners after applying the object's world transform, in metres.
 * @returns Pixels per metre at the nearest projected depth. A box behind the eye returns zero.
 * A box reaching the near plane from the front of the eye requests finest detail via Infinity.
 * @throws RangeError when the inputs cannot describe a finite view and positive pixel viewport.
 */
export function pixelsPerMetre(camera: Camera, bounds: readonly Vector3[]): number {
  if (bounds.length !== 8) throw new RangeError("Expected eight world-space corners");
  const engine = camera.getEngine();
  const width = camera.viewport.width * engine.getRenderWidth();
  const height = camera.viewport.height * engine.getRenderHeight();
  const near = camera.minZ;
  if (![width, height, near].every((n) => Number.isFinite(n) && n > 0))
    throw new RangeError("Invalid camera viewport or near plane");
  const view = camera.getViewMatrix().m;
  const p = camera.getProjectionMatrix().m;
  if (!finiteMatrix(view) || !finiteMatrix(p)) throw new RangeError("Non-finite camera matrix");

  const forward = camera.getScene().useRightHandedSystem ? -1 : 1;
  let nearest = Infinity,
    farthest = -Infinity,
    leastW = Infinity,
    maxNumerator = 0;
  for (let index = 0; index < bounds.length; index++) {
    const corner = bounds[index];
    if (!corner || ![corner.x, corner.y, corner.z].every(Number.isFinite))
      throw new RangeError("Non-finite world-space corner");
    const { x, y, z } = corner;
    const vx = x * view[0] + y * view[4] + z * view[8] + view[12];
    const vy = x * view[1] + y * view[5] + z * view[9] + view[13];
    const vz = x * view[2] + y * view[6] + z * view[10] + view[14];
    nearest = Math.min(nearest, forward * vz);
    farthest = Math.max(farthest, forward * vz);
    const w = vx * p[3] + vy * p[7] + vz * p[11] + p[15];
    leastW = Math.min(leastW, w);
    if (w <= 0) continue;
    const nx = (vx * p[0] + vy * p[4] + vz * p[8] + p[12]) / w;
    const ny = (vx * p[1] + vy * p[5] + vz * p[9] + p[13]) / w;
    // Differentiate clip.xy / clip.w in camera-right and camera-up directions.
    // An off-axis or tilted matrix can change w across the image. The largest
    // singular value of this 2x2 numerator bounds every transverse unit vector.
    const a = (width / 2) * (p[0] - nx * p[3]),
      b = (width / 2) * (p[4] - nx * p[7]);
    const c = (height / 2) * (p[1] - ny * p[3]),
      d = (height / 2) * (p[5] - ny * p[7]);
    const norm = (Math.hypot(a + d, c - b) + Math.hypot(a - d, c + b)) / 2;
    maxNumerator = Math.max(maxNumerator, norm);
  }
  if (farthest <= 0) return 0;
  if (nearest <= near || leastW <= 0) return Infinity;
  // With positive w, projected points are convex combinations of the projected
  // corners. The numerator norm is convex there; w is affine in view space.
  // Ordinary perspective has w = depth, while orthographic projection has w = 1.
  const density = maxNumerator / leastW;
  if (!Number.isFinite(density) || density <= 0) throw new RangeError("Invalid projected scale");
  return density;
}
