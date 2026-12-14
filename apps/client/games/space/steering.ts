import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { FlightTuning } from "./formation";

const clip = (n: number) => Math.max(-1, Math.min(1, n));

/** A transported screen frame and an independent local +Z hull twist.
 * The screen is not reconstructed from world-up every tick. That construction
 * fails at vertical and swaps left/right as soon as the pilot loops over it. */
export class FlightSteering {
  private readonly heading: Quaternion;
  private readonly previous: Quaternion;
  private readonly delta = Quaternion.Identity();
  private readonly axis = Vector3.Zero();
  private bank: number;
  private oldBank: number;

  /** @param nose - Initial unscaled +Z.
   * @param hull - May already be rolled. A pole has no unique yaw: pick
   * one stable screen basis once, then carry it through all later turns. */
  constructor(nose: Vector3, hull: Quaternion) {
    const horizontal = Math.hypot(nose.x, nose.z);
    this.heading = Quaternion.RotationYawPitchRoll(
      horizontal > 1e-8 ? Math.atan2(nose.x, nose.z) : 0,
      Math.atan2(-nose.y, horizontal),
      0,
    );
    this.previous = this.heading.clone();
    const twist = this.heading.conjugate().multiply(hull);
    this.oldBank = this.bank = 2 * Math.atan2(twist.z, twist.w);
  }

  /** Snapshot once per admitted tick, never between angular substeps. */
  begin() {
    this.previous.copyFrom(this.heading);
    this.oldBank = this.bank;
  }

  /** @param command - Screen-space angular demand, including independent bank.
   * @param arm - World-space projection direction.
   * @returns The same angular motion the physical hull will actually receive. */
  contribution(command: Vector3, arm: Vector3) {
    command.applyRotationQuaternionToRef(this.heading, this.axis);
    return Vector3.Dot(this.axis, arm);
  }

  /** @param hull - Output body attitude.
   * @param command - Smoothed screen pitch/yaw and signed bank rates.
   * @param spin - Inertial motion from previous contacts.
   * @param dt - Substep seconds; no per-frame allocations. */
  turn(hull: Quaternion, command: Vector3, spin: Vector3, dt: number) {
    const angle = spin.length();
    if (angle > 1e-8) {
      // A contact rotates the whole free-floating reference. It is not a
      // stick command and cannot be cancelled simply by releasing the keys.
      spin.scaleToRef(1 / angle, this.axis);
      Quaternion.RotationAxisToRef(this.axis, angle * dt, this.delta);
      this.delta.multiplyToRef(this.heading, this.heading);
    }
    const swing = Math.hypot(command.x, command.y);
    if (swing > 1e-7) {
      // One tangent-plane rotation, not sequential Euler rotations whose
      // commutator would introduce an unintended twist on diagonal input.
      this.axis.set(command.x / swing, command.y / swing, 0);
      Quaternion.RotationAxisToRef(this.axis, swing * dt, this.delta);
      this.heading.multiplyToRef(this.delta, this.heading);
    }
    this.heading.normalize();
    this.bank += command.z * dt;
    this.compose(this.heading, this.bank, hull);
  }

  /** @param t - Display interpolation between adjacent ticks.
   * @returns Both poses from one interpolated heading: even halfway through
   * simultaneous turns and rolls, the view and the hull share exactly +Z. */
  sample(t: number) {
    const steering = Quaternion.Slerp(this.previous, this.heading, t).normalize();
    this.compose(steering, this.oldBank + (this.bank - this.oldBank) * t, this.delta);
    const { x, y, z, w } = this.delta;
    return {
      steering: { x: steering.x, y: steering.y, z: steering.z, w: steering.w },
      rotation: { x, y, z, w },
    };
  }

  private compose(frame: Quaternion, roll: number, to: Quaternion) {
    this.delta.set(0, 0, Math.sin(roll * 0.5), Math.cos(roll * 0.5));
    frame.multiplyToRef(this.delta, to);
    to.normalize();
  }
}

/** @param velocity - Mutable world velocity.
 * @param nose - The flight heading at the start of this fixed tick.
 * @param tuning - The hull's own speed and response budget.
 * @param throttle - Signed pilot command. Zero must leave drift untouched.
 * @param boost - Whether the larger powered budget is in use.
 * @param dt - Admitted tick. Never set position or snap an existing drift. */
export function poweredTravel(
  velocity: Vector3,
  nose: Vector3,
  tuning: FlightTuning,
  throttle: number,
  boost: boolean,
  dt: number,
) {
  if (!throttle) return;
  const power = clip(throttle),
    multiplier = boost ? 2 : 1;
  // Preserve coasting above cruise when boost is released.
  const limit = Math.max(velocity.length(), tuning.speedLimit * multiplier);
  nose.scaleAndAddToRef(dt * tuning.thrust * power * multiplier, velocity);
  const speed = velocity.length(),
    along = Vector3.Dot(velocity, nose);
  const keep = Math.exp(-(18 + 5 * tuning.turnRate) * dt * Math.abs(power));
  if (along * power <= 0) {
    // A reversal first brakes through zero. Still cancel lateral drift
    // while the commanded and actual directions are more than 90° apart.
    velocity.scaleInPlace(keep);
    nose.scaleAndAddToRef(along * (1 - keep), velocity);
    return;
  }
  // Redirect under power, never amplify speed. An exponential response
  // avoids a one-frame sideways slide after a short mouse correction.
  velocity.scaleInPlace(keep);
  nose.scaleAndAddToRef(Math.sign(power) * speed * (1 - keep), velocity);
  velocity.scaleInPlace(Math.min(limit, speed) / velocity.length());
}
