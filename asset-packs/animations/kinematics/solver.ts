import {
  rotateVector,
  type AssetRig,
  type LocalPose,
  type MotionFrame,
  type MotionDiagnostic,
  type MotionProgram,
  type MotionQuat as Q,
  type MotionVec as V,
} from "@scenurgy/asset-sdk";
import { standing, support, supportOffset, transfer } from "./balance";
import { dependencies } from "./dependencies";
import { distributeTwist } from "./twist";
import { footfall, stride } from "./gait";
import {
  add,
  clamp,
  euler,
  inverse,
  length,
  mix,
  multiply,
  rest,
  scale,
  slerp,
  sub,
  zero,
} from "./geometry";
import type { Control, SolverInput } from "./input";
import { penetration, project, swivel } from "./clearance";
import { References } from "./references";
import { Skeleton, type Joint } from "./skeleton";

/** An effector with a requested world position and optional orientation. */
export interface Goal {
  /** Source id and precedence. */
  source: Control;
  /** Target marker id. A gait produces a distinct marker for each foot. */
  id: string;
  /** Distal pivot. */
  end: Joint;
  /** Desired world point, metres. */
  at: V;
  /** Requested orientation. Omit to preserve the FK distal rotation. */
  turn?: Q;
  /** Whether the request holds a contact throughout this frame. */
  contact: boolean;
}

/** @param a - First source. @param b - Second source. @returns Weakest first.
 * Stable sort leaves equal-priority layers in declaration order. */
function compare(a: Control, b: Control) {
  return Number(!!a.hard) - Number(!!b.hard) || (a.priority ?? 0) - (b.priority ?? 0);
}

/** @param body - Current workspace. @param tracks - Sorted contributing controls.
 * @param messages - Sample-local diagnostics. @returns Travel frame and gait foot goals.
 * Keep actor-relative targets in the unswayed route frame. A carried load
 * stays stable as the pelvis and clavicles move beneath its grip points. */
function compose(body: Skeleton, tracks: readonly Control[], messages: MotionDiagnostic[]) {
  const { root, byId } = body;
  for (const j of body.order) {
    j.local = rest;
    j.move = zero;
    j.lock = undefined;
    j.angles = zero;
  }
  let base: LocalPose = { position: zero, rotation: rest };
  let walk: Extract<Control, { kind: "gait" }> | undefined;
  for (const t of tracks) {
    if (t.mask && !t.mask.includes(root.id)) continue;
    if (t.kind === "root") {
      const w = t.weight ?? 1;
      base = {
        position: mix(base.position, t.relative ? scale(t.move, body.height) : t.move, w),
        rotation: t.turn ? slerp(base.rotation, euler(t.turn), w) : base.rotation,
      };
    }
    if (t.kind === "gait") {
      if (walk)
        messages.push({
          code: "conflict",
          track: walk.id,
          message: "Competing gait overridden by " + t.id,
        });
      walk = t;
    }
  }
  let actor = base;
  const goals: Goal[] = [];
  if (walk) {
    const w = walk.weight ?? 1,
      { gait } = walk;
    const leg = root.bind.at[1] - (byId.get("leftFoot")?.bind.at[1] ?? 0);
    const movement = stride(gait, leg);
    actor = {
      position: add(base.position, rotateVector(scale(gait.root.position, w), base.rotation)),
      rotation: multiply(base.rotation, euler([0, gait.root.heading * w, 0])),
    };
    root.move = rotateVector(scale(movement.offset, w), actor.rotation);
    for (const [id, angles] of Object.entries(movement.rotations))
      byId.get(id)?.pose(angles, walk, messages, true);
    for (const side of ["left", "right"] as const) {
      const end = byId.get(side + "Foot");
      if (!end) {
        messages.push({
          code: "missing-joint",
          track: walk.id,
          message: "Gait needs " + side + "Foot",
        });
        continue;
      }
      if (walk.mask && !walk.mask.includes(end.id)) continue;
      const step = footfall(gait, side, end.bind.at[1]);
      goals.push({
        id: walk.id + "." + end.id,
        source: walk,
        end,
        at: add(base.position, rotateVector(step.position, base.rotation)),
        turn: multiply(base.rotation, euler(step.turn)),
        contact: step.contact,
      });
    }
  }
  for (const t of tracks) {
    if (t.kind !== "pose") continue;
    for (const [id, angles] of Object.entries(t.rotations)) {
      const j = byId.get(id);
      if (j) j.pose(angles, t, messages, t.additive);
      else messages.push({ code: "missing-joint", track: t.id, message: "No role " + id });
    }
  }
  root.move = add(actor.position, root.move);
  root.local = multiply(actor.rotation, root.local);
  body.forward();
  return { actor, goals };
}

/** @param refs - Pose and spatial inputs. @param goals - Resolved hard and soft
 * limb demands. Project the pelvis below both extension ceilings, then recruit
 * the clavicles where the arms would reach their extension limit. */
function compensate(refs: References, goals: readonly Goal[], fixedRoot: boolean) {
  const { body, actor } = refs;
  let drop = 0;
  for (const g of goals) {
    const hinge = g.end.parent,
      start = hinge?.parent;
    if (!hinge || !start || g.end.role !== "Foot") continue;
    const [x, y, z] = sub(start.position, g.at);
    // A nearly straight limb has very high angular gain. Round the maximum
    // of the two stance corrections with a compact quadratic shoulder. Its
    // value stays above both inputs, preserving feasibility and C1 velocity.
    // Scale the transition by leg length and keep a modest walking reserve.
    const full = length(hinge.offset) + length(g.end.offset);
    const gait = g.source.kind === "gait";
    const reach = full - (gait ? 0.012 * full : 0.002);
    const ceiling = Math.sqrt(Math.max(0, reach * reach - x * x - z * z));
    const required = (y - ceiling) * (g.source.weight ?? 1);
    const radius = (gait ? 0.085 : 0.012) * full;
    const u = clamp(1 - Math.abs(required - drop) / radius);
    drop = Math.max(drop, required) + (radius * u * u) / 4;
  }
  if (drop > 0 && !fixedRoot) {
    body.root.move = add(body.root.move, [0, -Math.min(drop, 0.14 * body.height), 0]);
    body.forward();
  }
  for (const g of goals) {
    const hinge = g.end.parent,
      start = hinge?.parent,
      shoulder = start?.parent;
    if (!hinge || !start || shoulder?.role !== "Shoulder" || shoulder.lock || g.end.role !== "Hand")
      continue;
    const reach = length(hinge.offset) + length(g.end.offset);
    const goal = rotateVector(sub(g.at, start.position), inverse(actor.rotation));
    const excess = clamp((length(goal) / reach - 0.82) / 0.32);
    // Scapular elevation assists overhead reaches, protraction recovers part
    // of the last ten centimetres of a long forward or cross-body reach.
    const sign = g.end.sign;
    const raise =
      0.37 * clamp(goal[1] / reach, 0, 1) +
      (0.19 * excess * goal[1]) / Math.max(reach, length(goal));
    const forward = ((0.1 + 0.42 * excess) * goal[2]) / Math.max(reach, length(goal));
    shoulder.pose([0, -sign * forward, sign * raise], g.source, refs.diagnostics, true);
  }
  body.forward();
  refs.cache.clear();
}

/** @param g - Effector goal. @param refs - Evaluated pose and diagnostics sink.
 * Apply the parent-relative IK deltas. Unavailable or zero-length chains
 * remain at FK. Measure success from the final world pose, never from intent. */
function reach(g: Goal, refs: References) {
  const { end, source } = g;
  const mid = end.parent,
    start = mid?.parent;
  if (!start || length(mid.offset) < 1e-7 || length(end.offset) < 1e-7) {
    refs.diagnostics.push({
      code: "missing-chain",
      track: g.id,
      message: "Expected two nonzero parent links at " + end.id,
    });
    return;
  }
  const arm = end.role === "Hand";
  const aim = project(refs, g);
  const offset = sub(aim, start.position);
  const hint: V = arm ? [0.48 * end.sign, -1, -0.6] : [0.08 * end.sign, 0, 1];
  const pole = source.kind === "reach" && source.pole ? source.pole : hint;
  const ik = swivel(
    refs,
    mid,
    start.position,
    {
      upper: mid.offset,
      lower: end.offset,
      flex: arm ? 2.64 : 2.68,
      bindPole: arm ? [0, 0, -1] : [0, 0, 1],
    },
    offset,
    rotateVector(pole, refs.actor.rotation),
    !!(source.hard && source.kind === "reach" && source.pole),
  );
  const weight = source.weight ?? 1;
  start.orient(ik.rotation, weight);
  mid.local = slerp(mid.local, ik.hinge, weight);
  mid.update();
  if (g.turn) end.orient(g.turn, weight);
  else end.update();
}

/** @param refs - Joint and prop frames. @param source - Gaze layer.
 * @param face - Channel weights for this frame. @param targets - Inspector markers.
 * Share the local angular error across cervical joints. Use the remaining
 * direction for eye controls, keeping the ARKit convention for each eye. */
function gaze(
  refs: References,
  source: Extract<Control, { kind: "gaze" }>,
  face: Record<string, number>,
  targets: MotionFrame["targets"][number][],
) {
  const { body } = refs;
  const head = body.byId.get("head");
  const target = refs.target(source.target);
  if (!target || !head) {
    refs.diagnostics.push({
      code: "missing-frame",
      track: source.id,
      message: "Missing head or gaze target",
    });
    return;
  }
  /** @returns Angular offset of the focus in head axes in radians. */
  const angles = () => {
    const [x, y, z] = rotateVector(sub(target.position, head.position), inverse(head.rotation));
    return { yaw: Math.atan2(x, z), pitch: -Math.atan2(y, Math.hypot(x, z)) };
  };
  const before = angles();
  const neck = body.byId.get("neck"),
    cervical = body.byId.get("cervical");
  const share = source.head ?? 0.68;
  const parts: [Joint | undefined, number][] = [
    [neck, 0.36],
    [cervical, 0.19],
    [head, 1 - (neck ? 0.36 : 0) - (cervical ? 0.19 : 0)],
  ];
  for (const [part, fraction] of parts)
    part?.pose(
      [before.pitch * share * fraction, before.yaw * share * fraction, 0],
      source,
      refs.diagnostics,
      true,
    );
  body.forward();
  const { pitch, yaw } = angles();
  const weight = source.weight ?? 1;
  // Approximate ocular travel of 32° horizontally and 24° vertically.
  const h = yaw / 0.56,
    v = pitch / 0.42;
  for (const side of ["Left", "Right"] as const) {
    const out = side === "Left" ? h : -h;
    for (const [name, u] of Object.entries({ Out: out, In: -out, Up: -v, Down: v })) {
      const key = "eyeLook" + name + side;
      if (body.rig.channels.includes(key)) face[key] = clamp((face[key] ?? 0) + weight * clamp(u));
    }
  }
  const error = Math.hypot(yaw - clamp(yaw, -0.56, 0.56), pitch - clamp(pitch, -0.42, 0.42));
  targets.push({ id: source.id, joint: head.id, at: target.position, contact: false, error });
  if (error > 0.01 && weight >= 1)
    refs.diagnostics.push({
      code: "gaze-limit",
      track: source.id,
      message: "Focus exceeds neck and eye travel",
      error,
    });
}

/** Per-rig, seekable forward/inverse solver. The workspace is reused by one
 * synchronous sampler. Returned frames never refer to mutable Joint objects. */
export class Kinematics {
  /** Palette binding and approximation volumes used by the pose inspector. */
  readonly joints: NonNullable<MotionProgram["joints"]>;
  /** Job-local scratch. */
  private readonly body: Skeleton;
  /** @param rig - Validated rest skeleton with canonical role names. */
  constructor(rig: Pick<AssetRig, "joints" | "stature" | "channels">) {
    this.body = new Skeleton(rig);
    this.joints = this.body.order.map((j) => j.limit);
  }

  /** @param input - Active controls at one absolute instant.
   * @returns Complete local deltas, FK witnesses and requested residuals.
   * The solver never dispatches events or mutates the supplied world snapshot. */
  solve(input: SolverInput): MotionFrame {
    const body = this.body;
    const diagnostics = [...(input.diagnostics ?? [])],
      face = { ...input.face };
    const targets: MotionFrame["targets"][number][] = [];
    const tracks = input.tracks.filter((t) => (t.weight ?? 1) > 0).sort(compare);
    const { actor, goals } = compose(body, tracks, diagnostics);
    const refs = new References(body, actor, input.props ?? [], diagnostics);
    for (const t of tracks) {
      if (t.kind !== "reach" || (t.mask && !t.mask.includes(t.joint))) continue;
      const end = body.byId.get(t.joint);
      const p = refs.target(t.target, t.turn);
      if (!p || !end) {
        diagnostics.push({
          code: end ? "missing-frame" : "missing-joint",
          track: t.id,
          message: "Cannot resolve target for " + t.joint,
        });
        continue;
      }
      goals.push({
        source: t,
        id: t.id,
        end,
        at: p.position,
        contact: t.contact ?? false,
        ...(t.turn ? { turn: p.rotation } : end.role === "Foot" ? { turn: rest } : {}),
      });
    }
    goals.sort((a, b) => compare(a.source, b.source));
    // A two-link solve needs both proximal rotations. Exclude blocked
    // writers from dependency ordering, balance and shoulder recruitment,
    // but retain their markers and measure their actual residuals below.
    const allowed = goals.filter((g) => {
      const mid = g.end.parent;
      if (
        mid?.parent?.protectedByPose(g.source, diagnostics) ||
        mid?.protectedByPose(g.source, diagnostics)
      )
        return false;
      if (g.turn && g.end.protectedByPose(g.source, diagnostics)) {
        delete g.turn;
        g.contact = false;
      }
      return true;
    });
    const { tasks, reads } = dependencies(refs, tracks, allowed);
    const active = new Map<Joint, Goal>();
    for (const g of tasks) {
      if ("kind" in g) continue;
      const old = active.get(g.end);
      if (old?.source.hard && g.source.hard && length(sub(old.at, g.at)) > 0.001)
        diagnostics.push({
          code: "conflict",
          track: g.id,
          message: "Incompatible hard reaches " + old.id + " and " + g.id,
        });
      active.set(g.end, g);
    }
    const fixedRoot = tracks.some((t) => t.kind === "root" && t.hard && (t.weight ?? 1) >= 1);
    if (!fixedRoot) transfer(body, active);
    compensate(refs, [...active.values()], fixedRoot);
    for (const g of tasks) {
      if (reads.has(g)) {
        // An intervening reach updated three links. A finger or prop may
        // depend on a descendant, so refresh the complete ancestor chain.
        body.forward();
        refs.cache.clear();
      }
      if ("kind" in g) {
        gaze(refs, g, face, targets);
        refs.cache.clear();
        continue;
      }
      const t = g.source;
      if (t.kind === "reach") {
        const p = refs.target(t.target, t.turn);
        if (p) {
          g.at = p.position;
          if (g.turn && t.turn) g.turn = p.rotation;
        }
      }
      reach(g, refs);
      refs.cache.clear();
    }
    distributeTwist(body);
    body.forward();
    refs.cache.clear();
    for (const g of active.values()) {
      const mid = g.end.parent;
      const depth = Math.max(
        length(penetration(refs, g.end, g.end.position)),
        mid ? length(penetration(refs, mid, mid.position)) : 0,
      );
      if (depth > 0.002)
        diagnostics.push({
          code: "collision",
          track: g.id,
          message: "Residual proxy penetration at " + g.end.id + " or its hinge",
          error: depth,
        });
    }
    const polygon = support(body, active);
    const center = body.center();
    // Running and walking use a phase lead. The static hull test would
    // incorrectly flag each single-support transition as a fall.
    if (standing(body, polygon) > 0.95 && !tracks.some((t) => t.kind === "gait")) {
      const residual = length(supportOffset(center, polygon));
      if (residual > 0.02)
        diagnostics.push({
          code: "balance",
          message: "Mass projection outside foot support in metres",
          error: residual,
        });
    }
    for (const g of goals) {
      // Use the final frame to measure dependent contacts. A later solve
      // must not leave a stale, apparently successful marker in the report.
      if (
        g.source.kind === "reach" &&
        (g.source.target.space === "joint" || g.source.target.space === "prop")
      ) {
        const final = refs.target(g.source.target);
        if (final) g.at = final.position;
      }
      const error = length(sub(g.end.position, g.at));
      const locked = error < 0.003;
      targets.push({
        id: g.id,
        joint: g.end.id,
        at: g.at,
        contact: active.get(g.end) === g && g.contact && locked,
        error,
      });
      if (!locked && (g.source.weight ?? 1) >= 1)
        diagnostics.push({
          code: "unreachable",
          track: g.id,
          message: "Effector residual in metres at " + g.end.id,
          error,
        });
    }
    return {
      time: input.time,
      rotations: body.order.map((j) => j.local),
      translations: body.order.map((j) => j.move),
      positions: body.order.map((j) => j.position),
      face,
      props: refs.output(),
      targets,
      support: polygon,
      center,
      diagnostics,
      events: input.events ?? [],
    };
  }
}
