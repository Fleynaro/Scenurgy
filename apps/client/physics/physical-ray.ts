import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Scene } from "@babylonjs/core/scene";
import type { PhysicsBody } from "@babylonjs/core/Physics/v2/physicsBody";
import { staticChannel } from "./static-banks";
import { prepareSolidSegment } from "./physical-segment";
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
  /** Current instance attribution. The adapter must not guess a semantic part from a body-level hit. */ readonly owners: Pick<
    ReadonlyMap<PhysicsBody, DurableId>,
    "get"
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
    const segment = prepareSolidSegment(query, current, maxDistance, endpointError, [0, 0, 0]);
    if (segment.kind !== "Ready") return segment;
    const { a, b, state } = segment;
    const physics = scene.getPhysicsEngine();
    if (!scene.useRightHandedSystem || physics?.getPluginVersion() !== 2)
      throw new ContractFault(
        "UnsupportedOperation",
        "/physics/ray",
        "Right-handed Physics V2 required",
      );
    // No yield, provider callback, worker or World mutation between the fence
    // and the read. Havok's closest physical hit is not a renderer pick.
    const channel = staticChannel(scene, state.owners);
    if (channel === 0) return { kind: "Incomplete", reason: "stale" };
    const result = physics.raycast(new Vector3(...a), new Vector3(...b), {
      shouldHitTriggers: false,
      ...(channel && { collideWith: channel }),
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
