import type { MotionQuat as Q, MotionVec as V } from "@scenurgy/asset-sdk";
import { axis, ease, inverse, multiply, rest, unit } from "./geometry";
import type { Skeleton } from "./skeleton";

/** @param q - Local XYZW rotation. @param n - Unit bind axis.
 * @returns Signed axial component on the shortest arc. Projecting the
 * quaternion's vector part onto n isolates twist. A perpendicular half-turn
 * has no defined twist, so retain the neutral component at that singularity. */
export function twist(q: Q, n: V) {
  const s = q[0] * n[0] + q[1] * n[1] + q[2] * n[2];
  if (Math.abs(s) + Math.abs(q[3]) < 1e-9) return 0;
  const sign = q[3] < 0 ? -1 : 1;
  const theta = 2 * Math.atan2(sign * s, sign * q[3]);
  // At a half-turn the two shortest paths exchange sign. The auxiliary
  // distribution is optional, so fade that redistribution to zero *before*
  // the ambiguity instead of flipping the entire shaft in one frame.
  return theta * ease((Math.PI - Math.abs(theta)) / 1.25) * ease(Math.hypot(s, q[3]) / 0.25);
}

/** @param body - Solved hierarchy before its final FK traversal.
 * Split wrist pronation around the measured elbow-to-wrist axis. Multiplying
 * the forearm on the right by T and the hand on the left by T^-1 leaves
 * their product unchanged. T also fixes the distal offset, so a locked wrist
 * does not translate. A skin-only leaf cancels half the shaft twist at its
 * midpoint. Optional auxiliary joints can be omitted on compatible rigs. */
export function distributeTwist(body: Skeleton) {
  for (const side of ["left", "right"] as const) {
    const hand = body.byId.get(side + "Hand");
    if (
      hand?.parent?.role === "Forearm" &&
      hand.local !== rest &&
      !hand.lock &&
      !hand.parent.lock
    ) {
      const n = unit(hand.offset, [0, -1, 0]);
      // Reserve up to ~80° per side for pronation and supination. Reusing
      // the same axis on both sides avoids a bind-pose Euler approximation.
      const spin = axis(n, 1.4 * Math.tanh(twist(hand.local, n) / 1.4));
      hand.parent.local = multiply(hand.parent.local, spin);
      hand.local = multiply(inverse(spin), hand.local);
    }
    for (const role of ["UpperArm", "Forearm", "Thigh", "Shin"]) {
      const leaf = body.byId.get(side + role + "Roll");
      if (!leaf?.parent || leaf.local !== rest) continue;
      const n = unit(leaf.offset, [0, -1, 0]);
      const angle = twist(leaf.parent.local, n);
      if (Math.abs(angle) > 1e-8) leaf.local = axis(n, -0.5 * angle);
    }
  }
}
