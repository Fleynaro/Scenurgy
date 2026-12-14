import type { DurableId, Vec3 } from "@scenurgy/contracts";
import type { PhysicalStamp, SolidRay, SolidRayResult } from "../physical-ray";

/** Actor and host policy in frame-local metres; none of these values come from render LOD. */
export interface TraversalProfile {
  /** Mechanical radius including horizontal clearance. */ readonly radius: number;
  /** Upright tip-to-tip capsule height, greater than two radii. */ readonly height: number;
  /** Maximum XZ advance on level ground; a discrete stair lift + swing requires enough consecutive ticks to cover its entire distance. */ readonly stepMetres: number;
  /** Maximum allowed rise/run of the supporting surface, not a slope angle. */ readonly maxGrade: number;
  /** Positive vertical air gap above measured support to separate touching from penetration. */ readonly skinMetres: number;
  /** Maximum up/down floor-search band around a proposed foot (no unbounded gravity ray). */ readonly groundSearchMetres: number;
  /** Tolerance for converting local query endpoints to native Float32. */ readonly endpointError: number;
}

/** No transport is possible without a classified, current observation. */
export type TraversalHold =
  | {
      readonly kind: "Blocked";
      readonly reason: "obstacle" | "unsupported" | "grade" | "transition";
      /** Only native hits have an owner; a missing floor has none. */ readonly owner?: DurableId;
    }
  | {
      readonly kind: "Incomplete";
      readonly reason: "coverage" | "stale" | "attribution" | "precision" | "unplaced";
    };

/** Local evidence only. Frozen so that a caller cannot mutate the next sweep's start or stamp. */
export interface GroundPose extends PhysicalStamp {
  /** Capsule centre, not camera eye or feet. */ readonly centre: Vec3;
  /** Body attribution for measured support (no invented face/semantic part identity). */ readonly support: DurableId;
}

type FloorRay = (query: SolidRay) => SolidRayResult;

/**
 * Refuse policies with insufficient native precision, impractical distances or blind strides.
 * A fixed step is subdivided at its midpoint, so successive support probes are at most r/4 apart.
 * This checks bounded local motion; it is not a proof that every possible route is supported.
 * @returns A native query quota large enough for support, spawn adjustment and diagonal sweeps.
 */
export function traversalLimit(p: TraversalProfile): number {
  const { radius, height, stepMetres, maxGrade, skinMetres, groundSearchMetres, endpointError } = p;
  if (
    ![radius, height, stepMetres, maxGrade, skinMetres, groundSearchMetres, endpointError].every(
      Number.isFinite,
    ) ||
    radius <= 0 ||
    height <= 2 * radius ||
    stepMetres <= 0 ||
    stepMetres > radius / 2 ||
    maxGrade < 0 ||
    maxGrade > 1 ||
    skinMetres <= 0 ||
    skinMetres >= radius / 2 ||
    endpointError < 0 ||
    skinMetres <= 8 * endpointError ||
    groundSearchMetres <
      stepMetres * maxGrade + skinMetres + radius * (Math.hypot(1, maxGrade) - 1) ||
    groundSearchMetres > height
  )
    throw new RangeError("Invalid grounded traversal profile");
  return Math.max(
    groundSearchMetres * 2 + skinMetres,
    Math.hypot(stepMetres, stepMetres * maxGrade) + skinMetres,
  );
}

/** @param ray - Native solid-only, ownership- and coverage-fenced ray.
 * @param stamp - The same frozen frame used for subsequent obstruction checks.
 * @param nominal - Starting height estimate in metres; only a bounded nearby floor may be used.
 * @param p - Host geometry, slope and numerical policy.
 * @returns Capsule centre over real upward-facing support, or a hold with no candidate state. */
export function groundUnder(
  ray: FloorRay,
  stamp: PhysicalStamp,
  nominal: Vec3,
  p: TraversalProfile,
): GroundPose | TraversalHold {
  const [x, y, z] = nominal;
  const foot = y - p.height / 2 - p.skinMetres;
  const hit = ray({
    ...stamp,
    from: [x, foot + p.groundSearchMetres, z],
    to: [x, foot - p.groundSearchMetres, z],
  });
  if (hit.kind === "Incomplete") return hit;
  if (hit.kind === "Miss") return { kind: "Blocked", reason: "unsupported" };
  const [nx, ny, nz] = hit.normal;
  const lateral = Math.hypot(nx, nz);
  // Compare tan(theta), not a texture or interpolated vertex normal. A vertical wall,
  // down-facing underside or badly conditioned native result never becomes a floor.
  if (!Number.isFinite(ny) || !Number.isFinite(lateral) || !Number.isFinite(hit.position[1]))
    return { kind: "Incomplete", reason: "precision" };
  if (!(ny > 0) || lateral > p.maxGrade * ny + 1e-6)
    return { kind: "Blocked", reason: "grade", owner: hit.owner };
  // On a ramp the spherical bottom cap meets the plane off the actor centreline.
  // Its centre must be r/cos(theta) above the plane, rather than r as on a level floor.
  const slopeLift = p.radius * (Math.hypot(lateral, ny) / ny - 1);
  const centre: Vec3 = Object.freeze([
    x,
    hit.position[1] + p.height / 2 + p.skinMetres + slopeLift,
    z,
  ]);
  return Object.freeze({
    frame: stamp.frame,
    epoch: stamp.epoch,
    tick: stamp.tick,
    centre,
    support: hit.owner,
  });
}
