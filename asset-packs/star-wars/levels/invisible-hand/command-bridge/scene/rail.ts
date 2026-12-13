import {
  applyPose,
  composePoses,
  rotateVector,
  type AttachmentPort,
  type LocalPose,
} from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import type { BridgeFittingSite } from "./layout";

export const poseAt = (position: Vec3, yaw: number): LocalPose => ({
  position,
  rotation: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)],
});

export interface RailEnd {
  readonly pose: LocalPose;
  readonly contract: AttachmentPort["contract"];
  readonly version: number;
}

/** Locate a separate console along its neighbour's actual end face. Each
 * pair uses opposite half mitres. Align the seam datum first, then independently
 * verify the two resulting optical/physical mate directions at that seam. */
export function alignBridgeWing(
  bank: BridgeFittingSite,
  bankEnd: RailEnd,
  wingEnd: RailEnd,
  id: string,
  yaw: number,
): BridgeFittingSite {
  if (bankEnd.contract !== wingEnd.contract || bankEnd.version !== wingEnd.version) {
    throw RangeError("Incompatible console rail joint");
  }
  const a = composePoses(poseAt(bank.position, bank.yaw), bankEnd.pose);
  const b = poseAt([0, 0, 0], yaw);
  const delta = applyPose(wingEnd.pose.position, b);
  const at: Vec3 = [a.position[0] - delta[0], a.position[1] - delta[1], a.position[2] - delta[2]];
  const placed = composePoses(poseAt(at, yaw), wingEnd.pose);
  const u = rotateVector([0, 0, 1], a.rotation);
  const v = rotateVector([0, 0, 1], placed.rotation);
  if (
    Math.abs(at[1] - bank.position[1]) > 1e-5 ||
    Math.hypot(...placed.position.map((q, i) => q - (a.position[i] ?? NaN))) > 1e-5 ||
    u[0] * v[0] + u[1] * v[1] + u[2] * v[2] > -0.999
  ) {
    throw RangeError("Console wing does not seat on its bank");
  }
  return { id, position: at, yaw };
}
