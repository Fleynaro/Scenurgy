import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";
import type { Vec3 } from "@scenurgy/contracts";
import type { BodyResponse } from "./balance";
import type { FlightHost } from "./host";
import { supportedMotion } from "./receiver";

/** @param value - A scene-space rate. @param limit - Session safety cap.
 * Scale, don't clamp axes independently: changing the viewing direction
 * must not change the drift speed after many contacts. */
function bound(value: Vector3, limit: number) {
  const n = value.length();
  if (n > limit) value.scaleInPlace(limit / n);
}

/** @param v - Babylon vector. @returns Independent worker-safe coordinates. */
export const tuple = (v: Vector3): Vec3 => [v.x, v.y, v.z];

// The scratch quaternion is overwritten before each synchronous multiply.
// It never escapes into a node or allocates per chip per frame.
const turn = Quaternion.Identity();

/** @param orientation - Current world orientation, advanced in place.
 * @param spin - World angular velocity. @param dt - Visible seconds.
 * Pre-multiplication is essential: a previously rotated part still spins
 * about the release axis in the scene, not its changing local axes. */
export function rotate(orientation: Quaternion, spin: Vector3, dt: number) {
  const speed = spin.length();
  if (!speed || !dt) return;
  const half = speed * dt * 0.5,
    k = Math.sin(half) / speed;
  turn.set(k * spin.x, k * spin.y, k * spin.z, Math.cos(half));
  turn.multiplyToRef(orientation, orientation).normalize();
}

/** @param host - Lease on the installed foreground, excluding sky geometry.
 * @param scale - Reference length in body coordinates.
 * @returns One rigid pose for *all* remaining material batches. The worker
 * keeps picking and editing local triangles; no rotated vertex uploads. */
export function movingBody(host: Pick<FlightHost, "scene" | "stock" | "supportY">, scale: number) {
  const node = new TransformNode("Flight · surviving stock", host.scene);
  const rotation = Quaternion.Identity();
  node.rotationQuaternion = rotation;
  const originals = host.stock();
  for (const mesh of originals) mesh.parent = node;
  const velocity = Vector3.Zero(),
    spin = Vector3.Zero(),
    centre = Vector3.Zero(),
    worldCentre = Vector3.Zero(),
    offset = Vector3.Zero();
  const slide = host.supportY === undefined ? undefined : supportedMotion(host.supportY, scale);
  let bearing: BodyResponse["bearing"];
  let travel = 0,
    moving = false;

  /** @param value - Body vector, without translation. @returns Scene vector. */
  function worldVector(value: Vec3) {
    const v = new Vector3(...value);
    return v.rotateByQuaternionToRef(rotation, v);
  }
  /** @param point - Body point, including model origin. @returns Scene point. */
  function worldPoint(point: Vec3) {
    return worldVector(point).addInPlace(node.position);
  }
  /** @param at - Scene point. @returns Current velocity at this point, before
   * the next impulse. The pivot of the surviving stock can change on a cut. */
  function velocityAt(at: Vector3) {
    return Vector3.Cross(spin, at.subtract(worldCentre)).addInPlace(velocity);
  }
  return {
    node,
    worldPoint,
    worldVector,
    get moving() {
      return moving;
    },
    get travel() {
      return travel;
    },
    /** @param origin - Camera ray start. @param direction - Scene ray vector.
     * @returns A pick in the *displayed* body frame at the instant of input.
     * Inverse rotation is the conjugate because no scale is ever applied. */
    ray(origin: Vec3, direction: Vec3) {
      if (!travel && !moving && !bearing) return { origin, direction };
      const inverse = rotation.conjugate();
      const start = new Vector3(...origin).subtractInPlace(node.position);
      const axis = new Vector3(...direction);
      return {
        origin: tuple(start.rotateByQuaternionToRef(inverse, start)),
        direction: tuple(axis.rotateByQuaternionToRef(inverse, axis)),
      };
    },
    /** @param camera - Freshly fitted inspection camera. Refit on demand, not
     * every paint; auto-following would disguise the motion being inspected. */
    refit(camera: ArcRotateCamera) {
      if (!travel && !moving && !bearing) return;
      const eye = worldPoint(tuple(camera.position));
      camera.setTarget(worldPoint(tuple(camera.target)));
      camera.setPosition(eye);
      camera.rebuildAnglesAndRadius();
      camera.getViewMatrix(true);
    },
    /** @param pivot - Unparented released mesh or group.
     * @param position - Release point in the model.
     * @param linear - Model-relative departure speed; replaced with world rate.
     * @param angular - Model-relative spin; replaced with world rate.
     * Sample before reacting to this cut. A later hit cannot tow old debris. */
    release(pivot: TransformNode, position: Vec3, linear: Vector3, angular: Vector3) {
      pivot.position.copyFrom(worldPoint(position));
      pivot.rotationQuaternion ??= Quaternion.Identity();
      pivot.rotationQuaternion.copyFrom(rotation);
      linear.rotateByQuaternionToRef(rotation, linear).addInPlace(velocityAt(pivot.position));
      angular.rotateByQuaternionToRef(rotation, angular).addInPlace(spin);
    },
    /** @param change - Worker response in the untransformed local frame.
     * Changing centre must not jump the displayed mesh or erase its motion. */
    react(change: BodyResponse) {
      const next = worldPoint(change.centre);
      velocity.copyFrom(velocityAt(next)).addInPlace(worldVector(change.velocity));
      spin.addInPlace(worldVector(change.spin));
      bound(velocity, 0.028 * scale);
      bound(spin, 0.095);
      centre.set(...change.centre);
      worldCentre.copyFrom(next);
      bearing = slide ? change.bearing : undefined;
      moving = !!bearing || velocity.lengthSquared() > 0 || spin.lengthSquared() > 0;
    },
    /** @param dt - Visible seconds only. No damping or force tied to FPS.
     * Poses are T + R·x; choose T so the new centre follows a straight path
     * even when the coordinate origin lies well outside the remaining hull. */
    tick(dt: number) {
      if (!moving || dt <= 0) return;
      if (slide && bearing) {
        moving = slide.tick(
          dt,
          bearing,
          velocity,
          spin,
          centre,
          worldCentre,
          rotation,
          node.position,
        );
        travel += slide.distance;
        return;
      }
      travel += velocity.length() * dt;
      velocity.scaleAndAddToRef(dt, worldCentre);
      rotate(rotation, spin, dt);
      centre.rotateByQuaternionToRef(rotation, offset);
      worldCentre.subtractToRef(offset, node.position);
    },
    /** The original projection is owned by the viewer, not the flight lease. */
    dispose() {
      for (const mesh of originals) if (mesh.parent === node) mesh.parent = null;
      node.dispose(true, false);
    },
  };
}

export type MovingBody = ReturnType<typeof movingBody>;
