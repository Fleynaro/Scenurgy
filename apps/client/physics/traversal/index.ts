import type { Scene } from "@babylonjs/core/scene";
import { ContractFault } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import type { OperationObservation } from "@scenurgy/telemetry";
import { createUprightSweep } from "../capsule-sweep";
import { createSolidRayQuery } from "../physical-ray";
import type { PhysicalStamp, SolidRayDomain } from "../physical-ray";
import { measuredFlights, type StairFlight } from "./flights";
export type { StairFlight } from "./flights";
import { groundUnder, traversalLimit } from "./support";
import type { GroundPose, TraversalHold, TraversalProfile } from "./support";
export type { GroundPose, TraversalProfile, TraversalHold } from "./support";

/** Only Placed or Moved certify a new pose; Idle also covers a measured stride awaiting enough consecutive input. */
export type TraversalResult =
  | { readonly kind: "Placed" | "Moved" | "Idle"; readonly pose: GroundPose }
  | TraversalHold;

/** An explicit host-owned local lease, with no DOM listeners, simulation clock or World mutations. */
export interface GroundedTraversal {
  /** Place or restore an upright centre over nearby actual support. A rejected reset leaves the previous pose untouched. */
  reset(stamp: PhysicalStamp, proposedCentre: Vec3): TraversalResult;
  /** Rebind a prior pose only within its original frame; all support and clearance are checked again at the new stamp. */
  restore(stamp: PhysicalStamp, saved: Pick<GroundPose, "frame" | "centre">): TraversalResult;
  /** Re-measure an exact support after a host-approved frame change. Unlike
   * spawning, a lower storey or different floor owner is never accepted.
   * The host, not this controller, must authorize the coordinate transform. */
  adopt(stamp: PhysicalStamp, expected: Pick<GroundPose, "centre" | "support">): TraversalResult;
  /** Consume one bounded fixed input tick; diagonal input cannot increase speed. Refusals never partially move. */
  step(stamp: PhysicalStamp, axes: readonly [number, number]): TraversalResult;
  /** Last accepted pose. Not a claim that its frame is still resident or that the current tick is ready. */
  snapshot(): GroundPose | undefined;
  /** Release the native query capsule and finish one optional aggregate observation. Idempotent. */
  dispose(): void;
}

/** Check vector arity even when an untyped caller crosses the controller boundary. */
function sized(value: readonly number[], length: number): boolean {
  return value.length === length;
}

/** @returns Whether every component names the same local observation, not merely the same World. */
function sameStamp(a: PhysicalStamp, b: PhysicalStamp): boolean {
  return a.frame === b.frame && a.epoch === b.epoch && a.tick === b.tick;
}

/** @param scene - A right-handed, already active Havok V2 scene containing committed collision bodies.
 * @param current - Host-supplied epoch, tick, ownership and fully certified static solid coverage.
 * @param policy - Host metres, fixed stride, slope and precision budget, copied at lease creation.
 * @param observation - Optional lifetime OTel span. Per-tick outcomes are counted without producing per-tick spans.
 * @param stairs - Optional measured straight flights. All must pass native rehearsal before placement.
 * @returns Bounded, synchronous controller. It does not create a dynamic body, certify routes, or own the scene. */
export function createGroundedTraversal(
  scene: Scene,
  current: () => SolidRayDomain,
  policy: TraversalProfile,
  observation?: Pick<OperationObservation, "finish">,
  stairs: readonly StairFlight[] = [],
): GroundedTraversal {
  const p = Object.freeze({ ...policy });
  let queries: ReturnType<typeof createUprightSweep>;
  let ray: ReturnType<typeof createSolidRayQuery>;
  let flights: ReturnType<typeof measuredFlights> | undefined;
  let pose: GroundPose | undefined;
  // Only the *input* height is retained, never a native hit. XZ are exactly
  // those of the accepted pose. Capture a scalar, not a mutable caller vector.
  let supportProbeY = 0;
  let released = false,
    moves = 0,
    blocked = 0,
    incomplete = 0;
  function finish(outcome: "ok" | "error", reason: string): void {
    try {
      observation?.finish(outcome, reason, {
        "physics.traversal.moves": moves,
        "physics.traversal.blocked": blocked,
        "physics.traversal.incomplete": incomplete,
      });
    } catch {
      /* A failing exporter has no authority over a simulation or teardown. */
    }
  }
  try {
    const maxDistance = traversalLimit(p);
    ray = createSolidRayQuery(scene, current, maxDistance, p.endpointError);
    if (stairs.length) flights = measuredFlights(stairs, p, ray, obstruction);
    queries = createUprightSweep(scene, current, { ...p, maxDistance });
  } catch (error) {
    finish("error", "initialization");
    throw error;
  }
  function open(): void {
    if (released) throw new Error("Released grounded traversal");
  }
  function hold(result: TraversalHold): TraversalHold {
    if (result.kind === "Incomplete") incomplete++;
    else blocked++;
    return result;
  }
  /** Convert a native hit to a non-mutating motion decision. Direction/owner/coverage come
   * from the contact snapshot; the renderer, semantic graph and route sketch are not consulted. */
  function obstruction(stamp: PhysicalStamp, from: Vec3, to: Vec3): TraversalHold | undefined {
    const r = queries.check({ ...stamp, from, to });
    if (r.kind === "Incomplete") return r;
    return r.kind === "Blocked"
      ? { kind: "Blocked", reason: "obstacle", owner: r.owner }
      : undefined;
  }
  function place(
    stamp: PhysicalStamp,
    proposed: Vec3,
    carried?: Pick<GroundPose, "support">,
  ): TraversalResult {
    open();
    if (!sized(proposed, 3) || !proposed.every(Number.isFinite))
      throw new ContractFault(
        "InvalidRequirement",
        "/physics/traversal/reset",
        "Expected a finite capsule centre",
      );
    const unfit = flights?.check(stamp);
    if (unfit) return hold(unfit);
    const probeY = proposed[1];
    const standing = groundUnder(ray, stamp, proposed, p);
    if ("kind" in standing) return hold(standing);
    // Rebinding cannot borrow reset's gravity search to snap down onto
    // something else. Reject before replacing either the pose or its probe.
    if (
      carried &&
      (standing.support !== carried.support ||
        Math.abs(standing.centre[1] - proposed[1]) > p.endpointError)
    )
      return hold({ kind: "Blocked", reason: "transition", owner: standing.support });
    // This is a restore, NOT an upward depenetration/teleport through an obstacle. The real
    // capsule must traverse the full descent plus half of its stand-off. The last extra bit
    // also certifies non-overlap on exact-height restores without a fabricated zero-length ray.
    const below: Vec3 = [
      standing.centre[0],
      standing.centre[1] - p.skinMetres / 2,
      standing.centre[2],
    ];
    if (proposed[1] <= below[1] || proposed[1] + p.endpointError < standing.centre[1])
      return hold({ kind: "Blocked", reason: "transition" });
    const problem = obstruction(stamp, proposed, below);
    if (problem) return hold(problem);
    if (!sameStamp(stamp, current())) return hold({ kind: "Incomplete", reason: "stale" });
    pose = standing;
    supportProbeY = probeY;
    return { kind: "Placed", pose };
  }
  return {
    reset: (stamp, centre) => place(stamp, centre),
    adopt: (stamp, expected) => place(stamp, expected.centre, expected),
    restore(stamp, saved) {
      open();
      return saved.frame === stamp.frame
        ? place(stamp, saved.centre)
        : hold({ kind: "Incomplete", reason: "stale" });
    },
    step(stamp, axes) {
      open();
      if (!sized(axes, 2) || !axes.every((v) => Number.isFinite(v) && Math.abs(v) <= 1))
        throw new ContractFault(
          "InvalidRequirement",
          "/physics/traversal/input",
          "Expected two normalized axes",
        );
      if (!pose) return hold({ kind: "Incomplete", reason: "unplaced" });
      if (
        !sameStamp(stamp, current()) ||
        pose.frame !== stamp.frame ||
        pose.epoch !== stamp.epoch ||
        stamp.tick < pose.tick
      )
        return hold({ kind: "Incomplete", reason: "stale" });
      const [ix, iz] = axes,
        magnitude = Math.hypot(ix, iz);
      if (magnitude === 0) return { kind: "Idle", pose };
      const scale = p.stepMetres / Math.max(1, magnitude),
        dx = ix * scale,
        dz = iz * scale;
      // Remeasure the *same* vertical segment against the current snapshot.
      // On a welded edge a ray shifted to the solved centre Y can choose the
      // adjoining face. A different normal changes the spherical cap lift
      // despite exactly the same physical hit point. Do not relax tolerances
      // or cache the hit: a removed, moved or relabelled surface must still fail.
      let previous = groundUnder(ray, stamp, [pose.centre[0], supportProbeY, pose.centre[2]], p);
      if ("kind" in previous) return hold(previous);
      // Do not silently carry an old pose up/down when bodies change at the same World revision.
      // An explicitly revalidated reset is required after lost or displaced support.
      if (
        previous.support !== pose.support ||
        Math.abs(previous.centre[1] - pose.centre[1]) > p.endpointError * 2 + 1e-6
      )
        return hold({ kind: "Blocked", reason: "transition" });
      const stride = flights?.move(stamp, pose, dx, dz);
      if (stride && "kind" in stride) {
        if (stride.kind !== "Idle") return hold(stride);
        if (!sameStamp(stamp, current())) return hold({ kind: "Incomplete", reason: "stale" });
        return { kind: "Idle", pose };
      }
      previous = stride?.pose ?? pose;
      let probeY = stride?.probeY ?? pose.centre[1];
      if (!stride)
        for (const fraction of [0.5, 1]) {
          probeY = previous.centre[1];
          const next = groundUnder(
            ray,
            stamp,
            [pose.centre[0] + fraction * dx, probeY, pose.centre[2] + fraction * dz],
            p,
          );
          if ("kind" in next) return hold(next);
          // A suitable normal on a high ledge says nothing about the transition into it.
          // Accept only grade-bounded height changes; discontinuous stair/riser stepping is a separate capability.
          if (
            Math.abs(next.centre[1] - previous.centre[1]) >
            Math.hypot(dx, dz) * 0.5 * p.maxGrade + p.endpointError * 2 + 1e-6
          )
            return hold({ kind: "Blocked", reason: "transition", owner: next.support });
          // Subnormal stick input or a distant local origin may not represent any XZ movement.
          // Never disguise it as a move (or submit an empty segment to the native boundary).
          if (previous.centre[0] === next.centre[0] && previous.centre[2] === next.centre[2])
            return hold({ kind: "Incomplete", reason: "precision" });
          const problem = obstruction(stamp, previous.centre, next.centre);
          if (problem) return hold(problem);
          previous = next;
        }
      if (!sameStamp(stamp, current())) return hold({ kind: "Incomplete", reason: "stale" });
      // Commit the entire input step only after its last check. A failed second half cannot
      // expose a partial move to input handlers, save checkpoints, camera, or diagnostics.
      pose = previous;
      supportProbeY = probeY;
      moves++;
      return { kind: "Moved", pose };
    },
    snapshot() {
      return pose;
    },
    dispose() {
      if (released) return;
      released = true;
      pose = undefined;
      try {
        queries.dispose();
      } catch (error) {
        finish("error", "dispose");
        throw error;
      }
      finish("ok", "disposed");
    },
  };
}
