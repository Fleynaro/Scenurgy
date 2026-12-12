import type { Vec2 } from "@scenurgy/contracts";
import type { GroundPose, TraversalResult } from "../../physics/traversal";
import type { FlightRange } from "../flight";
import type { FrontierReady } from "./frontier-contact";
import type { SiteGround } from "./native-ground";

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
