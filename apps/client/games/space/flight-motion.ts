import { Quaternion, type Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { FlightTuning } from "./formation";

/** Inputs and this single fixed-step drive deliberately know no key layouts. */
export interface DriveCommand {
  /** Positive input raises the lever. Negative input is a legacy down command. */
  readonly throttle: number;
  /** Lower the lever (priority over raising and boosting), never reverse. */
  readonly brake: boolean;
  /** One press toggles boost. A held button must not retrigger after depletion. */
  readonly boost: boolean;
  /** A second tap may arrive before the previous keyup reaches a fixed tick. */
  readonly boostPressed?: boolean;
  /** Held after the initial boost, not a permanent sideways mode. */
  readonly drift?: boolean;
  /** Edge-triggered power selection. This models the engine bank only. */
  readonly power?: "engines" | "balanced";
}

/** Solver-owned values, not inferred from the keyboard or frame rate. */
export interface DriveReadout {
  throttle: number;
  charge: number;
  power: "engines" | "balanced";
  mode: "boost" | "drift" | "recover" | "braking" | "thrust" | "cruise" | "stopped";
}

interface DriveState extends DriveReadout {
  speed: number;
  spool: number;
  commanded: boolean;
  boostHeld: boolean;
  driftHeld: boolean;
  driftLeft: number;
  recovery: number;
  rechargeDelay: number;
}

/** @returns Fresh motion owned by one hull. Never share reserve between sessions.
 * The sandbox starts with stored energy so a launch boost is immediately available. */
export function createDrive(): DriveState {
  return {
    throttle: 0, charge: 1, power: "balanced", mode: "stopped",
    speed: 0, spool: 0, commanded: false, boostHeld: false, driftHeld: false,
    driftLeft: 0, recovery: 0, rechargeDelay: 0,
  };
}

/** @param lever - Current normalized command.
 * @param change - Signed travel this tick (before centre friction).
 * @returns Lever after moving in detent space: 40–60% takes twice as long
 * per percentage point. Mapping through travel rather than switching rates
 * at the boundaries makes up/down reversible through the detent. */
function moveLever(lever: number, change: number) {
  const at = lever + Math.max(0, Math.min(0.2, lever - 0.4)) + change;
  const value = at - Math.max(0, Math.min(0.2, (at - 0.4) / 2));
  return value < 1e-10 ? 0 : value > 1 - 1e-10 ? 1 : value;
}

/** @param drive - Pilot state. @param input - Normalized flight commands.
 * @param tuning - Per-hull speed and acceleration bounds.
 * @param dt - Admitted fixed seconds. No presentation timer governs reserve,
 * boost edges, spool, drift expiry or power routing. The times are original
 * gameplay calibration, not published coefficients from another title. */
export function driveTick(
  drive: DriveState,
  input: DriveCommand,
  tuning: FlightTuning,
  dt: number,
): void {
  const down = input.brake || input.throttle < 0;
  const toggle = !down && input.boost && (!drive.boostHeld || input.boostPressed);
  const drift = input.drift === true;
  const cut = !down && drift && !drive.driftHeld && drive.mode === "boost";
  drive.boostHeld = input.boost && !down;
  drive.driftHeld = drift;
  drive.power = input.power ?? drive.power;
  const lever = down ? -1 : Math.min(1, input.throttle);
  if (lever) drive.throttle = moveLever(drive.throttle, 2 * dt * lever);
  if (cut) drive.driftLeft = 2.6;
  const boosting = !down && !cut && drive.charge > 0 &&
    (toggle ? drive.mode !== "boost" : drive.mode === "boost");
  if (lever || boosting) drive.commanded = true;

  // Breaking out of a slide starts a short, continuous course recovery.
  // Reboosting cannot instantly rotate the old translation vector either.
  if (drift && !down && !boosting && drive.driftLeft > 0 && drive.speed > 0.035) {
    drive.mode = "drift";
    drive.driftLeft = Math.max(0, drive.driftLeft - dt);
    drive.spool = 0;
    drive.recovery = 1;
    return;
  }
  drive.driftLeft = 0;
  drive.recovery = Math.max(0, drive.recovery - dt / 0.65);
  if (boosting) {
    drive.charge = Math.max(0, drive.charge - dt / 8);
    if (drive.charge < 1e-10) drive.charge = 0;
    drive.rechargeDelay = 0.6;
  } else if (drive.rechargeDelay > 0) {
    drive.rechargeDelay = Math.max(0, drive.rechargeDelay - dt);
  } else if (drive.power === "engines") {
    drive.charge = Math.min(1, drive.charge + dt / 12);
  }
  // Keep uncommanded spawn momentum, including high-speed contact fixtures.
  // A released lever, unlike a released accelerator, continues to command
  // its setpoint. Boost overrides but never rewrites that setting.
  const target = drive.commanded
    ? tuning.speedLimit * (boosting ? 2 : drive.throttle)
    : drive.speed;
  const before = drive.spool;
  const demand = drive.speed < target ? (boosting ? 2 : 1) : 0;
  drive.spool += (demand - before) * -Math.expm1(-14 * dt);
  if (drive.speed > target) {
    drive.speed = target + (drive.speed - target) * Math.exp(-(down ? 8.5 : 2.4) * dt);
    if (drive.speed - target < 0.035) drive.speed = target;
  } else {
    drive.speed = Math.min(target, drive.speed + tuning.thrust * (before + drive.spool) * 0.5 * dt);
  }
  if (!drive.speed) drive.spool = 0;
  drive.mode = boosting ? "boost" : drive.recovery ? "recover"
    : !drive.speed ? "stopped" : down || drive.speed > target ? "braking"
      : drive.speed < target ? "thrust" : "cruise";
}

/** @param drive - Current drive state. @param limit - Positive hull cruise cap.
 * @returns Relative pitch/yaw authority. Half throttle has the tightest turn,
 * but flicking the lever cannot cheat a stopped or still-boosting hull.
 * Bank remains separate. Drift restores full turning while speed bleeds. */
export function turnAuthority(drive: DriveState, limit: number) {
  if (drive.mode === "drift") return 1;
  if (drive.mode === "boost") return 0.65;
  const curve = (ratio: number) => {
    const x = Math.min(1, Math.abs(2 * ratio - 1));
    return 1 - (ratio < 0.5 ? 0.65 : 0.22) * x * x * (3 - 2 * x);
  };
  return Math.min(curve(drive.throttle), curve(drive.speed / limit));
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
