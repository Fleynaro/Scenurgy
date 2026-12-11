import { validateAssetBounds } from "@scenurgy/asset-sdk";
import type { AssetBounds } from "@scenurgy/asset-sdk";
import { ContractFault } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import type { SolidRay, SolidRayDomain, SolidRayResult } from "./physical-ray";

/** @returns Whether the whole coordinate lies inside the host's closed certified box. */
function contains(box: AssetBounds, value: Vec3, half: Vec3): boolean {
  return ([0, 1, 2] as const).every(
    (i) => value[i] - half[i] >= box.min[i] && value[i] + half[i] <= box.max[i],
  );
}

/** @returns Euclidean distance in metres, using explicit axes (no allocations on the read path). */
function separation(a: Vec3, b: Vec3): number {
  return Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
}

/** @param point - Requested metre coordinates. @returns Finite endpoints at backend precision. */
function native(point: readonly number[]): Vec3 {
  const [x, y, z] = point;
  if (
    point.length !== 3 ||
    x === undefined ||
    y === undefined ||
    z === undefined ||
    ![x, y, z].every((value) => Number.isFinite(value) && Number.isFinite(Math.fround(value)))
  )
    throw new ContractFault(
      "InvalidRequirement",
      "/physics/segment",
      "Invalid finite segment endpoint",
    );
  return [Math.fround(x), Math.fround(y), Math.fround(z)];
}

/**
 * Validate one frozen-frame CPU query before calling Havok. Taking a Minkowski
 * margin means the complete swept volume, including its endcaps, must be covered;
 * checking only the centre line would certify motion through unresident geometry.
 * @param query - Segment endpoints and the caller's expected stamp.
 * @param current - Current authoritative local simulation slice.
 * @param maxDistance - Trusted travel quota, metres.
 * @param endpointError - Maximum error when endpoints are narrowed to Float32.
 * @param half - Conservative, fixed axis-aligned half extents of the (possibly point) probe.
 */
export function prepareSolidSegment(
  query: SolidRay,
  current: () => SolidRayDomain,
  maxDistance: number,
  endpointError: number,
  half: Vec3,
):
  | { readonly kind: "Ready"; readonly a: Vec3; readonly b: Vec3; readonly state: SolidRayDomain }
  | Extract<SolidRayResult, { kind: "Incomplete" }> {
  const a = native(query.from),
    b = native(query.to);
  const distance = separation(query.from, query.to);
  if (distance === 0)
    throw new ContractFault("InvalidRequirement", "/physics/segment", "Empty segment");
  if (distance > maxDistance)
    throw new ContractFault(
      "BudgetExceeded",
      "/physics/segment",
      "Segment exceeds the profile limit",
    );
  const state = current();
  if (
    !Number.isSafeInteger(state.epoch) ||
    state.epoch < 0 ||
    !Number.isSafeInteger(state.tick) ||
    state.tick < 0
  )
    throw new RangeError("Invalid host observation stamp");
  if (query.frame !== state.frame || query.epoch !== state.epoch || query.tick !== state.tick)
    return { kind: "Incomplete", reason: "stale" };
  if (!state.covered) return { kind: "Incomplete", reason: "coverage" };
  validateAssetBounds(state.covered, "/physics/coverage");
  if (
    !contains(state.covered, query.from, half) ||
    !contains(state.covered, query.to, half) ||
    !contains(state.covered, a, half) ||
    !contains(state.covered, b, half)
  )
    return { kind: "Incomplete", reason: "coverage" };
  const nativeDistance = separation(a, b);
  if (
    nativeDistance === 0 ||
    nativeDistance > maxDistance ||
    separation(a, query.from) > endpointError ||
    separation(b, query.to) > endpointError
  )
    return { kind: "Incomplete", reason: "precision" };
  return { kind: "Ready", a, b, state };
}
