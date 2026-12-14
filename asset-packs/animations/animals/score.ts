import {
  composePoses,
  type AssetRig,
  type LocalPose,
  type MotionFrame,
  type MotionPreset,
  type MotionProgram,
  type MotionProvider,
  type MotionQuat as Q,
  type MotionRequest,
  type MotionTrack,
  type MotionVec as V,
} from "@scenurgy/asset-sdk";
import {
  add,
  clamp,
  euler,
  mix,
  multiply,
  rest,
  scale,
  slerp,
  sub,
  zero,
} from "../kinematics/geometry";
import { decodeMotion, schedule, type Interval } from "../synthesis/admission";
import { author, ease, integral } from "../synthesis/signals";
/** Sample-local deltas. No mutable accumulators survive a seek. */
export class Pose {
  readonly angles: Q[];
  readonly face: Record<string, number> = {};
  readonly support = new Map<string, V>();
  readonly diagnostics: MotionFrame["diagnostics"][number][] = [];
  move: V = zero;
  /** Root-local weight transfer. Travel and heading must transport this
   * offset, not replace it when an authored root track is evaluated last. */
  balance?: LocalPose;
  /** @param rig - Immutable palette. @param slots - Compiled role index. */
  constructor(
    readonly rig: AssetRig,
    private readonly slots: ReadonlyMap<string, number>,
  ) {
    this.angles = rig.joints.map(() => rest);
  }
  index(id: string) {
    const i = this.slots.get(id);
    if (i === undefined) throw Error("No joint named " + id);
    return i;
  }
  /** @param id - Joint. @param q - Local target. @param w - Layer weight.
   * @param additive - Compose with, rather than replace, the current rotation. */
  turn(id: string, q: Q, w: number, additive = true) {
    const i = this.index(id),
      a = this.angles[i] ?? rest;
    this.angles[i] = slerp(a, additive ? multiply(a, q) : q, w);
  }
  /** @param time - Seconds. @param events - Passed markers. @returns The same
   * parent-first FK as the renderer, including the root's bind offset. */
  finish(time: number, events: string[]): MotionFrame {
    if (this.balance) {
      const root = this.index("root");
      const travel = composePoses(
        { position: this.move, rotation: this.angles[root] ?? rest },
        this.balance,
      );
      this.move = travel.position;
      this.angles[root] = travel.rotation;
    }
    const poses: LocalPose[] = [],
      translations: V[] = [];
    for (const [i, j] of this.rig.joints.entries()) {
      const parent = this.rig.joints[j.parent],
        p = poses[j.parent];
      const displacement = parent ? zero : this.move;
      translations.push(displacement);
      const local = {
        position: add(sub(j.at, parent?.at ?? zero), displacement),
        rotation: this.angles[i] ?? rest,
      };
      poses.push(p ? composePoses(p, local) : local);
    }
    const support: V[] = [];
    for (const [foot, offset] of this.support) {
      const p = poses[this.index(foot)];
      if (!p) continue;
      const sole = composePoses(p, { position: offset, rotation: rest }).position;
      // A layered jump must never report planted feet in midair.
      if (Math.abs(sole[1]) < 0.001) support.push(sole);
    }
    return {
      time,
      rotations: this.angles,
      translations,
      positions: poses.map((p) => p.position),
      face: this.face,
      targets: [],
      props: [],
      support,
      center: poses[0]?.position ?? zero,
      events,
      diagnostics: this.diagnostics,
    };
  }
}
type Gait = Extract<MotionTrack, { kind: "gait" }>;
export type Stride = (
  rig: AssetRig,
  t: Gait,
  a: ReturnType<typeof author>,
  period: number,
) => (pose: Pose, u: number, w: number) => void;
export interface Locomotion {
  id: string;
  name: string;
  /** Capabilities, not breed/asset identifiers. */ required: readonly string[];
  /** Editable demonstrations. */ presets: readonly MotionPreset[];
  /** Intrinsic cycle, e.g. gait or a travelling spine wave. */ stride?: Stride;
  /** Retained rig clip synthesis for previously installed World recipes.
   * Never used for new editable scores or Models presentation. */
  registeredStride?: Stride;
}
type Layer = (pose: Pose, u: number, w: number) => void;
/** @param spec - Family solver. @param rig - Compatible skeleton. @param window -
 * Scheduled interval. @param seed - Stable channel seed. @returns Stateless
 * layer; all interpolation and frequency integration are compiled just once. */
function layer(
  spec: Locomotion,
  rig: AssetRig,
  { track: t, start, duration }: Interval,
  seed: number,
) {
  const passes = t.repeat ?? 1,
    period = duration / passes,
    a = author(seed, t.id),
    weight = a.scalar("weight", t.weight, 1);
  function compile(): Layer {
    switch (t.kind) {
      case "gait":
        if (spec.stride) return spec.stride(rig, t, a, period);
        break;
      case "root": {
        const at = a.vector("move", t.move),
          turn = t.turn ? a.vector("turn", t.turn) : undefined;
        return (pose, u, w) => {
          pose.move = mix(pose.move, scale(at(u), t.relative ? (rig.stature ?? 1) : 1), w);
          if (turn) pose.turn("root", euler(turn(u)), w);
        };
      }
      case "pose": {
        const fields = Object.entries(t.rotations).map(([id, v]) => [id, a.vector(id, v)] as const);
        return (pose, u, w) => {
          for (const [id, r] of fields) pose.turn(id, euler(r(u)), w, t.additive ?? false);
        };
      }
      case "cycle":
      case "impulse": {
        const amplitude = a.vector("amplitude", t.amplitude),
          phase = integral(a.scalar("frequency", t.frequency, 1 / period), period);
        return (pose, u, w) => {
          const wave =
            Math.sin(2 * Math.PI * phase(u) + (t.phase ?? 0)) *
            Math.exp(-(t.damping ?? (t.kind === "impulse" ? 4 : 0)) * period * u);
          pose.turn(t.joint, euler(scale(amplitude(u), wave)), w);
        };
      }
      case "face": {
        const channels = Object.entries(t.channels).map(
          ([id, v]) => [id, a.scalar(id, v)] as const,
        );
        for (const [id] of channels)
          if (!rig.channels.includes(id)) throw Error("Unknown expression " + id);
        return (pose, u, w) => {
          for (const [id, v] of channels)
            pose.face[id] = clamp((pose.face[id] ?? 0) * (1 - w) + v(u) * w);
        };
      }
    }
    throw Error("Unsupported animal layer: " + t.kind);
  }
  const apply = compile();
  return (pose: Pose, time: number) => {
    const dt = time - start;
    if (dt < 0 || (!t.hold && dt > duration)) return;
    const elapsed = Math.min(dt, duration),
      u = elapsed === duration ? 1 : (elapsed / period) % 1;
    const w =
      weight(u) *
      (t.fadeIn ? ease(elapsed / t.fadeIn) : 1) *
      (t.fadeOut ? ease((duration - elapsed) / t.fadeOut) : 1);
    if (w > 0) apply(pose, u, w);
  };
}
/** New rigs contribute landmarks, examples and solver without UI dispatch. */
export class AnimalMotion implements MotionProvider {
  readonly version = "1.0.0";
  readonly id: string;
  readonly name: string;
  readonly presets: readonly MotionPreset[];
  constructor(private readonly spec: Locomotion) {
    this.id = spec.id;
    this.name = spec.name;
    this.presets = spec.presets;
  }
  /** A registered solver signals that Models has a newer, live gait.
   * Do not infer preview eligibility by matching a particular limb name. */
  get hasPresentationStride() {
    return this.spec.registeredStride !== undefined;
  }
  supportsRig(rig: AssetRig) {
    return this.spec.required.every((id) => rig.joints.some((j) => j.id === id));
  }
  /** @param input - Raw JSON. Unsupported anatomy or constraints must not
   * silently disappear when the score is loaded into the editor. */
  decode(input: unknown) {
    const q = decodeMotion(input);
    if (q.props?.length || q.roles) throw Error("Animal scores use canonical joints");
    for (const t of q.tracks) {
      if (t.hard || t.mask) throw Error("Hard masks not supported by animal layer");
      if (t.kind === "gait") {
        if (
          !this.spec.stride ||
          t.slope !== undefined ||
          t.stepHeight !== undefined ||
          t.stepDepth !== undefined ||
          t.limp !== undefined ||
          t.heading !== undefined ||
          t.load !== undefined ||
          t.width !== undefined
        )
          throw Error("Unsupported gait requirements");
      } else if (!["pose", "cycle", "impulse", "face", "root"].includes(t.kind))
        throw Error("Unsupported animal layer " + t.kind);
    }
    return q;
  }
  /** @param rig - Immutable skeleton. @param raw - SDK request.
   * @returns Seekable poses with actual support and reach diagnostics. */
  compile(rig: AssetRig, raw: MotionRequest): MotionProgram {
    if (!this.supportsRig(rig)) throw Error("Incompatible rig: " + this.name);
    const q = this.decode(raw),
      intervals = schedule(q);
    const slots = new Map(rig.joints.map((j, i) => [j.id, i]));
    const layers = [...intervals]
      .sort((a, b) => (a.track.priority ?? 0) - (b.track.priority ?? 0))
      .map((i) => layer(this.spec, rig, i, q.seed));
    return {
      intervals,
      sample(time) {
        if (!Number.isFinite(time)) throw RangeError("Invalid motion time");
        const t = clamp(time, 0, q.duration),
          pose = new Pose(rig, slots);
        for (const apply of layers) apply(pose, t);
        return pose.finish(t, q.events?.filter((e) => e.time <= t).map((e) => e.id) ?? []);
      },
    };
  }
}
/** Editable demonstration data only, no preset-name branch in the solver. */
export function example(
  id: string,
  name: string,
  duration: number,
  description: string,
  ...tracks: MotionTrack[]
): MotionPreset {
  return {
    id,
    name,
    category: "Animal studies",
    description,
    request: { version: 1, duration, seed: 19, tracks },
    expected: [description],
  };
}
const blink = {
  keys: [
    [0, 0],
    [0.42, 0],
    [0.49, 1],
    [0.51, 1],
    [0.56, 0],
    [1, 0],
  ],
} as const;
export const wink: MotionTrack = {
  kind: "face",
  id: "blink",
  channels: { eyeBlinkLeft: blink, eyeBlinkRight: blink },
};
export const scan: MotionTrack = {
  kind: "cycle",
  id: "look",
  joint: "head",
  amplitude: [0.06, 0.54, 0.08],
};
