import type {
  AssetRig,
  MotionProgram,
  MotionProvider,
  MotionRequest,
  MotionTarget,
  MotionProp,
  MotionFrame,
  MotionDiagnostic,
  MotionPreset,
  MotionObservation,
} from "@scenurgy/asset-sdk";
import {
  Kinematics,
  compileGait,
  type Control,
  type Target,
  type GaitControls,
  type Prop,
} from "../kinematics";
import { decodeMotion, schedule, type Interval } from "./admission";
import { author, ease } from "./signals";
import { performanceLayer, type Face } from "./performance";

/** @param target - Frame and normalized-time offset. @param a - Seeded factory.
 * @returns A numeric target preserving the original frame reference. */
function position(target: MotionTarget, a: ReturnType<typeof author>) {
  const xyz = a.vector("target", target.at);
  return (u: number): Target => ({ ...target, at: xyz(u) });
}
/** @param prop - Preview frame. @param seed - Score seed.
 * @param duration - Take duration in seconds.
 * @returns A clocked frame. An observation replaces the authored reference
 * at this instant. Descendant transforms still use their own local offsets. */
function attachment(prop: MotionProp, seed: number, duration: number) {
  const { target, turn, pivot, opacity, emission, end, ...meta } = prop,
    a = author(seed, "prop/" + prop.id);
  const alpha = opacity === undefined ? undefined : a.scalar("opacity", opacity, 1),
    gain = emission === undefined ? undefined : a.scalar("emission", emission),
    other = end ? position(end, author(seed, "prop/" + prop.id + "/end")) : undefined,
    at = position(target, a),
    angles = turn ? a.vector("turn", turn) : undefined;
  const start = prop.start ?? 0,
    period = prop.duration ?? duration - start;
  return (time: number, live?: MotionObservation): Prop => {
    const u = Math.min(1, Math.max(0, (time - start) / period));
    // Observations override geometry for this sample only. A timed fade
    // must keep its own clock even while the reference is live.
    return {
      ...meta,
      target: live ? { space: "world", at: live.at } : at(u),
      ...(live ? { turn: live.turn } : angles ? { turn: angles(u) } : {}),
      // A measured transform is already centred. Never offset it a second time.
      ...(!live && pivot && { pivot }),
      ...(other && { end: other(u) }),
      ...(alpha && { opacity: alpha(u) }),
      ...(gain && { emission: gain(u) }),
    };
  };
}
/** Seconds within one pass map to a normalized signal. Preserve the last
 * endpoint for holds, including the last frame of a repeating score. */
function progress(t: number, duration: number, repeat: number) {
  return t >= duration ? 1 : ((t / duration) * repeat) % 1;
}
interface Layer {
  control?: Control;
  face?: Face;
  weight: number;
}
/** @param interval - Resolved seconds. @param seed - Stable score seed.
 * @returns A pure layer. Compile expensive integrals and key lookup tables
 * once. Every sample is independent of the browser's previous cursor. */
function compileLayer({ track: t, start, duration }: Interval, seed: number) {
  const a = author(seed, t.id),
    weight = a.scalar("weight", t.weight, 1);
  const passes = t.repeat ?? 1,
    period = duration / passes;
  const envelope = (elapsed: number) =>
    weight(progress(elapsed, duration, passes)) *
    (t.fadeIn ? ease(elapsed / t.fadeIn) : 1) *
    (t.fadeOut ? ease((duration - elapsed) / t.fadeOut) : 1);
  const meta = {
    id: t.id,
    ...(t.priority === undefined ? {} : { priority: t.priority }),
    ...(t.hard === undefined ? {} : { hard: t.hard }),
    ...(t.mask ? { mask: t.mask } : {}),
  };
  function compile(): (u: number, elapsed: number, lod: number, w: number) => Layer {
    switch (t.kind) {
      case "root": {
        const move = a.vector("move", t.move),
          turn = t.turn ? a.vector("turn", t.turn) : undefined;
        return (u, _e, _l, w) => ({
          weight: w,
          control: {
            ...meta,
            weight: w,
            kind: "root",
            move: move(u),
            relative: t.relative ?? false,
            ...(turn ? { turn: turn(u) } : {}),
          },
        });
      }
      case "pose": {
        const fields = Object.entries(t.rotations).map(([id, v]) => [id, a.vector(id, v)] as const);
        return (u, _e, _l, w) => ({
          weight: w,
          control: {
            ...meta,
            weight: w,
            kind: "pose",
            additive: t.additive ?? false,
            rotations: Object.fromEntries(fields.map(([id, f]) => [id, f(u)])),
          },
        });
      }
      case "reach": {
        const at = position(t.target, a),
          turn = t.turn ? a.vector("turn", t.turn) : undefined;
        return (u, _e, _l, w) => ({
          weight: w,
          control: {
            ...meta,
            weight: w,
            kind: "reach",
            joint: t.joint,
            target: at(u),
            contact: t.contact ?? false,
            ...(t.pole ? { pole: t.pole } : {}),
            ...(turn ? { turn: turn(u) } : {}),
          },
        });
      }
      case "gaze": {
        const at = position(t.target, a),
          head = a.scalar("head", t.head, 0.68);
        return (u, _e, _l, w) => ({
          weight: w,
          control: { ...meta, weight: w, kind: "gaze", head: head(u), target: at(u) },
        });
      }
      case "gait": {
        const keys = [
          "speed",
          "cadence",
          "width",
          "lift",
          "stance",
          "heading",
          "swing",
          "limp",
          "load",
          "slope",
          "stepHeight",
          "stepDepth",
        ] as const;
        const fields = keys.flatMap((k) =>
          t[k] === undefined || t[k] === "auto" ? [] : [[k, a.scalar(k, t[k])] as const],
        );
        const route = compileGait(
          duration,
          (time) => {
            const u = progress(time, duration, passes),
              out: GaitControls = {};
            for (const [k, f] of fields) out[k] = f(u);
            return out;
          },
          envelope,
        );
        // Travel and foot anchors share one integral. Scaling the resulting
        // position a second time would pull the actor back to the origin.
        return (_u, elapsed, _l, w) => ({
          weight: w,
          control: { ...meta, weight: 1, kind: "gait", gait: route(elapsed) },
        });
      }
      default: {
        const play = performanceLayer(t, seed, period);
        return (u, _elapsed, lod, w) => {
          const { face, rotations, additive } = play(u, lod);
          return {
            weight: w,
            ...(face ? { face } : {}),
            ...(rotations
              ? {
                  control: {
                    ...meta,
                    weight: w,
                    kind: "pose",
                    rotations,
                    additive: additive ?? false,
                  } as const,
                }
              : {}),
          };
        };
      }
    }
  }
  const layer = compile();
  return (time: number, lod: number) => {
    const age = time - start;
    if (age < 0 || (!t.hold && age > duration + 1e-9)) return;
    const elapsed = Math.min(age, duration),
      u = progress(elapsed, duration, passes);
    const w = envelope(elapsed);
    return w > 0 || (t.kind === "gait" && t.weight !== 0) ? layer(u, elapsed, lod, w) : undefined;
  };
}
/** @param rig - Original palette. @param request - Validated channel mapping.
 * @returns The same joint order under canonical role names. An ambiguous
 * mapping is never resolved by overwriting a bone or a parent index. */
function retarget(rig: AssetRig, request: MotionRequest): AssetRig {
  const roles = new Map<string, string>();
  for (const [name, id] of Object.entries(request.roles ?? {})) {
    if (roles.has(id) || !rig.joints.some((j) => j.id === id))
      throw Error("Invalid role binding " + name);
    roles.set(id, name);
  }
  return roles.size
    ? { ...rig, joints: rig.joints.map((j) => ({ ...j, id: roles.get(j.id) ?? j.id })) }
    : rig;
}
/** @param triplet - An untrusted anchor read from a replay or worker message.
 * @param limit - Same absolute bound as the authored position or angle.
 * @returns Whether a dense finite XYZ value was supplied. Sparse arrays can
 * bypass Array.every, so read all three slots directly at the boundary. */
function xyz(triplet: readonly number[], limit: number) {
  return (
    Array.isArray(triplet) &&
    triplet.length === 3 &&
    [0, 1, 2].every(
      (i) => typeof triplet[i] === "number" && Math.abs(triplet[i] ?? Infinity) <= limit,
    )
  );
}
/** @param rig - Shared neutral rig. @param score - Owned normalized request.
 * @returns Random access pose and inspector metadata. Compile partner programs
 * once, with separate mutable kinematics workspaces and a shared clock. */
function program(rig: AssetRig, score: MotionRequest): MotionProgram {
  const kinematics = new Kinematics(retarget(rig, score));
  const intervals = schedule(score);
  const layers = [...intervals]
    .sort(
      ({ track: a }, { track: b }) =>
        Number(!!a.hard) - Number(!!b.hard) || (a.priority ?? 0) - (b.priority ?? 0),
    )
    .map((interval) => compileLayer(interval, score.seed));
  const props = new Map(
    (score.props ?? []).map((p) => [p.id, attachment(p, score.seed, score.duration)]),
  );
  const landmarks = new Map<string, MotionObservation>();
  const partners = new Map<string, { player: MotionProgram; start: number; duration: number }>();
  for (const p of score.props ?? [])
    if (p.actor)
      partners.set(p.id, {
        player: program(rig, p.actor),
        start: p.start ?? 0,
        duration: p.duration ?? p.actor.duration,
      });
  const channels = new Set(rig.channels);
  const markers = [...(score.events ?? [])].sort((a, b) => a.time - b.time);
  return {
    requiresExactSampling: partners.size > 0,
    joints: kinematics.joints,
    intervals,
    sample(cursor, lod = 0, observations = []): MotionFrame {
      landmarks.clear();
      for (const o of observations) {
        if (!props.has(o.id) || landmarks.has(o.id) || !xyz(o.at, 10000) || !xyz(o.turn, 64))
          throw Error("Invalid observed motion frame " + o.id);
        landmarks.set(o.id, o);
      }
      if (!Number.isFinite(cursor)) throw Error("Motion time must be finite");
      const time = Math.max(0, Math.min(score.duration, cursor)),
        tracks: Control[] = [],
        face: Face = {},
        diagnostics: MotionDiagnostic[] = [];
      for (const sample of layers) {
        const layer = sample(time, lod);
        if (!layer) continue;
        if (layer.control) tracks.push(layer.control);
        if (layer.face)
          for (const [key, v] of Object.entries(layer.face)) {
            if (!channels.has(key)) {
              diagnostics.push({ code: "missing-channel", message: "Missing morph " + key });
              continue;
            }
            const old = face[key] ?? 0;
            face[key] = Math.min(1, Math.max(0, old + layer.weight * (v - old)));
          }
      }
      const frame = kinematics.solve({
        time,
        tracks,
        props: Array.from(props, ([id, p]) => p(time, landmarks.get(id))),
        face,
        diagnostics,
        events: markers.filter((e) => e.time <= time).map((e) => e.id),
      });
      if (!partners.size) return frame;
      const notes = [...frame.diagnostics];
      const actors = frame.props.map((p) => {
        const partner = partners.get(p.id);
        const other = partner?.player.sample(
          Math.max(0, Math.min(partner.duration, time - partner.start)),
          lod,
        );
        if (!other) return p;
        for (const note of other.diagnostics)
          notes.push({ ...note, message: p.id + " / " + note.message });
        return {
          ...p,
          actorPose: {
            rotations: other.rotations,
            translations: other.translations,
            face: other.face,
            props: other.props,
            positions: other.positions,
          },
        };
      });
      return { ...frame, props: actors, diagnostics: notes };
    },
  };
}
/** Stateless compiler for human-like articulated rigs. The catalog can be
 * removed completely without changing the semantics of a single sample. */
export class HumanMotionBuilder implements MotionProvider {
  /** The human rig exposes articulated hands. */
  supportsRig(rig: AssetRig) {
    return rig.joints.some(({ id }) => id === "leftHand");
  }
  readonly id = "animations:human";
  readonly name = "Human motion";
  readonly version = "1.0.0";
  /** @param presets - Optional authoring data. Never used in compile or sample. */
  constructor(readonly presets: readonly MotionPreset[] = []) {}
  readonly decode = decodeMotion;
  /** @param rig - Checked parent-ordered skeleton. @param request - Raw score.
   * @returns A fresh workspace containing no World or display resources. */
  compile(rig: AssetRig, request: MotionRequest) {
    return program(rig, decodeMotion(request));
  }
}
