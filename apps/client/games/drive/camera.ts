import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { TargetCamera } from "@babylonjs/core/Cameras/targetCamera";
import type { DriveGround, GroundBlock } from "./contact";
import type { DrivePose, DriveRig } from "./physics-contract";
import type { Vec2 } from "@scenurgy/contracts";

const modes = ["Chase", "Hood", "Overhead"] as const;

/** A short swept camera boom, clipped in the same coordinates as the
 * wheels. No per-frame Babylon triangle picks across the whole city. */
export class DriveCamera {
  private readonly target = new Vector3();
  private range = 0;
  private mode: 0 | 1 | 2 = 0;
  private x = 0;
  private y = 0;
  private z = 0;
  private dx = 0;
  private dy = 0;
  private dz = 0;
  private limit = 1;
  private kick = 0;
  constructor(
    private readonly camera: TargetCamera,
    private readonly rig: Pick<DriveRig, "height" | "halfWidth" | "halfLength">,
  ) {}
  get name() {
    return modes[this.mode];
  }
  cycle() {
    this.mode = this.mode === 0 ? 1 : this.mode === 1 ? 2 : 0;
    this.reset();
  }
  reset() {
    this.range = 0;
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
    p: Pick<DrivePose, "x" | "y" | "z" | "pitch" | "yaw" | "speed">,
    origin: Vec2,
    terrain: DriveGround,
    dt: number,
  ) {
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
    camera.fov = hood ? 1.14 : high ? 0.83 : 0.94;
    if (hood) {
      // Stay ahead of roof furniture and inside neither glass nor crew.
      camera.position.set(
        localX + fwX * l * 0.76,
        p.y + h * 0.97 + 0.15 - l * 0.76 * Math.sin(p.pitch) + this.kick,
        localZ + fwZ * l * 0.76,
      );
      this.target
        .copyFrom(camera.position)
        .addInPlaceFromFloats(fwX * 12, -1.5 - 12 * Math.sin(p.pitch), fwZ * 12);
    } else {
      this.x = p.x;
      this.y = p.y + h * 0.88;
      this.z = p.z;
      const back = high ? carSpan * 1.55 : carSpan * 3.12 + Math.min(2, Math.abs(p.speed) * 0.048);
      this.dx = -fwX * back;
      this.dz = -fwZ * back;
      this.dy = high ? carSpan * 6.4 : h * 0.8 + carSpan * 0.53;
      this.limit = 1;
      terrain.nearby(this.x, this.z, back + 0.25, this.visit);
      // Contract instantly, expand gradually. At a very tight wall use
      // a higher eye directly above the vehicle, not a view inside its cabin.
      this.range = this.range === 0 ? this.limit : Math.min(this.limit, this.range + dt * 1.8);
      const reach = Math.max(0, this.range - 0.012);
      const ground = terrain.sample(p.x + this.dx * reach, p.z + this.dz * reach, p.y);
      const y = this.y + this.dy * reach + this.kick;
      camera.position.set(
        localX + this.dx * reach,
        Math.max(y, p.y + h + 0.68, (ground?.y ?? -Infinity) + 0.45),
        localZ + this.dz * reach,
      );
      const look = high ? carSpan * 0.92 : carSpan * 0.28;
      this.target.set(localX + fwX * look, p.y + h * 0.58, localZ + fwZ * look);
    }
    camera.setTarget(this.target);
  }
}
