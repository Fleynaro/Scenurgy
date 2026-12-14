import type { Vec2 } from "@scenurgy/contracts";
import type { GroundPose, TraversalResult } from "../../physics/traversal";
import type { FlightRange } from "../flight";
import type { FrontierReady } from "./frontier-contact";
import type { SiteGround } from "./native-ground";

/**
 * A key press or an attempted sweep through a wall is not evidence of travel.
 * Measure net movement from a supported pose in a consistent direction. A
 * reversal starts over, and the host resets the baseline at every handoff.
 * @param width - Logical span of one streamed block, in metres.
 * @returns An optional lead point for private preparation only. The ordinary
 * demand and all collision queries continue using the actual supported pose.
 */
export function stableRoadLead(width: number) {
  let anchor: { x: number; z: number; dx: number; dz: number } | undefined;
  return {
    reset() {
      anchor = undefined;
    },
    ahead(x: number, z: number, travel: Vec2): Vec2 | undefined {
      const distance = Math.hypot(...travel);
      if (!(distance > 0) || !Number.isFinite(distance)) return;
      const dx = travel[0] / distance,
        dz = travel[1] / distance;
      // Roughly 18 degrees: tolerate gentle bends, not a new bearing.
      if (!anchor || dx * anchor.dx + dz * anchor.dz < 0.95) {
        anchor = { x, z, dx, dz };
        return;
      }
      // One eighth is the centre decision's hysteresis band. Smaller
      // excursions should keep the ordinary parked reverse lease intact.
      if ((x - anchor.x) * anchor.dx + (z - anchor.z) * anchor.dz < width / 8) return;
      return [x + (dx * width) / 3, z + (dz * width) / 3];
    },
  };
}

/** Extra rights of the renderer, not methods on the public spectator. */
export interface ResidentWindow extends FlightRange {
  installed(): boolean;
  resident(): FrontierReady | undefined;
  returnToSurvey(): boolean;
}

export type RoadPhase =
  | "survey"
  | "preparing"
  | "ready"
  | "walking"
  | "waiting"
  | "limited"
  | "refused";

/** The windows are shared with flight, not the flight motion integrator.
 * Only the two verified native controllers can move this observer.
 * @param survey - Suspended original, rebound on a measured return.
 * @param range - One dedicated session with the same original packet.
 * @returns Explicit arm/step/leave operations, without a pose setter. */
export function walkWindow(survey: SiteGround, range: ResidentWindow) {
  let closed = false,
    departed = false;
  const current = () => {
    if (closed) return;
    const active = range.resident();
    // Never snap back to the dormant local actor after losing signed cover.
    if (!active && range.installed()) return;
    const ground = active?.ground ?? survey;
    const pose = ground.controller.snapshot();
    if (!pose || !ground.current().covered) return;
    const [x, y, z] = pose.centre;
    const logical: GroundPose = active
      ? { ...pose, centre: [x + active.origin[0], y, z + active.origin[1]] }
      : pose;
    return { ground, local: pose.centre, logical, origin: active?.origin ?? ([0, 0] as const) };
  };
  const stage = (): RoadPhase => {
    if (closed) return "survey";
    const status = range.status();
    if (!current()) return "refused";
    if (status === "blocked") return departed ? "limited" : "refused";
    if (status === "loading") return departed ? "waiting" : "preparing";
    return departed ? "walking" : "ready";
  };
  const dispose = () => {
    if (closed) return;
    closed = true;
    range.close();
  };
  return {
    stage,
    reason: () => range.reason?.(),
    installed: () => !closed && range.installed(),
    /** @returns Current camera projection and unwrapped physical evidence. */
    sample() {
      const held = current();
      return held ? { local: held.local, logical: held.logical, origin: held.origin } : undefined;
    },
    /** @returns Whether a complete, active floor now permits input. */
    depart() {
      if (stage() !== "ready" || !range.resident()) return false;
      departed = true;
      return true;
    },
    /** @param axes - Ordinary fixed-tick displacement request, absent at rest.
     * @returns Real sweep outcome. Outstanding jobs cannot supply movement
     * credit or cause catch-up steps. Reverse demand may cancel a pending turn. */
    advance(axes?: Vec2): TraversalResult | undefined {
      const before = current();
      if (!before) return { kind: "Incomplete", reason: "stale" };
      before.ground.advance();
      if (!axes) return;
      if (!departed) return { kind: "Incomplete", reason: "coverage" };
      range.project(before.logical.centre, axes);
      if (range.status() === "loading") return { kind: "Incomplete", reason: "coverage" };
      // A refused replacement can still leave the prior approved area
      // walkable. Never wait on that bad page in order to turn around.
      const verified = range.resident();
      if (!verified) return { kind: "Incomplete", reason: "stale" };
      return verified.ground.controller.step(verified.ground.current(), axes);
    },
    /** @returns Whether this scope has returned, without resetting to spawn. */
    leave() {
      if (closed) return false;
      if (range.installed() && !range.returnToSurvey()) return false;
      dispose();
      return true;
    },
    dispose,
  };
}
export type WalkWindow = ReturnType<typeof walkWindow>;
