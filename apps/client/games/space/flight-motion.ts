import { Quaternion, type Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { FlightTuning } from "./formation";

/** Speeds under this threshold settle instead of producing an endless crawl. */
const atRest = 0.035;
const powerRate = 14;
const brakeRate = 8.5;

export interface DriveState {
  /** Nonnegative forward metres per second. */
  speed: number;
  /** Rate-limited positive command, in [0,2] including boost. */
  spool: number;
}

/** @param drive - Per-pilot scalar state. Previous contact can rebase speed.
 * @param throttle - Signed legacy command; negative means brake, never reverse.
 * @param boost - Temporarily raises thrust and the maximum positive command.
 * @param brake - Explicit stop wins over throttle and boost.
 * @param tuning - Builder-relative acceleration and speed limits.
 * @param dt - Fixed-step duration in seconds.
 * Individual attitude axes are independent and can move with speed exactly 0. */
export function driveTick(
  drive: DriveState,
  throttle: number,
  boost: boolean,
  brake: boolean,
  tuning: FlightTuning,
  dt: number,
): void {
  const braking = brake || throttle < 0;
  const power = boost ? 2 : 1;
  const demand = braking ? 0 : Math.min(1, Math.max(0, throttle)) * power;
  if (!demand) {
    if (braking) {
      const stopped = drive.speed * Math.exp(-brakeRate * dt);
      drive.speed = stopped < atRest ? 0 : stopped;
    }
    // Releasing the step accelerator keeps the selected cruise. Explicit
    // braking settles at exact zero, so steering in place never restarts it.
    drive.spool = drive.speed > 0 ? drive.spool * Math.exp(-powerRate * dt) : 0;
    return;
  }
  const before = drive.spool;
  drive.spool += (demand - before) * -Math.expm1(-powerRate * dt);
  const ceiling = tuning.speedLimit * power;
  if (drive.speed > ceiling) {
    // Releasing boost is not a jump down to the non-boost speed limit.
    drive.speed = ceiling + (drive.speed - ceiling) * Math.exp(-1.85 * dt);
    return;
  }
  const mean = (before + drive.spool) * 0.5;
  drive.speed = Math.min(ceiling, drive.speed + tuning.thrust * mean * dt);
}

/** @param velocity - Current game velocity, including motion after a bump.
 * @param target - Current desired sample of a fictional stage animation.
 * @param scratch - Owned vector; neither input is captured.
 * @param accel - Role- and profile-specific change bound, m/s².
 * @param response - Exponential follow rate.
 * @param dt - Fixed seconds.
 * Velocity never snaps at an animation tier or a direction change. */
export function followVelocity(
  velocity: Vector3,
  target: Vector3,
  scratch: Vector3,
  accel: number,
  response: number,
  dt: number,
): void {
  target.subtractToRef(velocity, scratch);
  const distance = scratch.length();
  if (distance < 1e-9) return;
  scratch.scaleAndAddToRef(Math.min(-Math.expm1(-response * dt), accel * dt / distance), velocity);
}

/** @param pose - Current normalized attitude. @param target - Stage draft
 * orientation, not an input to flight scoring. @param maxRate - Radians/s.
 * @param response - Exponential follow rate. @param dt - Fixed seconds.
 * Resolve wrap across ±π with the short quaternion arc, and rate limit
 * even if the staged bank changes abruptly during a tier handoff. */
export function followAttitude(
  pose: Quaternion,
  target: Quaternion,
  maxRate: number,
  response: number,
  dt: number,
): void {
  const gap = 2 * Math.acos(Math.min(1, Math.abs(Quaternion.Dot(pose, target))));
  if (gap < 1e-8) return;
  Quaternion.SlerpToRef(pose, target, Math.min(-Math.expm1(-response * dt), maxRate * dt / gap), pose);
  pose.normalize();
}
