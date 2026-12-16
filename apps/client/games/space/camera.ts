import type { TargetCamera } from "@babylonjs/core/Cameras/targetCamera";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Vec3 } from "@scenurgy/contracts";
import type { SpacePose } from "./physics";

/** Analytic critical damping. The target moves linearly between samples,
 * so a slow presentation cadence does not introduce an extra frame of lag. */
class Follow {
  private velocity = 0;
  private previous = 0;
  private value = 0;
  /** @param target - New scalar with no discontinuities at 2π.
   * @param dt - Presented simulation seconds, not wall time.
   * @param rate - Spring frequency, inverse seconds.
   * @param snap - Initialize on a view switch, never replay an old turn.
   * @returns A continuous response with no ringing around a settled target. */
  track(target: number, dt: number, rate: number, snap: boolean) {
    if (snap) {
      this.value = target;
      this.velocity = 0;
    } else if (dt > 1e-6) {
      const slope = (target - this.previous) / dt;
      // Subtract the particular solution of a ramp, evolve the homogeneous
      // critically damped spring, then restore the ramp at the end of dt.
      const lag = (2 * slope) / rate;
      const error = this.value - this.previous + lag;
      const change = (this.velocity - slope + rate * error) * dt;
      const decay = Math.exp(-rate * dt);
      this.value = target - lag + (error + change) * decay;
      this.velocity = slope + (this.velocity - slope - rate * change) * decay;
    }
    this.previous = target;
    return this.value;
  }
}

const unit = (v: number) => Math.max(0, Math.min(1, v));
const ramp = (v: number) => { const t = unit(v); return t*t*t*(10+t*(-15+6*t)); };

/** Normal framing keeps the centre ray parallel to flight. The short
 * authored reverse shot borrows the transported heading, never hull roll.
 * It leaves the selected lens in place for uninterrupted return. */
export class FlightCamera {
  private readonly orientation = Quaternion.Identity();
  private readonly gaze = Quaternion.Identity();
  private readonly scratch = Quaternion.Identity();
  private readonly body = Quaternion.Identity();
  private readonly twist = Quaternion.Identity();
  private readonly roll = new Follow();
  private readonly pull = new Follow();
  private readonly reveal = new Follow();
  private readonly classicEye = Vector3.Zero();
  private readonly externalEye = Vector3.Zero();
  private readonly exitEye = Vector3.Zero();
  private readonly lookRay = Vector3.Zero();
  private readonly shotUp = Vector3.Up();
  private readonly shotRight = Vector3.Right();
  private readonly shot = Quaternion.Identity();
  private story = { phase: 0, side: 1 };
  private cinematic = 0;
  private presentedBank = 0;
  private fresh = true;
  private readonly mount = new Vector3();
  private readonly eye?: Vector3;
  private readonly distance: number;
  private bearing = 0;
  private tilt = 0;
  private zoomScale = 1;
  private held = false;
  private mode: "Chase" | "Cockpit" | "Nose" = "Chase";
  constructor(
    private readonly camera: TargetCamera,
    private readonly half: Vec3,
    center: Vec3,
    eye?: Vec3,
    private readonly revealMotion = true,
  ) {
    if (eye) this.eye = new Vector3(eye[0] - center[0], eye[1] - center[1], eye[2] - center[2]);
    this.distance = Math.max(half[0] * 2.8, half[1] * 3.6, half[2] * 3.45, 1.5);
    camera.rotationQuaternion = this.orientation;
    camera.updateUpVectorFromRotation = true;
    camera.maxZ = Math.max(50000, this.distance * 35);
  }
  /** @returns Radians from the steering frame to the last visible screen.
   * Relative mouse deltas are measured against this, not an unseen tick. */
  get screenBank() {
    return this.presentedBank;
  }
  get name() {
    return this.mode;
  }
  get cinematicMix() { return this.cinematic; }
  get inCockpit() { return this.mode === "Cockpit" && this.cinematic < .55; }
  get view() {
    return [this.bearing, this.tilt, this.zoomScale].map((n) => n.toFixed(4)).join(",");
  }
  cycle() {
    this.mode =
      this.mode === "Chase"
        ? this.eye
          ? "Cockpit"
          : "Nose"
        : this.mode === "Cockpit"
          ? "Nose"
          : "Chase";
    this.reset();
  }
  reset() {
    this.fresh = true;
    this.cinematic = this.reveal.track(0, 0, 12, true);
    this.bearing = this.tilt = 0;
    this.zoomScale = 1;
  }
  /** @param active - Do not recentre against an active pointer. */
  hold(active: boolean) {
    this.held = active;
  }
  /** @param dx - Horizontal viewport fraction. @param dy - Vertical fraction. */
  turn(dx: number, dy: number) {
    const a = this.bearing - 2 * Math.PI * dx;
    this.bearing =
      this.mode === "Chase"
        ? Math.atan2(Math.sin(a), Math.cos(a))
        : Math.max(-1.7, Math.min(1.7, a));
    this.tilt = Math.max(-1.28, Math.min(1.2, this.tilt + dy * 2.3));
  }
  /** @param amount - Logarithmic zoom delta, independent of craft size. */
  zoom(amount: number) {
    this.zoomScale = Math.max(0.68, Math.min(2.15, this.zoomScale * Math.exp(amount)));
  }
  /** @param pose - Interpolated vehicle orientation. The ship is the GL
   * origin even after a very long flight. @param dt - Presented seconds.
   * @param canReveal - Do not lever the camera through nearby ship geometry. */
  frame(
    pose: Pick<SpacePose, "rotation" | "speed" | "steering" | "bank" | "viewBank" | "trick">,
    dt: number,
    canReveal = true,
  ) {
    if (!this.held && (this.bearing || this.tilt)) {
      // Releasing free look hands the mouse back to steering even at rest.
      // Return without snapping or waiting for the ship to build speed.
      const gain = Math.exp(-14 * dt);
      this.bearing *= gain;
      this.tilt *= gain;
      if (Math.abs(this.tilt) + Math.abs(this.bearing) < 1e-5) this.bearing = this.tilt = 0;
    }
    const { x, y, z, w } = pose.steering ?? pose.rotation;
    const q = pose.rotation;
    this.body.set(q.x, q.y, q.z, q.w);
    this.scratch.set(x, y, z, w);
    const { camera } = this;
    const progress = this.revealMotion && canReveal && !this.held && pose.trick?.kind === "reverse"
      ? pose.trick : undefined;
    const want = progress ? ramp(progress.phase / .23) * ramp((1 - progress.phase) / .27) : 0;
    if (progress) this.story = progress;
    this.cinematic = unit(this.reveal.track(want, dt, 18, this.fresh));
    const inside = this.mode === "Cockpit" && this.eye;
    const chase = this.mode === "Chase";
    // A one-axis follower cannot change the forward vector. Use unwrapped
    // manual bank from the pilot, not Euler extraction or a shortest-angle
    // reconstruction. Fast powered roll never enters this screen frame,
    // including local mouse axes; the occupied seat still moves with its hull.
    const bank = pose.viewBank ?? pose.bank ?? 0;
    this.presentedBank = this.roll.track(bank, dt, 15, this.fresh || !chase);
    this.twist.set(0, 0, Math.sin(this.presentedBank * 0.5), Math.cos(this.presentedBank * 0.5));
    this.scratch.multiplyToRef(this.twist, this.scratch);
    // A small, bounded pullback as speed builds. Keep the same vertical
    // screen fraction on the longer boom so the hull stays under the dot.
    const extension = this.pull.track((0.15 * pose.speed) / (100 + pose.speed), dt, 7, this.fresh);
    this.fresh = false;
    camera.fov = chase ? 0.98 : Math.min(1.75, (inside ? 1.26 : 1.04) * this.zoomScale);
    camera.minZ = chase ? Math.max(0.06, this.distance * 0.006) : 0.032;
    // Frame the ship by shifting the boom, not by pitching the flight view
    // away from the actual travel axis. Only explicit free look adds offsets.
    Quaternion.RotationYawPitchRollToRef(this.bearing, this.tilt, 0, this.gaze);
    this.scratch.multiplyToRef(this.gaze, this.orientation);
    if (chase) {
      // A tall phone viewport crops a wide airframe long before a
      // desktop landscape view. Fit the horizontal projection as well.
      const aspect = camera.getEngine().getAspectRatio(camera);
      const trailing =
        Math.max(this.distance, (3.25 * this.half[0]) / Math.max(0.25, aspect)) *
        this.zoomScale *
        (1 + extension);
      this.mount.set(0, trailing * 0.133, -trailing);
      this.mount.rotateByQuaternionToRef(this.orientation, camera.position);
    } else {
      if (inside) this.mount.copyFrom(inside);
      else this.mount.set(0, 0, this.half[2] + camera.minZ * 2);
      // The eye anchor rotates with the actual seat, not the chase boom.
      this.mount.rotateByQuaternionToRef(this.body, camera.position);
    }
    if (this.cinematic > 1e-5) this.revealManeuver(pose, this.cinematic, chase, extension);
  }

  /** An orbit relative to the transport frame, not a pivot copy from the
   * hull. From a cockpit/nose start, rise forward out of the shell first,
   * then move from above its roof out to the side boom. The exact same
   * blend runs backwards to return to the user's original camera. */
  private revealManeuver(pose: Pick<SpacePose, "rotation" | "steering">, blend: number, chase: boolean, extension: number) {
    const {camera} = this, {phase, side} = this.story;
    const q = pose.steering ?? pose.rotation;
    this.gaze.set(q.x, q.y, q.z, q.w);
    const a = side * (.78 + .74 * Math.sin(Math.PI * phase));
    const radius = Math.max(this.distance, this.half[0] * 3.3) * (1.27 + extension * .5);
    this.externalEye.set(Math.sin(a) * radius, radius * .36, -Math.cos(a) * radius);
    this.externalEye.rotateByQuaternionToRef(this.gaze, this.externalEye);
    this.classicEye.copyFrom(camera.position);
    if (chase) Vector3.LerpToRef(this.classicEye, this.externalEye, blend, camera.position);
    else {
      this.exitEye.set(0, radius * .46, radius * .47);
      this.exitEye.rotateByQuaternionToRef(this.gaze, this.exitEye);
      const shoulder = .37;
      if (blend <= shoulder)
        Vector3.LerpToRef(this.classicEye, this.exitEye, ramp(blend / shoulder), camera.position);
      else Vector3.LerpToRef(this.exitEye, this.externalEye, ramp((blend - shoulder) / (1 - shoulder)), camera.position);
    }
    // Only the realized exterior camera composes the scene. A point just
    // ahead of the measured centre follows the turn, independent of bank.
    this.lookRay.set(0, this.half[1] * .12, Math.min(this.half[2] * .39, radius * .14));
    this.lookRay.rotateByQuaternionToRef(this.gaze, this.lookRay);
    this.lookRay.subtractInPlace(camera.position).normalize();
    this.shotUp.set(0, 1, 0).rotateByQuaternionToRef(this.gaze, this.shotUp);
    Vector3.CrossToRef(this.shotUp, this.lookRay, this.shotRight);
    if (this.shotRight.lengthSquared() > 1e-8) {
      this.shotRight.normalize();
      Vector3.CrossToRef(this.lookRay, this.shotRight, this.shotUp);
      // TargetCamera computes its target from local +Z, including in the
      // RightHanded world used by SpaceSim. Preserve that exact convention.
      Quaternion.FromLookDirectionRHToRef(this.lookRay, this.shotUp, this.shot);
      Quaternion.SlerpToRef(this.orientation, this.shot, ramp(blend), this.orientation);
    }
    camera.fov += (.91 - camera.fov) * blend;
    camera.minZ += (Math.max(.06, radius * .004) - camera.minZ) * blend;
  }
}
