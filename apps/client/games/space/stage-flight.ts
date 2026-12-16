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
  /** Last increment of the wing animation. Bank is always a separate twist. */
  private twist = 0;
  private readonly bend = Vector3.Zero();
  private readonly nextBend = Vector3.Zero();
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
    this.bend.setAll(0);
    this.twist = 0;
    this.residual.copyFrom(velocity);
    nose.scaleAndAddToRef(-this.speed, this.residual);
  }

  /** Ease from one authored stage bend to the next without blending the
   * hull's *bank* into the direction of travel. Only small stage actors use
   * this animation. A roll around local +Z cannot move the nose sideways.
   * @param rotation - Current in-game pose, updated in place.
   * @param pace - Magnitude of the staged drawing's next chord.
   * @param rate - Arcade turn budget, in radians per game second.
   * @param dt - One fixed animation step. */
  private wingBend(rotation: Quaternion, pace: number, rate: number, dt: number) {
    this.forward.set(0, 0, 1).applyRotationQuaternionToRef(rotation, this.forward);
    this.command.scaleToRef(1 / pace, this.nextBend);
    Quaternion.FromUnitVectorsToRef(this.forward, this.nextBend, this.goal, 1e-10);
    const { x, y, z, w } = this.goal;
    const halfSine = Math.hypot(x, y, z);
    const arc = 2 * Math.atan2(halfSine, w);

    // Blend short-arc increments rather than shuffled Euler keys. Rate limits
    // are separate for the two orthogonal drawings (swing and local twist).
    // Easing their transitions matters most where stage tiers meet.
    const delta = Math.min(rate * 0.85, arc * 6.8);
    this.nextBend.set(x, y, z).scaleInPlace(halfSine > 1e-12 ? delta / halfSine : 0);
    const change = Vector3.Distance(this.bend, this.nextBend);
    const easeIn = -Math.expm1(-14 * dt);
    const mix = easeIn / Math.hypot(1, (change * easeIn) / (rate * 2.3 * dt));
    Vector3.LerpToRef(this.bend, this.nextBend, mix, this.bend);
    const speed = this.bend.length();
    if (speed > 1e-10) {
      this.bend.scaleToRef(1 / speed, this.nextBend);
      Quaternion.RotationAxisToRef(this.nextBend, speed * dt, this.goal);
      this.goal.multiplyToRef(rotation, rotation);
    }

    // In the +Z drawings, a positive yaw bends to the right, i.e. negative
    // local roll. The artist's key accents the bend but never flips it. Ease
    // the wings back to level on a straight, even under a strong lane key.
    const accent = 0.25 + 0.14 * Math.abs(this.euler.z);
    const lean = -accent * Math.tanh(1.75 * this.bend.y);
    rotation.toEulerAnglesToRef(this.euler);
    const diff = lean - this.euler.z;
    const cap = rate * 0.5;
    const twist = Math.max(-cap, Math.min(cap, 6 * Math.atan2(Math.sin(diff), Math.cos(diff))));
    const ease = (twist - this.twist) * -Math.expm1(-12 * dt);
    this.twist += ease / Math.hypot(1, ease / (2.65 * dt));
    const half = this.twist * dt * 0.5;
    this.goal.set(0, 0, Math.sin(half), Math.cos(half));
    rotation.multiplyInPlace(this.goal).normalize();
  }

  /** @param error - Next lane point minus actual position in metres.
   * @param tangent - Nominal lane tangent in m/s, without tier jumps.
   * @param attitude - Authored bank; an accent rather than a wing heading.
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
      // Do not let a rising or receding scenery tier swallow the sweep's
      // forward rhythm. Soften the transition onto the outermost lane card.
      const extent = tangent.length() * (capital ? 0.9 : 0.78) + 4;
      const correction = capital
        ? Math.min(0.55, extent / offset)
        : 1.2 / Math.hypot(1, 1.2 * offset / extent);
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
      const rate = stageTurnRate(tuning.turnRate, capital);
      if (capital) {
        Quaternion.RotationYawPitchRollToRef(
          Math.atan2(x, z), Math.atan2(-y, Math.hypot(x, z)), this.euler.z, this.goal,
        );
        followAttitude(rotation, this.goal, rate, response, dt);
      } else this.wingBend(rotation, pace, rate, dt);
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
