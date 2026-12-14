import { freezeData } from "@scenurgy/contracts";
import type { DurableId, PlanarBounds, RequestShape, Vec3 } from "@scenurgy/contracts";

/** Exact bounded rectangle established by the physical specialist, in canonical frame metres. */
export interface FramedPlanarEvidence extends PlanarBounds {
  /** Frame of the actual geometry readback, not an arbitrary label supplied by the director. */
  readonly frame: DurableId;
}

/** Authorized context of an admitted shape/property read. */
export interface FramedEvidenceScope {
  readonly frame: DurableId;
  readonly min: Vec3;
  readonly max: Vec3;
}

/**
 * Project a measured rectangle into the existing semantic geometry domain. This is not a
 * physical verifier: the caller supplies a proved rectangular pad, not the broad-phase AABB
 * of an arbitrary shape. Fields inherit this scope's frame, so foreign coordinates must
 * never become evidence even if the two local locations happen to have the same numbers.
 * @param scope - Exact admitted frame and spatial bounds.
 * @param measured - Closed XZ rectangle independently measured by the current attempt.
 * @returns Immutable geometry in the same frame, or undefined if no such read is authorized.
 */
export function projectFramedPlanarEvidence(
  scope: FramedEvidenceScope,
  measured: FramedPlanarEvidence,
): Extract<RequestShape, { vertices: unknown }> | undefined {
  if (scope.frame !== measured.frame) return undefined;
  const [x0, z0] = measured.min,
    [x1, z1] = measured.max;
  if (
    ![x0, z0, x1, z1, ...scope.min, ...scope.max].every(Number.isFinite) ||
    !(scope.min[0] <= x0 && x0 < x1 && x1 <= scope.max[0]) ||
    !(scope.min[2] <= z0 && z0 < z1 && z1 <= scope.max[2]) ||
    scope.min[1] >= scope.max[1]
  )
    return undefined;
  // Canonical counter-clockwise boundary, without sample-dependent epsilon or a forced lattice.
  // Every point of this rectangular region is in the actual measured pad, not just its centre.
  return freezeData({
    kind: "region",
    vertices: [
      [x0, z0],
      [x1, z0],
      [x1, z1],
      [x0, z1],
    ],
  } as const);
}
