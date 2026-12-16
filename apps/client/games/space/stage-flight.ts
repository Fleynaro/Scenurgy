import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { followAttitude } from "./flight-motion";
import type { FlightTuning } from "./formation";

/** @param turnRate - Builder's full angular rate in radians/second.
 * @param capital - Larger silhouettes use a slower scripted sweep.
 * @returns Shared bound used in lane design and the matching follower. */
export function stageTurnRate(turnRate: number, capital: boolean) {
  return turnRate * (capital ? 0.34 : 0.72);
}

/** Forward-only follower for authored game scenery lanes. It has no perception,
 * scoring, or combat inputs and is independent of the player's drive. */
export class StageFlight {
  private readonly command = Vector3.Zero();
  private readonly forward = Vector3.Zero();
  private readonly euler = Vector3.Zero();
  private readonly goal = Quaternion.Identity();
  /** World motion added by the swept collision solver, separate from thrust. */
  private readonly residual = Vector3.Zero();
  private speed = 0;
  /** Capture only once at the transition from the normal stage path. */
  private lastPose?: { readonly rotation: Quaternion; readonly speed: number };

  /** @returns Whether display interpolation may use the hull's forward axis. */
  get aligned() {
    return this.residual.lengthSquared() === 0;
  }

  /** @param velocity - Post-contact world velocity, already changed by the sweep.
   * @param nose - Current hull +Z; keep the solver's exact resultant velocity
   * and remove only the prior longitudinal contribution. Repeated bumps replace
   * this residual rather than stacking the same impulse more than once. */
  contact(velocity: Vector3, nose: Vector3) {
    this.residual.copyFrom(velocity);
    nose.scaleAndAddToRef(-this.speed, this.residual);
  }

  /** @param error - Next lane point minus actual position in metres.
   * @param tangent - Nominal lane tangent in m/s, without tier jumps.
   * @param attitude - Authored bank, carried onto the steered direction.
   * @param rotation - Mutable current body attitude.
   * @param velocity - Output velocity for the next swept translation.
   * @param spin - Contact angular velocity in world radians/s.
   * @param tuning - Authored speed, thrust and turn limits.
   * @param capital - Heavy craft steer and settle more slowly.
   * @param dt - Fixed game step in seconds (not a draw interval).
   * @param coda - Optional terminal art cue: normalized remaining pace
   * and absolute local pitch in radians, only once all named drives are dark. */
  step(
    error: Vector3,
    tangent: Vector3,
    attitude: Quaternion,
    rotation: Quaternion,
    velocity: Vector3,
    spin: Vector3,
    tuning: FlightTuning,
    capital: boolean,
    dt: number,
    coda?: { readonly pace: number; readonly pitch: number },
  ) {
    const response = capital ? 3.6 : 7;
    const acceleration = tuning.thrust * (capital ? 0.38 : 0.86);
    const offset = error.length();
    // Feed-forward follows the tangent even on the centreline. The restoring
    // term is bounded so a tier change can't demand a burst across the screen.
    this.command.copyFrom(tangent);
    if (offset > 1e-9) {
      const correction = Math.min(capital ? 0.55 : 1.2, (tangent.length() * 0.9 + 4) / offset);
      error.scaleAndAddToRef(correction, this.command);
    }
    const pace = this.command.length();
    let alignment = 1;
    let coast: number | undefined;
    if (coda) {
      // Hold the last course or ease the bow down. The ordinary follower's
      // acceleration limits and contact residual still apply below. Neither
      // a distant lane point nor a fresh frame can restart this departure.
      const start = this.lastPose ??= { rotation: rotation.clone(), speed: this.speed };
      Quaternion.RotationYawPitchRollToRef(0, coda.pitch, 0, this.goal);
      start.rotation.multiplyToRef(this.goal, this.goal);
      followAttitude(rotation, this.goal, stageTurnRate(tuning.turnRate, capital), response, dt);
      this.forward.set(0, 0, 1).applyRotationQuaternionToRef(rotation, this.forward);
      coast = start.speed * coda.pace;
    } else if (pace > 1e-9) {
      const { x, y, z } = this.command;
      attitude.toEulerAnglesToRef(this.euler);
      Quaternion.RotationYawPitchRollToRef(
        Math.atan2(x, z), Math.atan2(-y, Math.hypot(x, z)), this.euler.z, this.goal,
      );
      followAttitude(rotation, this.goal, stageTurnRate(tuning.turnRate, capital), response, dt);
      this.forward.set(0, 0, 1).applyRotationQuaternionToRef(rotation, this.forward);
      // A course reversal is flown as a turn. Ease off while the new
      // course is behind the nose; never assign a backward drive speed.
      alignment = Math.max(0, Math.min(1, Vector3.Dot(this.forward, this.command) / pace));
    } else this.forward.set(0, 0, 1).applyRotationQuaternionToRef(rotation, this.forward);
    const desired = coast ?? Math.min(tuning.speedLimit, pace) * alignment * alignment;
    const step = acceleration * dt;
    this.speed += Math.max(-step, Math.min(step, (desired - this.speed) * -Math.expm1(-response * dt)));
    if (coast === 0 && this.speed < 0.00001) this.speed = 0;
    this.forward.scaleToRef(this.speed, velocity);

    // A bump carries sideways motion and tumble. Damp, don't reset them on
    // the next fixed tick: contact separation depends on both surviving.
    const left = this.residual.length();
    const decay = capital ? 1.8 : 3.8;
    if (left > 1e-5) {
      this.residual.scaleInPlace(1 - Math.min(-Math.expm1(-decay * dt), 0.75 * step / left));
      velocity.addInPlace(this.residual);
    } else this.residual.setAll(0);
    if (spin.lengthSquared() > 1e-10) spin.scaleInPlace(Math.exp(-decay * dt));
    else spin.setAll(0);
  }
}
