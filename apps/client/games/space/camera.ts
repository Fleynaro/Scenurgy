import type { TargetCamera } from "@babylonjs/core/Cameras/targetCamera";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Vec3 } from "@scenurgy/contracts";
import type { SpacePose } from "./physics";

/** A local boom centred on the same box as flight physics. Orient in the
 * transported steering frame, never world-up or the independently rolled body.
 * The near eye belongs to the actual person, not a point above the hull. */
export class FlightCamera {
  private readonly orientation = Quaternion.Identity();
  private readonly gaze = Quaternion.Identity();
  private readonly scratch = Quaternion.Identity();
  private readonly body = Quaternion.Identity();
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
  ) {
    if (eye) this.eye = new Vector3(eye[0] - center[0], eye[1] - center[1], eye[2] - center[2]);
    this.distance = Math.max(half[0] * 2.8, half[1] * 3.6, half[2] * 3.45, 1.5);
    camera.rotationQuaternion = this.orientation;
    camera.updateUpVectorFromRotation = true;
    camera.maxZ = Math.max(50000, this.distance * 35);
  }
  get name() {
    return this.mode;
  }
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
   * origin even after a very long flight. @param dt - Presented seconds. */
  frame(pose: Pick<SpacePose, "rotation" | "speed" | "steering">, dt: number) {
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
    const inside = this.mode === "Cockpit" && this.eye;
    const chase = this.mode === "Chase";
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
        Math.max(this.distance, (3.25 * this.half[0]) / Math.max(0.25, aspect)) * this.zoomScale;
      this.mount.set(0, trailing * 0.133, -trailing);
      this.mount.rotateByQuaternionToRef(this.orientation, camera.position);
    } else {
      if (inside) this.mount.copyFrom(inside);
      else this.mount.set(0, 0, this.half[2] + camera.minZ * 2);
      // The pilot remains seated in the rolling cockpit; the head keeps the horizon.
      this.mount.rotateByQuaternionToRef(this.body, camera.position);
    }
  }
}
