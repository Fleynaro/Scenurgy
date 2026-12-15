import type { AssetRig, MotionFrame } from "@scenurgy/asset-sdk";
import type { ImportedMotion } from "./retarget";
import { pulseAt, stagePalm, usesStageProp } from "./stage-prop";
import { identity, minus, mul, rotate, slerp, zero, type XYZ, type XYZW } from "./rotation";

export interface ClipPose {
  readonly rotations: readonly XYZW[];
  readonly translations: readonly XYZ[];
}

export interface ClipCue {
  /** Absolute sequence seconds, in strictly increasing order. No accumulation from RAF. */
  readonly at: number;
  readonly motion: ImportedMotion;
  readonly speed?: number;
  /** Incoming blend seconds. Bounded to the next cue so no layers disappear mid fade. */
  readonly blend?: number;
  /** Carry captured right-contact gait phase only between verified aligned gait windows. */
  readonly matchGait?: boolean;
}

export interface ClipLayer {
  readonly cue: ClipCue;
  readonly duration: number;
  readonly weight?: number;
  /** Taper both ends without lowering the underlying locomotion. */
  readonly feather?: number;
}

export interface ClipSequence {
  readonly sample: (time: number) => MotionFrame;
}

function mixNumber(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function mixPosition(a: XYZ, b: XYZ, t: number): XYZ {
  return [mixNumber(a[0], b[0], t), mixNumber(a[1], b[1], t), mixNumber(a[2], b[2], t)];
}

function ease(value: number): number {
  const x = Math.max(0, Math.min(1, value));
  return x * x * (3 - 2 * x);
}

function clock(motion: ImportedMotion, t: number, wrap: boolean): number {
  const d = motion.clip.duration;
  return wrap ? ((t % d) + d) % d : Math.max(0, Math.min(d, t));
}

function components(rig: AssetRig, motion: ImportedMotion, at: number): ClipPose {
  const translations: XYZ[] = Array.from({ length: rig.joints.length }, () => zero);
  const rotations: XYZW[] = Array.from({ length: rig.joints.length }, () => identity);
  for (const { joint, rotations: q, translations: p } of motion.clip.tracks) {
    const len = q.length / 4 - 1;
    const f = Math.max(0, Math.min(len, (at / motion.clip.duration) * len));
    const l = Math.floor(f),
      r = Math.ceil(f),
      t = f - l;
    const readQ = (i: number): XYZW => [
      q[i * 4] ?? 0,
      q[i * 4 + 1] ?? 0,
      q[i * 4 + 2] ?? 0,
      q[i * 4 + 3] ?? 1,
    ];
    rotations[joint] = slerp(readQ(l), readQ(r), t);
    if (p) {
      const readP = (i: number): XYZ => [p[i * 3] ?? 0, p[i * 3 + 1] ?? 0, p[i * 3 + 2] ?? 0];
      translations[joint] = mixPosition(readP(l), readP(r), t);
    }
  }
  return { rotations, translations };
}

function blended(a: ClipPose, b: ClipPose, w: number, mask?: ReadonlySet<number>): ClipPose {
  return {
    rotations: a.rotations.map((q, i) =>
      mask && !mask.has(i) ? q : slerp(q, b.rotations[i] ?? q, w),
    ),
    translations: mask
      ? a.translations
      : a.translations.map((p, i) => mixPosition(p, b.translations[i] ?? p, w)),
  };
}

/** Sample the same palette the renderer consumes. The imported record is not a
 * physics pose: no implied support constraint, contact event or body teleport.
 * Gameplay uses in-place data; do not wrap a translating preview across a cut. */
export function sampleImported(
  rig: AssetRig,
  motion: ImportedMotion,
  time: number,
  wrap = motion.descriptor.mode === "loop",
): ClipPose {
  if (!Number.isFinite(time) || motion.palette !== rig.joints)
    throw new RangeError("Motion time must be finite and palette must match this actor");
  const t = clock(motion, time, wrap);
  let pose = components(rig, motion, t);
  if (wrap) {
    const end = motion.clip.duration;
    const feather = Math.min(0.08, end * 0.125);
    // A matched donor cycle can still have a residual at the two endpoints.
    // Meet halfway at the seam, blending only the bounded edge windows.
    if (t < feather)
      pose = blended(pose, components(rig, motion, end - t), 0.5 * (1 - ease(t / feather)));
    else if (end - t < feather)
      pose = blended(pose, components(rig, motion, end - t), 0.5 * (1 - ease((end - t) / feather)));
  }
  return pose;
}

function coreFrame(
  rig: AssetRig,
  pose: ClipPose,
  time: number,
): { frame: MotionFrame; world: readonly XYZW[] } {
  const positions: XYZ[] = [],
    world: XYZW[] = [];
  for (const [i, joint] of rig.joints.entries()) {
    const parent = rig.joints[joint.parent];
    const p = positions[joint.parent] ?? zero,
      spin = world[joint.parent] ?? identity;
    const move = pose.translations[i] ?? zero;
    const rest = parent ? minus(joint.at, parent.at) : joint.at;
    const [x, y, z] = rotate(spin, [rest[0] + move[0], rest[1] + move[1], rest[2] + move[2]]);
    world.push(mul(spin, pose.rotations[i] ?? identity));
    positions.push([p[0] + x, p[1] + y, p[2] + z]);
  }
  return {
    frame: {
      time,
      ...pose,
      positions,
      face: {},
      props: [],
      targets: [],
      support: [],
      center: positions[0] ?? zero,
      diagnostics: [],
      events: [],
    },
    world,
  };
}

function validate(rig: AssetRig, cue: ClipCue) {
  if (
    !Number.isFinite(cue.at) ||
    cue.at < 0 ||
    !Number.isFinite(cue.speed ?? 1) ||
    (cue.speed ?? 1) <= 0 ||
    !Number.isFinite(cue.blend ?? 0) ||
    (cue.blend ?? 0) < 0 ||
    cue.motion.palette !== rig.joints
  )
    throw new RangeError("Invalid imported motion cue or foreign actor palette");
}

/** Compile deterministic choreography over one actual rig: crossfaded whole
 * poses plus an optional masked upper-body action, no clock side effects.
 * To drive collisions independently, bind samples with travel=in-place. */
export function buildSequence(
  rig: AssetRig,
  cues: readonly ClipCue[],
  upperBody: readonly ClipLayer[] = [],
): ClipSequence {
  const first = cues[0];
  if (!first || first.at !== 0) throw new RangeError("Sequence must begin at zero");
  const mask = new Set<number>();
  for (const [i, joint] of rig.joints.entries())
    if (joint.id === "chest" || mask.has(joint.parent)) mask.add(i);
  const entries: { cue: ClipCue; offset: number }[] = [];
  for (const [i, cue] of cues.entries()) {
    validate(rig, cue);
    const prior = entries[i - 1];
    const following = cues[i + 1];
    if (
      (prior && cue.at <= prior.cue.at) ||
      (following && cue.at + (cue.blend ?? 0) > following.at)
    )
      throw new RangeError("Overlapping or out-of-order incoming fades");
    const pm = prior?.cue.motion;
    const phase = Boolean(
      cue.matchGait &&
        pm?.descriptor.phase === "right-contact" &&
        cue.motion.descriptor.phase === "right-contact",
    );
    const offset =
      prior && pm && phase
        ? (clock(pm, (cue.at - prior.cue.at) * (prior.cue.speed ?? 1) + prior.offset, true) /
            pm.clip.duration) *
          cue.motion.clip.duration
        : 0;
    entries.push({ cue, offset });
  }
  for (const { cue, duration, weight, feather } of upperBody) {
    validate(rig, cue);
    if (
      !Number.isFinite(duration) ||
      duration <= 0 ||
      !Number.isFinite(weight ?? 1) ||
      (weight ?? 1) < 0 ||
      (weight ?? 1) > 1 ||
      !Number.isFinite(feather ?? 0.12) ||
      (feather ?? 0.12) < 0
    )
      throw new RangeError("Invalid upper-body layer");
  }
  const at = (entry: (typeof entries)[number], t: number) =>
    sampleImported(
      rig,
      entry.cue.motion,
      (t - entry.cue.at) * (entry.cue.speed ?? 1) + entry.offset,
    );
  return {
    sample(time) {
      if (!Number.isFinite(time)) throw new RangeError("Sequence time must be finite");
      const t = Math.max(0, time);
      let i = entries.findIndex(({ cue }) => cue.at > t) - 1;
      if (i < 0) i = entries.length - 1;
      const entry = entries[i];
      if (!entry) throw new RangeError("Missing wrapped cue");
      let pose = at(entry, t);
      const prior = entries[i - 1];
      const fade = entry.cue.blend ?? 0;
      if (prior && fade > 0 && t < entry.cue.at + fade)
        pose = blended(at(prior, t), pose, ease((t - entry.cue.at) / fade));
      for (const { cue, duration, weight = 1, feather = 0.12 } of upperBody) {
        const elapsed = t - cue.at;
        if (elapsed < 0 || elapsed >= duration) continue;
        const w =
          weight * (feather > 0 ? ease(Math.min(elapsed, duration - elapsed) / feather) : 1);
        if (w > 0)
          pose = blended(
            pose,
            sampleImported(rig, cue.motion, elapsed * (cue.speed ?? 1)),
            w,
            mask,
          );
      }
      const { frame: result, world } = coreFrame(rig, pose, t);
      if (!usesStageProp(entry.cue.motion.descriptor.id)) return result;
      const j = rig.joints.findIndex(({ id }) => id === stagePalm);
      const atHand = result.positions[j];
      if (!atHand) return result;
      const elapsed = (t - entry.cue.at) * (entry.cue.speed ?? 1) + entry.offset;
      const phase = clock(entry.cue.motion, elapsed, false) / entry.cue.motion.clip.duration;
      return {
        ...result,
        props: [
          {
            id: "stage-prop",
            at: atHand,
            rotation: world[j] ?? identity,
            emission: pulseAt(entry.cue.motion.descriptor.id, phase),
          },
        ],
      };
    },
  };
}
