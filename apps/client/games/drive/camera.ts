import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { TargetCamera } from "@babylonjs/core/Cameras/targetCamera";
import type { DriveGround, GroundBlock } from "./contact";
import type { DrivePose, DriveRig } from "./physics-contract";
import type { Vec2 } from "@scenurgy/contracts";

const modes = ["Chase", "Hood", "Overhead", "Cockpit"] as const;

/** A short swept camera boom, clipped in the same coordinates as the
 * wheels. No per-frame Babylon triangle picks across the whole city. */
export class DriveCamera {
  private readonly target = new Vector3();
  private range = 0;
  private mode: 0 | 1 | 2 | 3 = 0;
  private readonly eye?: Vector3;
  private readonly chassis = Quaternion.Identity();
  private readonly gaze = Quaternion.Identity();
  private readonly orientation = Quaternion.Identity();
  private readonly outsideNear: number;
  private readonly outsideRotation: Quaternion;
  private x = 0;
  private y = 0;
  private z = 0;
  private dx = 0;
  private dy = 0;
  private dz = 0;
  private limit = 1;
  private kick = 0;
  private readonly presented = [0, 0, 1];
  private bearing = 0;
  private tilt = 0;
  private magnification = 1;
  private dragging = false;
  private delay = 0;
  /** @param active - Delay the automatic return until release. */
  hold(active: boolean) {
    this.dragging = active;
    this.delay = 1.25;
  }
  /** @param dx - Horizontal drag in canvas widths.
   * @param dy - Vertical drag in canvas heights. Right-handed view:
   * a drag to the right looks toward -X when the car faces +Z.
   * Keep the short angular path across the seam behind the car. */
  turn(dx: number, dy: number) {
    const angle = this.bearing - dx * 2 * Math.PI;
    this.bearing =
      this.mode === 3
        ? Math.max(-1.68, Math.min(1.68, angle))
        : this.mode === 1
          ? Math.max(-1.42, Math.min(1.42, angle))
          : Math.atan2(Math.sin(angle), Math.cos(angle));
    const low = this.mode === 3 ? -1.22 : this.mode === 1 ? -0.8 : this.mode === 2 ? -1.2 : -0.43;
    const high = this.mode === 3 ? 0.85 : this.mode === 1 ? 0.62 : this.mode === 2 ? 0.17 : 1.09;
    this.tilt = Math.max(low, Math.min(high, this.tilt + dy * 2.3));
    this.delay = 1.25;
  }
  /** @param delta - Log-distance change; positive moves out. */
  zoom(delta: number) {
    this.magnification = Math.max(0.61, Math.min(1.86, this.magnification * Math.exp(delta)));
    this.delay = 1.25;
  }
  /** Signed orbit, pitch and requested distance scale for the host's
   * low-rate diagnostic readout, independent of wall shortening. */
  get view() {
    return this.presented.map((v) => v.toFixed(4)).join(",");
  }
  constructor(
    private readonly camera: TargetCamera,
    private readonly rig: Pick<DriveRig, "height" | "halfWidth" | "halfLength">,
    eye?: readonly [number, number, number],
  ) {
    this.outsideNear = camera.minZ;
    this.outsideRotation = camera.rotationQuaternion;
    if (eye?.every(Number.isFinite)) this.eye = Vector3.FromArray(eye);
  }
  heading(base: number) {
    return base + this.bearing;
  }
  chase() {
    this.mode = 0;
    this.camera.minZ = this.outsideNear;
    this.camera.rotationQuaternion = this.outsideRotation;
    this.camera.updateUpVectorFromRotation = false;
    this.camera.upVector.set(0, 1, 0);
    this.reset();
  }
  get name() {
    return modes[this.mode];
  }
  cycle() {
    this.mode =
      this.mode === 0 ? (this.eye ? 3 : 1) : this.mode === 3 ? 1 : this.mode === 1 ? 2 : 0;
    const inside = this.mode === 3;
    this.camera.minZ = inside ? 0.026 : this.outsideNear;
    this.camera.rotationQuaternion = inside ? this.orientation : this.outsideRotation;
    this.camera.updateUpVectorFromRotation = inside;
    this.camera.upVector.set(0, 1, 0);
    this.reset();
  }
  reset() {
    this.range = 0;
    this.delay = this.bearing = this.tilt = 0;
    this.magnification = 1;
    this.dragging = false;
    this.kick = 0;
  }
  /** @param speed - Existing solver cue. Cosmetic damped lift only. */
  bump(speed: number) {
    this.kick = Math.max(this.kick, Math.min(0.115, speed * 0.007));
  }

  /** Slab intersection in the block's local frame, including its true
   * vertical interval so the camera can see over low street furniture. */
  private readonly visit = (b: GroundBlock) => {
    const c = Math.cos(b.yaw),
      s = Math.sin(b.yaw),
      x = this.x - b.x,
      z = this.z - b.z;
    let start = 0,
      end = this.limit;
    const cut = (origin: number, dir: number, lo: number, hi: number) => {
      if (Math.abs(dir) < 1e-8) return origin >= lo && origin <= hi;
      const a = (lo - origin) / dir,
        b = (hi - origin) / dir;
      start = Math.max(start, Math.min(a, b));
      end = Math.min(end, Math.max(a, b));
      return start < end;
    };
    const w = b.halfWidth + 0.15,
      l = b.halfLength + 0.15;
    if (
      cut(this.y, this.dy, b.yMin - 0.12, b.yMax + 0.12) &&
      cut(x * c - z * s, this.dx * c - this.dz * s, -w, w) &&
      cut(x * s + z * c, this.dx * s + this.dz * c, -l, l)
    )
      this.limit = start;
  };

  /** @param p - Interpolated global pose, before floating origin reduction.
   * @param origin - The actual visible lease, never the requested next page.
   * @param terrain - Only active contacts may hide a boom. @param dt - Visual delta. */
  frame(
    p: Pick<DrivePose, "x" | "y" | "z" | "pitch" | "yaw" | "speed"> &
      Partial<Pick<DrivePose, "roll">>,
    origin: Vec2,
    terrain: DriveGround,
    dt: number,
  ) {
    // Inspect a parked car indefinitely. During travel, ease into the
    // forward view after a short grace period; never pull against a drag.
    if (!this.dragging && Math.abs(p.speed) > 1) {
      const t = Math.max(0, dt - this.delay);
      this.delay = Math.max(0, this.delay - dt);
      const gain = Math.exp(-t * 3.8);
      this.bearing *= gain;
      this.tilt *= gain;
    }
    const angle = p.yaw + this.bearing,
      viewX = Math.sin(angle),
      viewZ = Math.cos(angle);
    const { halfLength: l, halfWidth: w, height: h } = this.rig;
    const carSpan = Math.max(l, w, 1.35),
      fwX = Math.sin(p.yaw),
      fwZ = Math.cos(p.yaw);
    const hood = this.mode === 1,
      high = this.mode === 2;
    const { camera } = this;
    this.kick *= Math.exp(-dt * 9);
    const localX = p.x - origin[0],
      localZ = p.z - origin[1];
    camera.fov = hood ? Math.min(1.45, 1.14 * this.magnification) : high ? 0.83 : 0.94;
    if (this.mode === 3 && this.eye) {
      // Both eye offset and gaze are local to the vehicle. Banking and
      // rebasing therefore cannot move the wheel relative to the viewer.
      Quaternion.RotationYawPitchRollToRef(p.yaw, p.pitch, p.roll ?? 0, this.chassis);
      this.eye.rotateByQuaternionToRef(this.chassis, camera.position);
      camera.position.addInPlaceFromFloats(localX, p.y, localZ);
      Quaternion.RotationYawPitchRollToRef(this.bearing, 0.34 + this.tilt, 0, this.gaze);
      this.chassis.multiplyToRef(this.gaze, this.orientation);
      camera.fov = Math.min(1.86, Math.PI * 0.5 * this.magnification);
    } else if (hood) {
      // Stay ahead of roof furniture and inside neither glass nor crew.
      camera.position.set(
        localX + fwX * l * 0.76,
        p.y + h * 0.97 + 0.15 - l * 0.76 * Math.sin(p.pitch) + this.kick,
        localZ + fwZ * l * 0.76,
      );
      this.target
        .copyFrom(camera.position)
        .addInPlaceFromFloats(
          viewX * 12,
          -12 * Math.tan(Math.max(-1.25, Math.min(1.25, 0.124 + p.pitch + this.tilt))),
          viewZ * 12,
        );
    } else {
      this.x = p.x;
      this.y = p.y + h * 0.88;
      this.z = p.z;
      const base = high ? carSpan * 1.55 : carSpan * 3.12 + Math.min(2, Math.abs(p.speed) * 0.048),
        lift = high ? carSpan * 6.4 : h * 0.8 + carSpan * 0.53,
        distance = Math.hypot(base, lift) * this.magnification,
        elevation = Math.max(-0.075, Math.min(1.5, Math.atan2(lift, base) + this.tilt)),
        back = distance * Math.cos(elevation);
      this.dx = -viewX * back;
      this.dz = -viewZ * back;
      this.dy = distance * Math.sin(elevation);
      this.limit = 1;
      terrain.nearby(this.x, this.z, back + 0.25, this.visit);
      // Contract instantly, expand gradually. At a very tight wall use
      // a higher eye directly above the vehicle, not a view inside its cabin.
      this.range = this.range === 0 ? this.limit : Math.min(this.limit, this.range + dt * 1.8);
      const reach = Math.max(0, this.range - 0.012);
      // A shallow orbit may cross a ridge even when the endpoint is clear.
      // Check a bounded number of local samples, not every mesh in the world.
      // Keep a low eye available for side views; lift above the roof only
      // when close enough to the rotated vehicle to risk entering it.
      let y = this.y + this.dy * reach + this.kick;
      const steps = Math.max(1, Math.min(8, Math.ceil((back * reach) / 1.5)));
      for (let i = 1; i <= steps; i++) {
        const u = i / steps,
          r = reach * u;
        const floor = terrain.sample(p.x + this.dx * r, p.z + this.dz * r, this.y + this.dy * r);
        if (floor) y = Math.max(y, this.y + (floor.y + 0.45 - this.y) / u);
      }
      const roof = Math.min(1, Math.max(0, (Math.hypot(l, w) + 1 - back * reach) / 0.9));
      camera.position.set(
        localX + this.dx * reach,
        Math.max(y, p.y + 0.56 + (h + 0.12) * roof),
        localZ + this.dz * reach,
      );
      const look = high ? carSpan * 0.92 : carSpan * 0.28;
      this.target.set(localX + viewX * look, p.y + h * 0.58, localZ + viewZ * look);
    }
    if (this.mode !== 3) camera.setTarget(this.target);
    // Input can run ahead of a saturated renderer. Publish the submitted
    // viewpoint, not a pointer command which has never reached Babylon.
    this.presented[0] = this.bearing;
    this.presented[1] = this.tilt;
    this.presented[2] = this.magnification;
  }
}
