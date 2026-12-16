import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";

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
  private manualBank: number;
  private oldManualBank: number;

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
    this.oldManualBank = this.manualBank = this.oldBank = this.bank = 2 * Math.atan2(twist.z, twist.w);
  }

  /** Snapshot once per admitted tick, never between angular substeps. */
  begin() {
    this.previous.copyFrom(this.heading);
    this.oldBank = this.bank;
    this.oldManualBank = this.manualBank;
  }

  /** @param pose - Full scripted NPC orientation (bank already included).
   * Previous frame is kept so the first transition from spawn also blends. */
  stage(pose: Quaternion) {
    this.heading.copyFrom(pose);
    this.manualBank = this.bank = 0;
  }

  /** @param command - Screen-space angular demand, including independent bank.
   * @param arm - World-space projection direction.
   * @returns The same angular motion the physical hull will actually receive. */
  contribution(command: Vector3, arm: Vector3) {
    command.applyRotationQuaternionToRef(this.heading, this.axis);
    return Vector3.Dot(this.axis, arm);
  }

  /** @param command - Angular rates in the transported steering frame.
   * @param dt - Full tick or one collision substep, seconds.
   * @returns Whether delta now contains a nonzero pitch/yaw turn. */
  private swing(command: Vector3, dt: number) {
    const swing = Math.hypot(command.x, command.y);
    if (swing > 1e-7) {
      // One tangent-plane rotation, not sequential Euler rotations whose
      // commutator would introduce an unintended twist on diagonal input.
      this.axis.set(command.x / swing, command.y / swing, 0);
      Quaternion.RotationAxisToRef(this.axis, swing * dt, this.delta);
      return true;
    }
    return false;
  }

  /** @param command - Pilot rates; twist cannot change the forward axis.
   * @param dt - Full fixed tick in seconds. @param speed - Forward metres/s.
   * @param velocity - Output world velocity for this tick. Integrate along
   * the end-of-tick nose. Collision slices can refine the *orientation*
   * sweep without changing the travelled chord when the pilot adds roll. */
  drive(command: Vector3, dt: number, speed: number, velocity: Vector3) {
    const turn = this.swing(command, dt);
    this.axis.set(0, 0, speed);
    if (turn) this.axis.applyRotationQuaternionToRef(this.delta, this.axis);
    this.axis.applyRotationQuaternionToRef(this.heading, velocity);
  }

  /** @param hull - Output body attitude.
   * @param command - Smoothed screen pitch/yaw and signed bank rates.
   * @param spin - Inertial motion from previous contacts.
   * @param dt - Substep seconds; no per-frame allocations.
   * @param autoBank - Additional body-only longitudinal spin in radians/s. */
  turn(hull: Quaternion, command: Vector3, spin: Vector3, dt: number, autoBank = 0) {
    const angle = spin.length();
    if (angle > 1e-8) {
      // A contact rotates the whole free-floating reference. It is not a
      // stick command and cannot be cancelled simply by releasing the keys.
      spin.scaleToRef(1 / angle, this.axis);
      Quaternion.RotationAxisToRef(this.axis, angle * dt, this.delta);
      this.delta.multiplyToRef(this.heading, this.heading);
    }
    if (this.swing(command, dt)) this.heading.multiplyToRef(this.delta, this.heading);
    this.heading.normalize();
    this.manualBank += command.z * dt;
    this.bank += (command.z + autoBank) * dt;
    this.compose(this.heading, this.bank, hull);
  }

  /** @param t - Display interpolation between adjacent ticks.
   * @returns Both poses from one interpolated heading: even halfway through
   * simultaneous turns and rolls, the view and the hull share exactly +Z. */
  sample(t: number) {
    const steering = Quaternion.Slerp(this.previous, this.heading, t).normalize();
    const bank = this.oldBank + (this.bank - this.oldBank) * t;
    this.compose(steering, bank, this.delta);
    const { x, y, z, w } = this.delta;
    return {
      bank,
      viewBank: this.oldManualBank + (this.manualBank - this.oldManualBank) * t,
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
