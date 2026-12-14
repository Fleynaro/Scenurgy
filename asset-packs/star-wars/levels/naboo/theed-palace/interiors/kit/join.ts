import { rotateVector, validateLocalPose, type AttachmentPort } from "@scenurgy/asset-sdk";
import { key } from "../identity";
import type { Jig, PalaceKit } from "./stock";

/** Measured end faces are local +Z outwards. These structural seams are not
 * portals: the corridor SDK uses +X and the distinct levels:Passage contract. */
export interface PalaceJoin extends AttachmentPort {
  readonly width: number;
  readonly height: number;
}
export function stockEnd(
  k: PalaceKit,
  id: string,
  f: Jig,
  width: number,
  height: number,
  stairs = false,
): PalaceJoin {
  const end = {
    ...k.port(id, "palace", key(stairs ? "stairJoin" : "bayJoin"), f.at, f.yaw),
    width,
    height,
  };
  k.attachments.push(end);
  return end;
}
/** @param a - Exposed face. @param b - Proposed opposing face in the same
 * room frame. A matching contract name alone cannot repair a gap or roll. */
export function checkPalaceJoin(a: PalaceJoin, b: PalaceJoin) {
  const n = (p: PalaceJoin) => {
    validateLocalPose(p.pose, "/palace/interface");
    if (
      p.version !== 1 ||
      p.part !== "palace" ||
      !(p.width > 0 && p.height > 0 && p.tolerance > 0) ||
      ![p.width, p.height, p.tolerance].every(Number.isFinite) ||
      Math.abs(rotateVector([0, 1, 0], p.pose.rotation)[1] - 1) > 1e-8
    )
      throw RangeError("Invalid palace face");
    return rotateVector([0, 0, 1], p.pose.rotation);
  };
  const A = n(a),
    B = n(b),
    x = a.pose.position,
    y = b.pose.position,
    t = Math.min(0.0001, a.tolerance, b.tolerance);
  if (
    a.contract !== b.contract ||
    (a.contract !== key("bayJoin") && a.contract !== key("stairJoin")) ||
    Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) > t ||
    Math.abs(a.width - b.width) > t ||
    Math.abs(a.height - b.height) > t ||
    Math.hypot(A[0] + B[0], A[1] + B[1], A[2] + B[2]) > 1e-5
  )
    throw RangeError("Incompatible palace seam");
}
