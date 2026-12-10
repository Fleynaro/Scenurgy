import type { Vec3 } from "@scenurgy/contracts";
import type { LocalPose } from "./construction";

/**
 * Rotate a right-handed vector by the proper rotation from one local frame
 * to its parent. With q=(u,w), expanding q v conjugate(q) gives
 * v + 2w(u × v) + 2u × (u × v).
 * @param value - Direction or metres in source-frame XYZ order.
 * @param rotation - Already checked unit quaternion in XYZW order.
 * @returns The rotated vector in the parent basis with its original units.
 */
export function rotateVector([x, y, z]: Vec3, [qx, qy, qz, w]: LocalPose["rotation"]): Vec3 {
  const tx = 2 * (qy * z - qz * y);
  const ty = 2 * (qz * x - qx * z);
  const tz = 2 * (qx * y - qy * x);
  return [
    x + w * tx + qy * tz - qz * ty,
    y + w * ty + qz * tx - qx * tz,
    z + w * tz + qx * ty - qy * tx,
  ];
}

/**
 * Transform a position, including the distance between the frame origins.
 * @param point - Position in metres relative to the child origin.
 * @param pose - Proper child-to-parent transform with translation in parent axes.
 * @returns Equivalent XYZ position in the parent frame, in metres.
 */
export function applyPose(point: Vec3, pose: LocalPose): Vec3 {
  const [x, y, z] = rotateVector(point, pose.rotation);
  return [x + pose.position[0], y + pose.position[1], z + pose.position[2]];
}

/**
 * Join two rigid transforms in parent-to-child hierarchy order. Applying
 * the child translation in the parent's basis correctly places off-axis
 * attachments. Hamilton multiplication applies the child orientation first.
 * @param parent - Transform from the parent frame to the reference frame.
 * @param child - Transform from the child frame to its parent.
 * @returns Child pose expressed directly in the reference frame.
 */
export function composePoses(parent: LocalPose, child: LocalPose): LocalPose {
  const [ax, ay, az, aw] = parent.rotation;
  const [bx, by, bz, bw] = child.rotation;
  return {
    position: applyPose(child.position, parent),
    rotation: [
      aw * bx + ax * bw + ay * bz - az * by,
      aw * by - ax * bz + ay * bw + az * bx,
      aw * bz + ax * by - ay * bx + az * bw,
      aw * bw - ax * bx - ay * by - az * bz,
    ],
  };
}
