import { Quaternion, type Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { FlightTuning } from "./formation";

/** Local Classic commands. Positive throttle is held acceleration, not a
 * persistent target speed. Brake wins over both the accelerator and boost. */
export interface DriveCommand {
  readonly throttle: number;
  readonly brake: boolean;
  /** Accepted forward boost after resolving brake priority. */
  readonly boost: boolean;
  /** Physical Shift/pad state for recharge, even when brake inhibits boost. */
  readonly boostHeld?: boolean;
  /** Held powered roll; consumes reserve without requesting forward thrust. */
  readonly autoRoll?: boolean;
}

/** Solver-owned display values. Charge is a fraction of the hull's reserve. */
export interface DriveReadout {
  throttle: number;
  charge: number;
  /** Whether reserve is currently powering the longitudinal roll. */
  autoRoll: boolean;
  mode: "boost" | "braking" | "thrust" | "assist" | "cruise" | "stopped";
}

interface DriveState extends DriveReadout {
  speed: number;
  spool: number;
  rechargeDelay: number;
  /** Remaining seconds of a single steer-away-from-rest pulse. */
  assistLeft: number;
}

const atRest = 0.035;
const powerRate = 14;
const brakeRate = 8.5;
const boostSeconds = 8;
const rollSeconds = 4;
const boostCooldown = 0.6;
const chargeSeconds = 12;

/** @returns A stationary Classic drive with an immediately usable reserve. */
export function createDrive(): DriveState {
  return { speed: 0, spool: 0, throttle: 0, charge: 1, autoRoll: false, mode: "stopped", rechargeDelay: 0, assistLeft: 0 };
}

/** @param drive - Mutable state for one piloted hull.
 * @param input - Current input for the fixed tick.
 * @param tuning - Maximum cruise speed, boost speed derives from it.
 * @param dt - Fixed seconds. Boost spends continuously while held and active.
 * @param steer - Fresh pitch/yaw input; may start one gentle pulse at true rest.
 * Boost cannot recharge or auto-restart while held at zero. */
export function driveTick(
  drive: DriveState, input: DriveCommand, tuning: FlightTuning, dt: number, steer = false,
) {
  const braking = input.brake || input.throttle < 0;
  const boosting = !braking && input.boost && drive.charge > 0;
  drive.autoRoll = !braking && !!input.autoRoll && drive.speed > 0 && drive.charge > 0;
  const pedal = braking ? 0 : Math.max(0, Math.min(1, input.throttle));
  const spend = (boosting ? dt / boostSeconds : 0) + (drive.autoRoll ? dt / rollSeconds : 0);
  if (spend) {
    // Both powered motions draw from the same finite gauge. Alt alone has
    // a faster drain than forward boost, but spends no axial thrust.
    drive.charge = Math.max(0, drive.charge - spend);
    if (drive.charge < 1e-10) drive.charge = 0;
    drive.rechargeDelay = boostCooldown;
  } else if (!(input.boostHeld ?? input.boost) && !input.autoRoll) {
    const wait = Math.min(dt, drive.rechargeDelay);
    drive.rechargeDelay -= wait;
    drive.charge = Math.min(1, drive.charge + (dt - wait) / chargeSeconds);
  }

  // Release and rest are different: never inject power into normal coasting.
  // A pulse follows actual yaw/pitch, not bank, camera or a stored throttle.
  if (braking || pedal || boosting) drive.assistLeft = 0;
  else if (steer && drive.speed === 0) drive.assistLeft = 0.18;
  const assistTime = Math.min(dt, drive.assistLeft);
  if (assistTime) {
    const cap = Math.min(2, tuning.speedLimit * 0.025);
    drive.speed = Math.min(cap, drive.speed + tuning.thrust * 0.12 * assistTime);
    drive.assistLeft = drive.speed < cap ? drive.assistLeft - assistTime : 0;
  }
  drive.throttle = boosting ? 1 : pedal;
  const demand = boosting ? 2 : pedal;
  if (!demand) {
    if (braking) {
      const stopped = drive.speed * Math.exp(-brakeRate * dt);
      drive.speed = stopped < atRest ? 0 : stopped;
    }
    // No implicit brake on either pedal release. Even above nominal cruise,
    // empty input keeps inertia; S/Space is the explicit stop path.
    drive.spool = drive.speed > 0 ? drive.spool * Math.exp(-powerRate * dt) : 0;
  } else {
    const before = drive.spool;
    drive.spool += (demand - before) * -Math.expm1(-powerRate * dt);
    const ceiling = tuning.speedLimit * (boosting ? 2 : 1);
    if (drive.speed <= ceiling) {
      const mean = (before + drive.spool) * 0.5;
      drive.speed = Math.min(ceiling, drive.speed + tuning.thrust * mean * dt);
    }
  }
  drive.mode = boosting ? "boost" : !drive.speed ? "stopped" :
    braking ? "braking" : assistTime ? "assist" :
    pedal && drive.speed < tuning.speedLimit ? "thrust" : "cruise";
}

/** @param pending - Angular displacement not yet spent, radians.
 * @param helm - Angular velocity output; roll is integrated separately.
 * @param pitch - Normalized screen pitch. @param yaw - Normalized screen yaw.
 * @param rate - Hull maximum radians/second. @param gain - Authority, 0–1.
 * @param dt - Fixed seconds. Integrate unspent angle rather than scaling
 * mouse deltas away when slow. Bound backlog under a sustained turn; opposite
 * stick input must not spend a second undoing historical steering. */
export function steerTick(
  pending: Vector3, helm: Vector3, pitch: number, yaw: number,
  rate: number, gain: number, dt: number,
) {
  const scale = (rate * dt) / Math.max(1, Math.hypot(pitch, yaw));
  // Opposite gestures subtract instead of discarding a tiny unspent tail.
  pending.x += pitch * scale;
  pending.y += yaw * scale;
  const angle = Math.hypot(pending.x, pending.y);
  // Spend the last sub-microradian instead of integrating an infinite tail.
  const share = !pitch && !yaw && angle < 1e-7 ? 1 : -Math.expm1(-24 * dt);
  const spent = angle * share > rate * gain * dt ? (rate * gain * dt) / angle : share;
  helm.x = (pending.x * spent) / dt;
  helm.y = (pending.y * spent) / dt;
  pending.scaleInPlace(1 - spent);
  const backlog = pending.length();
  if (backlog > rate * 0.3) pending.scaleInPlace((rate * 0.3) / backlog);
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
