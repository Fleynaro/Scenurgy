import { compileFootwork, turnStride } from "@scenurgy/animations-pack/kinematics";
import type { AssetRig } from "@scenurgy/asset-sdk";
import { compilePedestrian } from "./boarding";
import type { JumpCue } from "./locomotion";
import type { WalkInput, WalkPose } from "./walk";

/** @param walker - Last accepted feet. @param input - Camera-relative intent.
 * @param dt - Physics tick in seconds. @returns A command for the regular
 * ground sweep, not a root warp. Leave airborne controls and takeoff intact.
 * The exact door-approach path is planned separately by the host. */
export function turnOnFoot(walker: WalkPose, input: WalkInput & { pace: number }, dt: number) {
  const forward = Math.hypot(input.right, input.forward);
  if (!forward || input.jump || walker.elevated?.vy !== undefined) return input;
  const goal = input.yaw + Math.atan2(input.right, input.forward);
  const step = turnStride(walker.yaw, goal, dt);
  return { ...input, forward, right: 0, yaw: step.yaw, pace: input.pace * step.pace };
}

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
   * Phase accumulates accepted metres only. A stationary pivot adds short
   * alternating steps (one per ~65°), without inventing world displacement. */
  function step(
    from: WalkPose,
    next: WalkPose & { speed: number; waiting?: boolean },
    dt: number,
    cue: JumpCue,
    guided = false,
  ) {
    const turn = next.yaw - from.yaw;
    const travel = Math.hypot(next.x - from.x, next.z - from.z);
    const bypass =
      guided ||
      cue !== undefined ||
      from.elevated?.vy !== undefined ||
      next.elevated?.vy !== undefined ||
      next.waiting ||
      Math.abs(next.y - from.y) > 0.045;
    const previous = speed;
    // Follow normal Shift transitions exactly. A sudden stop, collision or
    // hairpin should not replace the entire sprint palette in a single tick.
    const maxDelta = 22 * dt;
    speed = bypass
      ? next.speed
      : previous + Math.max(-maxDelta, Math.min(maxDelta, next.speed - previous));
    const stepPhase = travel / stride.stride(speed);
    // Let the last sprint plant finish braking. Spinning a full running
    // stride at pivot cadence while the root has stopped drags the shoe
    // backwards by half a stride. Short corrective steps take over as the
    // visual running weight decays; collision distance remains unchanged.
    const running = stride.runWeight(speed);
    const stepTurn = bypass ? 0 : (Math.abs(turn) * (1 - running)) / 2.28;
    phase = (phase + Math.max(stepPhase, stepTurn)) % 1;
    seconds += dt;
    pose = stride.atPhase(phase, speed, seconds, next.elevated, cue);
    if (bypass) {
      feet.reset();
      return;
    }
    pose = feet.solve(
      pose,
      { ...next, phase, run: running },
      { turn, acceleration: speed - previous, still: !travel && !turn && !speed },
      dt,
    );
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
