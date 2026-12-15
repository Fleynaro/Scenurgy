import { compileFootwork } from "@scenurgy/animations-pack/kinematics";
import type { AssetRig } from "@scenurgy/asset-sdk";
import { compilePedestrian } from "./boarding";
import type { JumpCue } from "./locomotion";
import type { WalkPose } from "./walk";

/** @param rig - Installed pedestrian palette. @returns A fixed-tick actor
 * with a private contact history even when the same source rig is reused. */
export function streetGait(rig: AssetRig) {
  const stride = compilePedestrian(rig);
  const feet = compileFootwork(rig.joints);
  let phase = 0,
    seconds = 0,
    speed = 0;
  let pose = stride.atPhase(0, 0, 0);
  /** Seating and respawn both end the current stance. */
  function reset() {
    feet.reset();
    phase = seconds = speed = 0;
    pose = stride.atPhase(0, 0, 0);
  }
  /** @param from - Previous world pose. @param next - Post-collision world pose.
   * @param dt - Fixed step in seconds. @param cue - Jump owns the whole body.
   * @param guided - Planner, rather than the player, owns the approach tangent.
   * Phase accumulates accepted metres only. Discontinuities end a transfer. */
  function step(
    from: WalkPose,
    next: WalkPose & { speed: number; waiting?: boolean; blocked?: boolean },
    dt: number,
    cue: JumpCue,
    guided = false,
  ) {
    const travel = Math.hypot(next.x - from.x, next.z - from.z);
    const previous = speed;
    speed = next.speed;
    phase = (phase + travel / stride.stride(speed)) % 1;
    seconds += dt;
    pose = stride.atPhase(phase, speed, seconds, next.elevated, cue);
    // The largest Shift ramp derivative is 1.5 × 3.75 / 0.39 ≈ 14.43 m/s².
    // Do not reinterpret walls, idle starts or a trajectory change as Shift.
    if (
      guided ||
      cue ||
      from.elevated?.vy !== undefined ||
      next.elevated?.vy !== undefined ||
      next.waiting ||
      next.blocked ||
      !travel ||
      Math.abs(next.y - from.y) > 0.045 ||
      Math.abs(next.yaw - from.yaw) > 1e-8 ||
      Math.abs(speed - previous) > 15 * dt
    ) {
      feet.reset();
      return;
    }
    pose = feet.solve(pose, { ...next, phase, run: stride.runWeight(speed) }, speed - previous, dt);
  }
  return {
    step,
    reset,
    get pose() {
      return pose;
    },
    get phase() {
      return phase;
    },
  };
}
