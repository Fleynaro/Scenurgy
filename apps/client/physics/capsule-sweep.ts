import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Scene } from "@babylonjs/core/scene";
import { HavokPlugin } from "@babylonjs/core/Physics/v2/Plugins/havokPlugin";
import { PhysicsShapeCapsule } from "@babylonjs/core/Physics/v2/physicsShape";
import { ProximityCastResult } from "@babylonjs/core/Physics/proximityCastResult";
import { ShapeCastResult } from "@babylonjs/core/Physics/shapeCastResult";
import type { CastingResult } from "@babylonjs/core/Physics/castingResult";
import { ContractFault } from "@scenurgy/contracts";
import type { OperationObservation } from "@scenurgy/telemetry";
import type { DurableId, Vec3 } from "@scenurgy/contracts";
import type { PhysicalStamp, SolidRay, SolidRayDomain, SolidRayResult } from "./physical-ray";
import { staticChannel } from "./static-banks";
import { prepareSolidSegment } from "./physical-segment";

/** Host-chosen envelope in metres. Both endpoints are the capsule centre, not foot anchors. */
export interface CapsuleProfile {
  /** Requested cap radius; add actor clearance here if the route contract requires it. */ readonly radius: number;
  /** Tip-to-tip height, strictly greater than one diameter (spheres use a different shape). */ readonly height: number;
  /** Maximum centre travel per request, in metres. */ readonly maxDistance: number;
  /** Allowed metre error when positions are sent to the backend. */ readonly endpointError: number;
}

export type CapsuleSweepResult =
  | Extract<SolidRayResult, { kind: "Incomplete" }>
  | { readonly kind: "Clear"; readonly stamp: PhysicalStamp }
  | {
      readonly kind: "Blocked";
      readonly stamp: PhysicalStamp;
      readonly initial: boolean;
      readonly fraction: number;
      readonly owner: DurableId;
      readonly granularity: "body";
      readonly position: Vec3;
      readonly normal: Vec3;
    };

/** Round a positive extent upward so that Float32 cannot shrink the promised actor envelope. */
function ceilingF32(v: number): number {
  const buf = new ArrayBuffer(4),
    view = new DataView(buf);
  view.setFloat32(0, v, true);
  if (view.getFloat32(0, true) < v) view.setUint32(0, view.getUint32(0, true) + 1, true);
  const result = view.getFloat32(0, true);
  if (!Number.isFinite(result) || result <= 0)
    throw new RangeError("Capsule extent is not representable");
  return result;
}

/**
 * Allocate one reusable native *query shape*, not a simulated character. A clear
 * translation excludes solid obstruction in this covered frozen frame only, not
 * missing floor, forbidden slope, rotation, or future animated obstruction.
 * @param scene - Local right-handed scene initialized with the pinned Havok backend.
 * @param current - Captures a current coverage/ownership certificate at each read.
 * @param profile - Trusted world-space capsule and precision budget.
 * @returns Synchronous query service with explicit ownership of a single native shape.
 */
export function createUprightSweep(
  scene: Scene,
  current: () => SolidRayDomain,
  profile: CapsuleProfile,
): {
  check(q: SolidRay, observation?: Pick<OperationObservation, "finish">): CapsuleSweepResult;
  dispose(): void;
} {
  const { radius, height, endpointError, maxDistance } = profile;
  if (
    ![radius, height, endpointError, maxDistance].every(Number.isFinite) ||
    radius <= 0 ||
    height <= 2 * radius ||
    endpointError < 0 ||
    maxDistance <= 0
  )
    throw new RangeError("Invalid upright capsule profile");
  const backend = scene.getPhysicsEngine()?.getPhysicsPlugin();
  if (!scene.useRightHandedSystem || !(backend instanceof HavokPlugin))
    throw new ContractFault(
      "UnsupportedOperation",
      "/physics/sweep",
      "Right-handed Havok V2 required",
    );
  const havok: HavokPlugin = backend;
  const half = ceilingF32(height / 2 - radius),
    nativeRadius = ceilingF32(radius + endpointError);
  const extent: Vec3 = [nativeRadius, half + nativeRadius, nativeRadius];
  const capsule = new PhysicsShapeCapsule(
    new Vector3(0, -half, 0),
    new Vector3(0, half, 0),
    nativeRadius,
    scene,
  );
  const orientation = Quaternion.Identity(),
    start = new Vector3(),
    end = new Vector3();
  const nearInput = new ProximityCastResult(),
    nearTarget = new ProximityCastResult();
  const castInput = new ShapeCastResult(),
    castTarget = new ShapeCastResult();
  let released = false;
  let selection = -1;
  function sample(q: SolidRay): CapsuleSweepResult {
    if (released) throw new Error("Released capsule query");
    const seg = prepareSolidSegment(q, current, maxDistance, endpointError, extent);
    if (seg.kind !== "Ready") return seg;
    // A lease owns storage in exactly one backend. The world host must retire
    // it before rebuilding the scene; never read through a stale plugin instance.
    if (scene.getPhysicsEngine()?.getPhysicsPlugin() !== havok)
      return { kind: "Incomplete", reason: "stale" };
    const { a, b, state } = seg,
      stamp = { frame: state.frame, epoch: state.epoch, tick: state.tick };
    // Proximity and sweep share the same query shape. Filter BOTH phases,
    // even when a different bank overlaps the exact actor position.
    const channel = staticChannel(scene, state.owners);
    if (channel === 0) return { kind: "Incomplete", reason: "stale" };
    const desired = channel ?? -1;
    if (desired !== selection) {
      capsule.filterCollideMask = desired;
      if (capsule.filterCollideMask !== desired) return { kind: "Incomplete", reason: "stale" };
      selection = desired;
    }
    start.set(...a);
    end.set(...b);
    // Havok's sweep is not a reliable overlap test for an already intersecting
    // start. Explicitly resolve the occupied start before interpreting any miss.
    havok.shapeProximity(
      {
        shape: capsule,
        rotation: orientation,
        position: start,
        maxDistance: 0,
        shouldHitTriggers: false,
      },
      nearInput,
      nearTarget,
    );
    let result: CastingResult = nearTarget,
      fraction = 0,
      initial = true;
    if (!nearTarget.hasHit) {
      havok.shapeCast(
        {
          shape: capsule,
          rotation: orientation,
          startPosition: start,
          endPosition: end,
          shouldHitTriggers: false,
        },
        castInput,
        castTarget,
      );
      if (!castTarget.hasHit) return { kind: "Clear", stamp };
      result = castTarget;
      fraction = castTarget.hitFraction;
      initial = false;
    }
    const owner = result.body === undefined ? undefined : state.owners.get(result.body);
    if (owner === undefined) return { kind: "Incomplete", reason: "attribution" };
    const p = result.hitPoint,
      n = result.hitNormal;
    return {
      kind: "Blocked",
      stamp,
      initial,
      fraction,
      owner,
      granularity: "body",
      position: [p.x, p.y, p.z],
      normal: [n.x, n.y, n.z],
    };
  }
  return {
    check(q, observation) {
      let reason = "invalid";
      let outcome: "ok" | "error" = "error";
      try {
        const result = sample(q);
        reason = result.kind === "Incomplete" ? result.reason : result.kind;
        outcome = "ok";
        return result;
      } finally {
        // Explicit callers choose whether to sample; never create spans on the physics tick.
        // A failing diagnostic exporter must not change motion/clearance decisions.
        try {
          observation?.finish(outcome, reason);
        } catch {
          /* best-effort telemetry */
        }
      }
    },
    dispose() {
      if (!released) {
        released = true;
        capsule.dispose();
      }
    },
  };
}
