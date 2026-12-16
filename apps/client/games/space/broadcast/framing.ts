import type { TargetCamera } from "@babylonjs/core/Cameras/targetCamera";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Hull } from "../fleet";
import type { SpacePose, Vec3 } from "../physics";
import type { FlightMount } from "../mount";
import type { Shot } from "./director";

/** The camera draws in exactly the same floating origin as the mounts.
 * Every actor is photographed, never repositioned. Wide and two-ship
 * shots fit oriented bounds rather than a fixed distance or model names. */
export class CameraRig {
  private readonly eye = Vector3.Zero();
  private readonly body = Quaternion.Identity();
  private readonly lens = Quaternion.Identity();
  private readonly inverse = Quaternion.Identity();
  private readonly p = Vector3.Zero();
  private readonly lo = Vector3.Zero();
  private readonly hi = Vector3.Zero();
  private glass: FlightMount["cabin"];

  constructor(
    private readonly camera: TargetCamera,
    private readonly ships: readonly Pick<Hull, "half" | "center">[],
    private readonly mounts: readonly Pick<FlightMount, "cabin" | "lod">[],
  ) {
    camera.rotationQuaternion = this.lens;
    camera.updateUpVectorFromRotation = true;
    camera.maxZ = Math.max(50000, camera.maxZ);
  }
  readonly cabin = (i: number) => this.mounts[i]?.lod === "near" && !!this.mounts[i]?.cabin;
  clear() {
    this.glass?.inside(false);
    this.glass = undefined;
  }

  /** @param shot - One continuous cut.
   * @param now - Fixed match time. @param poses - Display poses for this frame.
   * @param origin - Rebase after computing world-space framing. */
  frame(shot: Shot, now: number, poses: readonly SpacePose[], origin: Vec3) {
    const { subject, other, angle, sign } = shot;
    const { camera, lens, body, eye, p, lo, hi } = this;
    const t = Math.min(1, Math.max(0, (now - shot.at) / shot.duration));
    const drift = (t * t * (3 - 2 * t) - 0.5) * sign;
    const main = poses[subject],
      ship = this.ships[subject];
    const glass = angle === "Cockpit" ? this.mounts[subject]?.cabin : undefined;
    if (glass !== this.glass) {
      this.clear();
      glass?.inside(true);
      this.glass = glass;
    }
    if (main && ship) {
      const { x, y, z, w } = main.rotation;
      body.set(x, y, z, w);
      if (glass) {
        camera.fov = 1.26;
        camera.minZ = 0.032;
        lens.copyFrom(body);
        const [x, y, z] = glass.eye;
        eye.set(x - ship.center[0], y - ship.center[1], z - ship.center[2]);
        eye.rotateByQuaternionToRef(body, camera.position);
        camera.position.addInPlaceFromFloats(
          main.position.x - origin.x,
          main.position.y - origin.y,
          main.position.z - origin.z,
        );
        return;
      }
    }
    const wide = angle === "Fleet",
      pair = angle === "Exchange";
    if (wide || pair) {
      // Look slightly down over the horizon. A high oblique two-shot shows
      // the separation between crews even when both are at a similar depth.
      const yaw = pair ? 0.64 * sign + 0.32 * drift : 0.31 * sign + 0.26 * drift;
      Quaternion.RotationYawPitchRollToRef(
        yaw,
        pair ? 0.78 : 0.39 + 0.06 * drift,
        0.024 * sign,
        lens,
      );
    } else {
      // A body-relative dolly keeps the ship in frame through the turn.
      const hero = angle === "Capital";
      Quaternion.RotationYawPitchRollToRef(
        sign * (hero ? 1.12 : 0.3) + drift * (hero ? 0.63 : 0.35),
        hero ? 0.28 + 0.16 * drift : 0.17,
        0,
        lens,
      );
      body.multiplyToRef(lens, lens);
    }
    const aspect = Math.max(0.1, camera.getEngine().getAspectRatio(camera));
    camera.fov = wide ? 0.76 : pair ? 0.91 : angle === "Capital" ? 0.64 : 0.97;
    // The scoreboard occupies the top band. Fit the remaining aperture,
    // including portrait displays, rather than the entire canvas.
    const tangent = Math.tan(camera.fov * 0.5);
    const horizontal = tangent * aspect * 0.84,
      vertical = tangent * 0.67;
    lens.conjugateToRef(this.inverse);
    lo.setAll(Infinity);
    hi.setAll(-Infinity);
    for (const [i, pose] of poses.entries()) {
      if (!wide && i !== subject && i !== other) continue;
      const hull = this.ships[i];
      if (!hull || pose.disabled) continue;
      const q = pose.rotation;
      body.set(q.x, q.y, q.z, q.w);
      const [x, y, z] = hull.half;
      for (let corner = 0; corner < 8; corner++) {
        p.set(corner & 1 ? x : -x, corner & 2 ? y : -y, corner & 4 ? z : -z);
        p.rotateByQuaternionToRef(body, p);
        p.addInPlaceFromFloats(
          pose.position.x - origin.x,
          pose.position.y - origin.y,
          pose.position.z - origin.z,
        );
        p.rotateByQuaternionToRef(this.inverse, p);
        // A point at depth z permits eye x in [x-t(z-ez),x+t(z-ez)].
        // Intersect all such intervals in lens coordinates; using the
        // nearest z for every hull would make the rear fleet tiny.
        lo.x = Math.min(lo.x, p.x + horizontal * p.z);
        hi.x = Math.max(hi.x, p.x - horizontal * p.z);
        lo.y = Math.min(lo.y, p.y + vertical * p.z);
        hi.y = Math.max(hi.y, p.y - vertical * p.z);
        lo.z = Math.min(lo.z, p.z);
        hi.z = Math.max(hi.z, p.z);
      }
    }
    if (!Number.isFinite(lo.x)) {
      lo.setAll(-80);
      hi.setAll(80);
    }
    const distance = Math.max(
      1,
      (hi.z - lo.z) * 0.09,
      lo.z - (lo.x - hi.x) / (2 * horizontal),
      lo.z - (lo.y - hi.y) / (2 * vertical),
    );
    camera.minZ = Math.max(0.05, Math.min(4, distance * 0.002));
    eye.set((lo.x + hi.x) / 2, (lo.y + hi.y) / 2 + 0.035 * distance * tangent, lo.z - distance);
    eye.rotateByQuaternionToRef(lens, camera.position);
  }
}
