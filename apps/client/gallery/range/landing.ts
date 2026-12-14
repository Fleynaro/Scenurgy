import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode";

// Scratch only; a landing probe is synchronous. Shared across the whole pool.
const inverse = Quaternion.Identity(),
  up = Vector3.Zero();

/** @param level - Contact height in the common scene.
 * @param meshes - One chip, or the actual batch children of a released pivot.
 * @returns A compact floor guard. The local support direction changes while
 * tumbling, so a fixed world-space radius alone would make flat trim hover. */
export function landing(level: number | undefined, meshes: readonly Mesh[]) {
  if (level === undefined) return;
  let low = Infinity;
  return {
    settled: false,
    project(node: TransformNode, velocity: Vector3, spin: Vector3) {
      if (low === Infinity) {
        if (node.rotationQuaternion) node.rotationQuaternion.conjugateToRef(inverse);
        else
          Quaternion.RotationYawPitchRollToRef(
            node.rotation.y,
            node.rotation.x,
            node.rotation.z,
            inverse,
          ).conjugateInPlace();
        Vector3.UpReadOnly.rotateByQuaternionToRef(inverse, up);
        // AABB support is just a broad phase. Stop tumbling on entry into
        // this envelope, then measure the actual low point once. A group
        // stays rigid: all materials share the same correction at its pivot.
        let near = false;
        for (const mesh of meshes) {
          const { minimum: a, maximum: b } = mesh.getBoundingInfo().boundingBox;
          const estimate =
            up.x * (up.x < 0 ? b.x : a.x) +
            up.y * (up.y < 0 ? b.y : a.y) +
            up.z * (up.z < 0 ? b.z : a.z);
          if (node.position.y + node.scaling.y * estimate <= level) {
            near = true;
            break;
          }
        }
        if (!near) return;
        for (const mesh of meshes) {
          const p = mesh.getVerticesData("position"),
            ids = mesh.getIndices();
          if (!p || !ids) continue;
          for (let i = 0; i < ids.length; i++) {
            const j = 3 * Number(ids[i]);
            low = Math.min(
              low,
              up.x * Number(p[j]) + up.y * Number(p[j + 1]) + up.z * Number(p[j + 2]),
            );
          }
        }
        if (!Number.isFinite(low)) return;
        // Remaining world yaw cannot change the local direction of up.
        spin.x = spin.z = 0;
      }
      const y = level - node.scaling.y * low;
      if (node.position.y <= y || this.settled) {
        node.position.y = y;
        velocity.y = Math.max(0, velocity.y);
        this.settled = velocity.y === 0;
      }
    },
  };
}

export type Landing = ReturnType<typeof landing>;
