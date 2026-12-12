import { rotateVector, type MotionQuat as Q, type MotionVec as V } from "@scenurgy/asset-sdk";
import {
  add,
  arc,
  axis,
  clamp,
  cross,
  dot,
  inverse,
  length,
  multiply,
  scale,
  sub,
  tangent,
  unit,
} from "./geometry";

/** A two-link chain, with rest offsets expressed in the common SDK bind frame.
 * No assumption of vertical limbs, symmetry or equal lengths is required. */
export interface Chain {
  /** Root to bend, metres. */
  upper: V;
  /** Bend to end, metres. */
  lower: V;
  /** Largest permitted change of direction in radians, in (0, π). */
  flex: number;
  /** Optional anatomical pole in bind axes. By default infer it from the rest bend. */
  bindPole?: V;
}

/** The two joint-space corrections can be applied without writing translations. */
export interface LinkSolution {
  /** Absolute root rotation. Convert to parent-relative with inverse(parent) first. */
  rotation: Q;
  /** Hinge correction *local* to the rotated upper link. */
  hinge: Q;
  /** Reach error in metres due to extension or flexion bounds. */
  residual: number;
}

/**
 * @param chain - Measured rest offsets and permitted flexion.
 * @param goal - Desired end minus root in world metres.
 * @param pole - Preferred direction from the root toward the bending joint in world axes.
 * @returns Closest radial reach with that pole. Degenerate bind bones are rejected.
 *
 * The intersection of two endpoint spheres is a circle. Its centre lies x
 * metres along the reach direction and its radius is h. Pick the point along
 * the projected pole, then transport the hinge plane as well as its first link.
 * Two independent shortest-arc rotations would leave an arbitrary elbow twist.
 */
export function solveLinks(chain: Chain, goal: V, pole: V): LinkSolution {
  const a = length(chain.upper),
    b = length(chain.lower);
  if (!(a > 0 && b > 0 && chain.flex > 0 && chain.flex < Math.PI))
    throw RangeError("Two nonzero links and a flexion in (0, π) are required");
  const direction = unit(goal, unit(add(chain.upper, chain.lower), [0, -1, 0]));
  // A zero-length request folds back along the rest axis. Limiting flexion
  // before division also excludes the ambiguous, completely folded equal pair.
  const reach = length(goal);
  const closest = Math.hypot(a - b, 2 * Math.sqrt(a * b) * Math.cos(chain.flex / 2));
  const d = clamp(reach, closest, a + b);
  const x = (d + ((a - b) * (a + b)) / d) / 2;
  const h = Math.sqrt(Math.max(0, (a - x) * (a + x)));
  const normal = unit(cross(pole, direction), tangent(direction));
  const elbow = add(scale(direction, x), scale(cross(direction, normal), h));
  const u = unit(chain.upper, [0, -1, 0]),
    v = unit(chain.lower, [0, -1, 0]);
  const upper = unit(elbow, direction);
  const lower = unit(sub(scale(direction, d), elbow), direction);
  // An articulated rig can have a carrying angle (slightly angled forearm)
  // or knock-kneed stance. Its anatomical bend axis takes precedence over an
  // ill-conditioned cross product of nearly parallel rest directions.
  const bind = unit(chain.bindPole ? cross(chain.bindPole, u) : cross(u, v), tangent(u));
  const swing = arc(u, upper);
  const transported = rotateVector(bind, swing);
  const twist = Math.atan2(dot(upper, cross(transported, normal)), dot(transported, normal));
  const rotation = multiply(axis(upper, twist), swing);
  // Express the distal goal in the new proximal basis, then correct the
  // *actual* second rest direction. This preserves both lengths exactly.
  const hinge = arc(v, rotateVector(lower, inverse(rotation)));
  return { rotation, hinge, residual: Math.abs(d - reach) };
}
