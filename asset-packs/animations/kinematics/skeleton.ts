import {
  applyPose,
  type AssetRig,
  type LocalPose,
  type MotionDiagnostic,
  type MotionProgram,
  type MotionQuat as Q,
  type MotionVec as V,
  type RigJoint,
} from "@scenurgy/asset-sdk";
import {
  add,
  clamp,
  euler,
  inverse,
  localAngles,
  mix,
  multiply,
  rest,
  scale,
  slerp,
  sub,
  zero,
} from "./geometry";
import type { Control } from "./input";

/** Radian bounds and approximate capsule radii shared with the inspector. */
type Limit = NonNullable<MotionProgram["joints"]>[number];

/** Each row holds minimum and maximum local XYZ radians, capsule radius in
 * metres at 1.76 m stature and approximate link mass in relative units.
 * These are animation priors for an adult rig, not clinical constraints.
 * Allow modest lateral deviation at hinges for the bind carrying angle.
 * Overall bend of a solved chain is constrained separately in sphere space. */
const anatomy = new Map<string, readonly [V, V, number, number]>([
  ["hips", [[-Math.PI, -Math.PI, -Math.PI], [Math.PI, Math.PI, Math.PI], 0.096, 16]],
  ["spine", [[-0.46, -0.61, -0.53], [0.92, 0.61, 0.53], 0.095, 12]],
  ["lumbar", [[-0.32, -0.4, -0.35], [0.52, 0.4, 0.35], 0.1, 5]],
  ["chest", [[-0.52, -0.68, -0.48], [0.72, 0.68, 0.48], 0.113, 18]],
  ["neck", [[-0.61, -0.68, -0.39], [0.6, 0.68, 0.39], 0.06, 5]],
  ["cervical", [[-0.4, -0.45, -0.31], [0.42, 0.45, 0.31], 0.044, 1]],
  ["head", [[-0.62, -0.9, -0.45], [0.7, 0.9, 0.45], 0.087, 8]],
  ["Shoulder", [[-0.25, -0.6, -0.48], [0.4, 0.6, 0.62], 0.055, 1]],
  ["UpperArm", [[-3.11, -1.68, -0.83], [1.17, 1.68, 3.11], 0.049, 1]],
  ["Forearm", [[-2.46, -1.5, -0.29], [0.32, 1.5, 0.29], 0.039, 3]],
  ["Hand", [[-1.35, -1.5, -1.34], [1.25, 1.5, 1.34], 0.034, 2]],
  ["Thigh", [[-2.63, -1.07, -0.7], [0.79, 1.07, 1.48], 0.076, 1]],
  ["Shin", [[-0.15, -0.22, -0.17], [2.59, 0.22, 0.17], 0.057, 10]],
  ["Foot", [[-0.94, -0.7, -0.53], [1.12, 0.7, 0.53], 0.039, 4]],
  ["Toes", [[-0.83, -0.15, -0.15], [0.36, 0.15, 0.15], 0.028, 1]],
]);

/** One mutable FK workspace slot. All vector and quaternion values are
 * immutable. Replace rather than mutate to keep previously returned frames valid. */
export class Joint implements LocalPose {
  /** Palette offset and corresponding parent-relative bind displacement. */
  readonly offset: V;
  /** Bind-space proxy and local angular bounds. */
  readonly limit: Limit;
  /** Relative link weight for the centre-of-mass estimate. */
  readonly mass: number;
  /** Mirrored lateral sign. Zero denotes a joint without a side. */
  readonly sign: number;
  /** Anatomical role without the side prefix. */
  readonly role: string;
  /** Stable semantic role including laterality. */
  readonly id: string;
  /** Unwrapped reference for local angle limits during this sample. */
  angles: V = zero;
  /** Strongest fully weighted, hard local pose in this sample. */
  lock: Control | undefined;
  /** World centre, metres. */
  position: V = zero;
  /** World XYZW orientation. */
  rotation: Q = rest;
  /** Parent-relative XYZW bind delta. */
  local: Q = rest;
  /** Local displacement about bind. Only the actor root moves. */
  move: V = zero;
  /** @param bind - Absolute rest pivot. @param parent - Earlier palette slot.
   * @param index - Palette id. @param height - Character stature in metres. */
  constructor(
    readonly bind: RigJoint,
    readonly parent: Joint | undefined,
    index: number,
    height: number,
  ) {
    this.id = bind.id;
    this.role = bind.id.replace(/^(left|right)/, "");
    this.sign = this.id.startsWith("left") ? 1 : this.id.startsWith("right") ? -1 : 0;
    this.offset = sub(bind.at, parent?.bind.at ?? zero);
    const finger = /^(Thumb|Index|Middle|Ring|Little)[123]$/.test(this.role);
    const free: V = [Math.PI, Math.PI, Math.PI];
    const [a, b, r, m] =
      anatomy.get(this.role) ??
      (finger
        ? [[-0.42, -0.48, -1.83], [0.42, 0.48, 0.43], 0.009, 0]
        : [scale(free, -1), free, 0.012, 0]);
    // Reflection across X negates the Y/Z components of axial rotations.
    const min: V = this.sign < 0 ? [a[0], -b[1], -b[2]] : a;
    const max: V = this.sign < 0 ? [b[0], -a[1], -a[2]] : b;
    this.limit = { joint: index, min, max, radius: (r * height) / 1.76 };
    this.mass = m;
  }

  /** Refresh one slot after its parent. SDK bind matrices are pure translations. */
  update() {
    const p = this.move === zero ? this.offset : add(this.offset, this.move);
    this.position = this.parent ? applyPose(p, this.parent) : p;
    this.rotation = this.parent ? multiply(this.parent.rotation, this.local) : this.local;
  }

  /** @param q - Desired world rotation. @param weight - Fraction of pose to replace.
   * Removes the actual parent rotation, preserving the inherited translation. */
  orient(q: Q, weight: number) {
    this.local = slerp(
      this.local,
      this.parent ? multiply(inverse(this.parent.rotation), q) : q,
      weight,
    );
    this.update();
  }

  /** @param source - Proposed spatial controller. @param diagnostics - Sample-local sink.
   * @returns Whether a direct rotation outranks this spatial writer. Preserve a
   * fully specified local pose on ties, and identify the losing constraint. */
  protectedByPose(source: Control, diagnostics: MotionDiagnostic[]) {
    if (!this.lock) return false;
    const blocked = !source.hard || (this.lock.priority ?? 0) >= (source.priority ?? 0);
    diagnostics.push({
      code: "conflict",
      track: blocked ? source.id : this.lock.id,
      message: "Competing rotations at " + this.id + " from " + this.lock.id + " and " + source.id,
    });
    return blocked;
  }

  /** @param v - Local XYZ radians. @returns Original tuple when in range. */
  private constrain(v: V): V {
    const { min, max } = this.limit;
    const x = clamp(v[0], min[0], max[0]),
      y = clamp(v[1], min[1], max[1]),
      z = clamp(v[2], min[2], max[2]);
    // An Euler round trip on the limit can overshoot by a few ulps.
    return Math.max(Math.abs(x - v[0]), Math.abs(y - v[1]), Math.abs(z - v[2])) < 1e-10
      ? v
      : [x, y, z];
  }

  /** @param angles - Desired local XYZ radians.
   * @param track - Source, mix weight and mask. @param diagnostics - Per-frame sink.
   * @param additive - Whether to compose onto the current pose.
   * Bound the authored key and the actual composed local rotation.
   * Analytic IK has its own sphere-space hinge limit. */
  pose(angles: V, track: Control, diagnostics: MotionDiagnostic[], additive = false) {
    if (track.mask && !track.mask.includes(this.id)) return;
    if (track.kind === "pose" && track.hard && (track.weight ?? 1) >= 1) this.lock = track;
    if (track.kind === "gaze" && this.protectedByPose(track, diagnostics)) return;
    const weight = track.weight ?? 1;
    const bounded = this.constrain(angles);
    const q = euler(bounded);
    const combined = slerp(this.local, additive ? multiply(this.local, q) : q, weight);
    let result = bounded;
    if (weight < 1 || (additive && this.local !== rest)) {
      // The summed channels only choose a branch. For noncommuting axes
      // it is the quaternion product itself that must be tested.
      const near = additive
        ? add(this.angles, scale(bounded, weight))
        : mix(this.angles, bounded, weight);
      result = localAngles(combined, near);
    }
    this.angles = this.constrain(result);
    this.local = this.angles === result ? combined : euler(this.angles);
    if (bounded !== angles || this.angles !== result)
      diagnostics.push({
        code: "joint-limit",
        track: track.id,
        message: this.id + " exceeded its local angle range",
      });
  }
}

/** Immutable rig binding plus resettable per-instance scratch, private to one sampler. */
export class Skeleton {
  /** Stature in metres from rig metadata or the highest bind pivot. */
  readonly height: number;
  /** Parent-before-child traversal for FK and output frames. */
  readonly order: Joint[] = [];
  /** Role lookup independent of palette order. */
  readonly byId = new Map<string, Joint>();
  /** Translation pivot. */
  readonly root: Joint;
  /** @param rig - Validated SDK rig with already resolved joint names. */
  constructor(readonly rig: Pick<AssetRig, "joints" | "stature" | "channels">) {
    // Older rigs have no crown measurement. Using the highest pivot for
    // those preserves scale covariance and avoids coupling to camera framing.
    this.height = rig.stature ?? Math.max(...rig.joints.map((j) => j.at[1]), 0.01);
    for (const [i, bind] of rig.joints.entries()) {
      const parent = this.order[bind.parent];
      if ((!parent && bind.parent !== -1) || this.byId.has(bind.id))
        throw Error("Motion needs unique parent-ordered joints");
      const j = new Joint(bind, parent, i, this.height);
      this.order.push(j);
      this.byId.set(j.id, j);
    }
    const root = this.byId.get("hips") ?? this.order[0];
    if (!root) throw Error("Cannot animate an empty rig");
    this.root = root;
  }

  /** Compute all world frames exactly once after a set of local edits. */
  forward() {
    for (const j of this.order) j.update();
  }

  /** @returns Approximate centre of mass in world metres. Weight mid-link
   * samples and normalize over roles present on this specific skeleton. */
  center(): V {
    let sum: V = zero,
      total = 0;
    for (const j of this.order) {
      if (!j.mass) continue;
      const at = j.parent ? mix(j.parent.position, j.position, 0.5) : j.position;
      sum = add(sum, scale(at, j.mass));
      total += j.mass;
    }
    return total ? scale(sum, 1 / total) : this.root.position;
  }
}
