import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { TargetCamera } from "@babylonjs/core/Cameras/targetCamera";
import type { DriveGround, GroundBlock } from "./contact";
import type { DrivePose, DriveRig } from "./physics-contract";
import type { Vec2 } from "@scenurgy/contracts";

const modes = ["Chase", "Hood", "Overhead", "Cockpit"] as const;
// Stay just off the world-up singularity: looking along a vertical ray
// otherwise loses the yaw needed to walk or orbit without a 180° flip.
const pitchLimit = (88 * Math.PI) / 180;

/** A short swept camera boom, clipped in the same coordinates as the
 * wheels. No per-frame Babylon triangle picks across the whole city. */
export class DriveCamera {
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
    // Clamp the resulting sight line, not the input offset: the same
    // motion starts at different angles on foot, in a truck or overhead.
    this.tilt += dy * 2.3;
    this.delay = 1.25;
  }
  /** @param rest - Neutral depression in radians, positive towards the ground.
   * @returns The requested pitch, local to the chassis only in Cockpit.
   * Discard excess motion at the pole so a single reverse pixel works. */
  private pitch(rest: number) {
    this.tilt = Math.max(-pitchLimit - rest, Math.min(pitchLimit - rest, this.tilt));
    return rest + this.tilt;
  }

  /** @param yaw - Planar heading in radians, +Z towards +X.
   * @param pitch - Down-positive inclination. Set angles directly: at a
   * side view Babylon setTarget can nudge a collision-tested camera along Z
   * when the target has the same Z, skewing nearly vertical rays. */
  private look(yaw: number, pitch: number) {
    // TargetCamera declares a non-null quaternion but defaults to Euler
    // rotation until a caller such as Cockpit actually supplies one.
    const rotation = this.camera.rotationQuaternion;
    if (rotation instanceof Quaternion)
      Quaternion.RotationYawPitchRollToRef(yaw, pitch, 0, rotation);
    else this.camera.rotation.set(pitch, yaw, 0);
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
      Quaternion.RotationYawPitchRollToRef(this.bearing, this.pitch(0.34), 0, this.gaze);
      this.chassis.multiplyToRef(this.gaze, this.orientation);
      camera.fov = Math.min(1.86, Math.PI * 0.5 * this.magnification);
    } else if (hood) {
      // Stay ahead of roof furniture and inside neither glass nor crew.
      camera.position.set(
        localX + fwX * l * 0.76,
        p.y + h * 0.97 + 0.15 - l * 0.76 * Math.sin(p.pitch) + this.kick,
        localZ + fwZ * l * 0.76,
      );
      this.look(angle, this.pitch(Math.max(-pitchLimit, Math.min(pitchLimit, 0.124 + p.pitch))));
    } else {
      this.x = p.x;
      this.y = p.y + h * 0.88;
      this.z = p.z;
      const base = high ? carSpan * 1.55 : carSpan * 3.12 + Math.min(2, Math.abs(p.speed) * 0.048),
        lift = high ? carSpan * 6.4 : h * 0.8 + carSpan * 0.53,
        distance = Math.hypot(base, lift) * this.magnification,
        rest = Math.atan2(lift, base),
        pitch = this.pitch(rest),
        // The boom may only dip slightly below the pivot. The gaze keeps
        // rotating even when the eye must stay above the street or a roof.
        elevation = Math.max(-0.075, pitch),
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
      // At rest retain the exact lead point, even with a shortened arm.
      // Fade only its framing correction as we turn towards either pole;
      // a nearby wall must not force a skyward gaze back onto the car.
      const lead = high ? carSpan * 0.92 : carSpan * 0.28,
        centered = Math.atan2(camera.position.y - (p.y + h * 0.58), back * reach + lead),
        travel = Math.abs(this.tilt) / (pitchLimit - Math.sign(this.tilt) * rest);
      this.look(angle, pitch + (centered - elevation) * (1 - travel));
    }
    // Input can run ahead of a saturated renderer. Publish the submitted
    // viewpoint, not a pointer command which has never reached Babylon.
    this.presented[0] = this.bearing;
    this.presented[1] = this.tilt;
    this.presented[2] = this.magnification;
  }
}
