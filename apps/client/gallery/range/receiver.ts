import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { projectedBottom, type Bearing } from "./bearing";

/** @param seconds - Visible time. @returns Time-integral of unit velocity
 * with receiver friction. The exponential's semigroup property makes the
 * slide independent of the monitor refresh rate. */
export function glide(seconds: number) {
  return -Math.expm1(-seconds);
}

/** @param floor - The stage's horizontal support datum, not necessarily zero.
 * @param scale - Session reference length. @returns A small grounded-pose
 * integrator. The heavy surface survey is worker-side and revision-driven;
 * every frame here costs the same for a shoe or a long train. */
export function supportedMotion(floor: number, scale: number) {
  const rock = Vector3.Zero(),
    up = Vector3.Zero(),
    before = Vector3.Zero();
  const yaw = Quaternion.Identity(),
    inverse = Quaternion.Identity();
  let heading = 0;
  return {
    distance: 0,
    tick(
      dt: number,
      bearing: Bearing,
      velocity: Vector3,
      spin: Vector3,
      centre: Vector3,
      worldCentre: Vector3,
      orientation: Quaternion,
      translation: Vector3,
    ) {
      before.copyFrom(worldCentre);
      // Preserve tangential recoil and yaw, including after a later off-centre
      // hit. Only the receiver supplies friction; orbit remains ballistic.
      const d = glide(dt),
        drag = Math.exp(-dt);
      worldCentre.x += d * velocity.x;
      worldCentre.z += d * velocity.z;
      heading += d * spin.y;
      velocity.x *= drag;
      velocity.z *= drag;
      spin.y *= drag;

      // Small-angle critically damped rocking. Use the exact spring solution
      // per elapsed interval, rather than one arbitrary decay per frame. Bound
      // the cone even after repeated strikes so the support planes stay valid.
      const frequency = 5,
        decay = Math.exp(-frequency * dt);
      for (const axis of ["x", "z"] as const) {
        const rate = spin[axis] + frequency * rock[axis];
        rock[axis] = (rock[axis] + dt * rate) * decay;
        spin[axis] = (spin[axis] - frequency * dt * rate) * decay;
      }
      const angle = rock.length();
      if (angle > 0.02) rock.scaleInPlace(0.02 / angle);
      const resting =
        velocity.x ** 2 + velocity.z ** 2 < (scale * 1e-6) ** 2 &&
        spin.lengthSquared() < 1e-10 &&
        rock.lengthSquared() < 1e-12;
      if (resting) {
        rock.setAll(0);
        velocity.x = velocity.z = 0;
        spin.setAll(0);
      }
      Quaternion.RotationYawPitchRollToRef(0, rock.x, rock.z, orientation);
      Quaternion.RotationYawPitchRollToRef(heading, 0, 0, yaw);
      orientation.multiplyInPlace(yaw).normalize();
      orientation.conjugateToRef(inverse);
      Vector3.UpReadOnly.rotateByQuaternionToRef(inverse, up);

      // Project the *lowest indexed surface*, never the centre. When feet
      // disappear the next-lowest stock can drop to the same fixed datum.
      // A small upward kick may lift the subject, but it settles even if the
      // reviewer disables the separate optional pull on loose fragments.
      centre.rotateByQuaternionToRef(orientation, translation);
      const minimum = floor - projectedBottom(bearing, up) + translation.y;
      const pull = 0.4 * scale;
      worldCentre.y += dt * (velocity.y - 0.5 * pull * dt);
      velocity.y -= pull * dt;
      if (worldCentre.y <= minimum) {
        worldCentre.y = minimum;
        velocity.y = Math.max(0, velocity.y);
      }
      worldCentre.subtractToRef(translation, translation);
      this.distance = Vector3.Distance(before, worldCentre);
      return !resting || velocity.y !== 0 || worldCentre.y > minimum;
    },
  };
}
