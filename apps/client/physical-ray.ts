import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Scene } from "@babylonjs/core/scene";
import type { PhysicsBody } from "@babylonjs/core/Physics/v2/physicsBody";
import { validateAssetBounds } from "@scenurgy/asset-sdk";
import type { AssetBounds } from "@scenurgy/asset-sdk";
import { ContractFault } from "@scenurgy/contracts";
import type { DurableId, Vec3 } from "@scenurgy/contracts";

/** A stamp in one active local simulation frame; a World revision alone is insufficient. */
export interface PhysicalStamp {
  /** Stable coordinate frame for the input segment and returned metre coordinates. */ readonly frame: DurableId;
  /** Changes when coverage, ownership, writer or backend resources are replaced. */ readonly epoch: number;
  /** Physics observation tick; moving bodies can change it at the same World revision. */ readonly tick: number;
}

/** Trusted host snapshot, acquired at the actual query barrier, never supplied by a director. */
export interface SolidRayDomain extends PhysicalStamp {
  /** A single fully certified solid-coverage AABB. A dirty or absent region has no certificate. */ readonly covered:
    | AssetBounds
    | undefined;
  /** Current instance attribution. The adapter must not guess a semantic part from a body-level hit. */ readonly owners: ReadonlyMap<
    PhysicsBody,
    DurableId
  >;
}

/** Only explicit finite segments are accepted in this first service. */
export interface SolidRay extends PhysicalStamp {
  /** Origin in frame-local metres. */ readonly from: Vec3;
  /** Inclusive end in the same frame. */ readonly to: Vec3;
}

/** Results describe contact geometry, never optical visibility or an executable route. */
export type SolidRayResult =
  | {
      readonly kind: "Incomplete";
      readonly reason: "stale" | "coverage" | "attribution" | "precision";
    }
  | { readonly kind: "Miss"; readonly stamp: PhysicalStamp }
  | {
      readonly kind: "Hit";
      readonly stamp: PhysicalStamp;
      readonly owner: DurableId;
      readonly granularity: "body";
      readonly position: Vec3;
      readonly normal: Vec3;
      readonly distance: number;
    };

/** @returns Whether the whole coordinate lies inside the host's closed certified box. */
function contains(box: AssetBounds, value: Vec3): boolean {
  return ([0, 1, 2] as const).every((i) => value[i] >= box.min[i] && value[i] <= box.max[i]);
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
    throw new ContractFault("InvalidRequirement", "/physics/ray", "Invalid finite ray endpoint");
  return [Math.fround(x), Math.fround(y), Math.fround(z)];
}

/**
 * Build one synchronous read-only solid-query entry point for a local Havok scene.
 * The host describes a fully populated convex box or reports unknown. We therefore
 * can decide full segment coverage by checking both endpoints, without scanning cells.
 * A single AABB around several independently resident cells is NOT proof of coverage.
 * @param scene - Host-owned right-handed metre frame.
 * @param current - Reads the current coherent physical domain at query time.
 * @param maxDistance - Maximum allowed segment length, in metres, owned by the host.
 * @param endpointError - Maximum permitted endpoint rounding error, in metres.
 * @returns Bounded, solid-only physical ray service. No trigger, sweep or optical claims.
 */
export function createSolidRayQuery(
  scene: Scene,
  current: () => SolidRayDomain,
  maxDistance: number,
  endpointError: number,
): (query: SolidRay) => SolidRayResult {
  if (!Number.isFinite(maxDistance) || maxDistance <= 0)
    throw new RangeError("Ray profile requires a positive finite distance limit");
  if (!Number.isFinite(endpointError) || endpointError < 0)
    throw new RangeError("Invalid ray precision");
  return (query) => {
    const a = native(query.from),
      b = native(query.to);
    const distance = separation(query.from, query.to);
    if (distance === 0)
      throw new ContractFault("InvalidRequirement", "/physics/ray", "Empty ray segment");
    if (distance > maxDistance)
      throw new ContractFault(
        "BudgetExceeded",
        "/physics/ray",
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
      !contains(state.covered, query.from) ||
      !contains(state.covered, query.to) ||
      !contains(state.covered, a) ||
      !contains(state.covered, b)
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
    const physics = scene.getPhysicsEngine();
    if (!scene.useRightHandedSystem || physics?.getPluginVersion() !== 2)
      throw new ContractFault(
        "UnsupportedOperation",
        "/physics/ray",
        "Right-handed Physics V2 required",
      );
    // No yield, provider callback, worker or World mutation between the fence
    // and the read. Havok's closest physical hit is not a renderer pick.
    const result = physics.raycast(new Vector3(...a), new Vector3(...b), {
      shouldHitTriggers: false,
    });
    const stamp = { frame: state.frame, epoch: state.epoch, tick: state.tick };
    if (!result.hasHit) return { kind: "Miss", stamp };
    const owner = result.body === undefined ? undefined : state.owners.get(result.body);
    if (owner === undefined) return { kind: "Incomplete", reason: "attribution" };
    const p = result.hitPointWorld,
      n = result.hitNormalWorld;
    return {
      kind: "Hit",
      stamp,
      owner,
      granularity: "body",
      position: [p.x, p.y, p.z],
      normal: [n.x, n.y, n.z],
      distance: result.hitDistance,
    };
  };
}
