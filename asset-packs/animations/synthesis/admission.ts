import { z } from "zod";
import type { MotionRequest, MotionTrack } from "@scenurgy/asset-sdk";

/** Clip limits bound both worker preparation and error reporting on untrusted JSON.
 * Short clips keep full precision. No conversion to an assumed frame rate. */
const scalar = (lo: number, hi: number) => z.number().finite().min(lo).max(hi);
const id = z
  .string()
  .regex(/^[A-Za-z0-9_][A-Za-z0-9_.:-]{0,95}$/u)
  .refine((s) => !Object.hasOwn(Object.prototype, s), "Reserved name");
const unit = scalar(0, 1);
const seconds = scalar(0, 600);
const boolean = z.boolean().optional();
const vec = (min: number, max: number) => {
  const n = scalar(min, max);
  return z.tuple([n, n, n]);
};
/** @param lo - Inclusive minimum. @param hi - Inclusive maximum.
 * @returns The same admissible domain for constants, seeded ranges and every knot. */
function signal(lo: number, hi: number) {
  const n = scalar(lo, hi);
  return z.union([
    n,
    z.literal("auto"),
    z.object({ range: z.tuple([n, n]).refine(([a, b]) => a <= b, "Descending range") }).strict(),
    z
      .object({
        keys: z
          .array(z.tuple([unit, n]))
          .min(1)
          .max(512)
          .refine(
            (keys) => keys.every(([t], i) => !i || t > (keys[i - 1]?.[0] ?? 1)),
            "Key times must increase",
          ),
        ease: z.enum(["linear", "smooth", "hold", "smoother", "flow"]).optional(),
      })
      .strict(),
  ]);
}
const norm = signal(0, 1),
  signed = signal(-1, 1),
  length = signal(-10000, 10000),
  angle = signal(-64, 64);
const path = z.tuple([length, length, length]),
  turn = z.tuple([angle, angle, angle]);
const side = z.enum(["left", "right"]);
const target = z
  .object({
    space: z.enum(["world", "actor", "joint", "prop"]),
    at: path,
    id: id.optional(),
    relative: boolean,
  })
  .strict()
  .refine(
    (t) => (t.space === "joint" || t.space === "prop") === (t.id !== undefined),
    "Only joint and prop frames require an ID",
  );
const base = {
  id,
  start: scalar(-600, 600).optional(),
  duration: scalar(0.001, 600).optional(),
  sync: id.optional(),
  repeat: scalar(1, 256).int().optional(),
  hold: boolean,
  fadeIn: seconds.optional(),
  fadeOut: seconds.optional(),
  weight: norm.optional(),
  priority: scalar(-10000, 10000).optional(),
  hard: boolean,
  mask: z.array(id).min(1).max(256).optional(),
};
const wave = {
  ...base,
  joint: id,
  amplitude: turn,
  frequency: signal(0, 40).optional(),
  phase: scalar(-100, 100).optional(),
  damping: scalar(0, 100).optional(),
};
const cue = z
  .object({
    time: seconds,
    viseme: z.enum(["AA", "EE", "OH", "OO", "MBP", "FV", "TH", "L", "S", "rest"]),
    strength: unit.optional(),
  })
  .strict();
const track = z.discriminatedUnion("kind", [
  z
    .object({
      ...base,
      kind: z.literal("style"),
      energy: norm.optional(),
      fatigue: norm.optional(),
      confidence: norm.optional(),
      tension: norm.optional(),
      asymmetry: signed.optional(),
      expressiveness: norm.optional(),
      variation: norm.optional(),
    })
    .strict(),
  z
    .object({ ...base, kind: z.literal("pose"), rotations: z.record(id, turn), additive: boolean })
    .strict(),
  z
    .object({
      ...base,
      kind: z.literal("root"),
      move: path,
      turn: turn.optional(),
      relative: boolean,
    })
    .strict(),
  z
    .object({
      ...base,
      kind: z.literal("gait"),
      speed: signal(-10, 10).optional(),
      cadence: signal(0.1, 8).optional(),
      width: signal(0, 1.5).optional(),
      lift: signal(0, 1).optional(),
      stance: signal(0.05, 0.95).optional(),
      heading: angle.optional(),
      swing: signal(-3, 3).optional(),
      limp: signed.optional(),
      load: norm.optional(),
      slope: scalar(-2, 2).optional(),
      stepHeight: scalar(-0.8, 0.8).optional(),
      stepDepth: scalar(0.05, 5).optional(),
    })
    .strict(),
  z
    .object({
      ...base,
      kind: z.literal("reach"),
      joint: id,
      target,
      pole: vec(-100, 100).optional(),
      turn: turn.optional(),
      contact: boolean,
    })
    .strict(),
  z.object({ ...base, kind: z.literal("gaze"), target, head: norm.optional() }).strict(),
  z
    .object({
      ...base,
      kind: z.literal("grip"),
      side,
      curl: norm,
      spread: signed.optional(),
      fingers: z.record(z.enum(["Thumb", "Index", "Middle", "Ring", "Little"]), norm).optional(),
    })
    .strict(),
  z.object({ ...base, kind: z.literal("face"), channels: z.record(id, norm) }).strict(),
  z
    .object({
      ...base,
      kind: z.literal("speech"),
      cues: z.array(cue).min(1).max(2048),
      gesture: norm.optional(),
      side: side.optional(),
    })
    .strict(),
  z.object({ ...wave, kind: z.literal("impulse") }).strict(),
  z.object({ ...wave, kind: z.literal("cycle") }).strict(),
  z
    .object({
      ...base,
      kind: z.literal("breath"),
      rate: signal(1, 80).optional(),
      depth: norm.optional(),
      blink: norm.optional(),
    })
    .strict(),
]);
const prop = z
  .object({
    id,
    start: seconds.optional(),
    duration: scalar(0.001, 600).optional(),
    shape: z.enum(["box", "sphere", "cylinder", "cup", "ring", "actor"]),
    size: vec(0.0001, 10000),
    pivot: vec(-10000, 10000).optional(),
    color: z.string().regex(/^#[a-f0-9]{6}$/iu),
    target,
    turn: turn.optional(),
    solid: boolean,
    end: target.optional(),
    opacity: norm.optional(),
    emission: signal(0, 4).optional(),
  })
  .strict();
const request = z
  .object({
    version: z.literal(1),
    duration: scalar(0.001, 600),
    seed: scalar(0, 4294967295).int(),
    tracks: z.array(track).max(256),
    props: z.array(prop).max(128).optional(),
    events: z
      .array(z.object({ id, time: seconds }).strict())
      .max(1024)
      .optional(),
    roles: z.record(id, id).optional(),
  })
  .strict();
// One explicit extra layer bounds actor recursion without losing the ability
// to pose several independent partners against a common set of authored keys.
const scene = request.extend({
  props: z
    .array(prop.extend({ actor: request.optional() }))
    .max(128)
    .optional(),
});

/** Window resolved in absolute seconds, shared by validation and compilation. */
export interface Interval {
  track: MotionTrack;
  start: number;
  duration: number;
}
/** @param source - Structurally checked score.
 * @returns Absolute start and duration in original declaration order. A named
 * track denotes its release time, a marker denotes its own absolute instant. */
export function schedule(source: MotionRequest): Interval[] {
  const ends = new Map<string, number>(),
    tracks = new Map<string, MotionTrack>(),
    visiting = new Set<string>();
  for (const event of source.events ?? []) {
    if (ends.has(event.id) || event.time > source.duration)
      throw Error("Duplicate or late event " + event.id);
    ends.set(event.id, event.time);
  }
  for (const t of source.tracks) {
    if (ends.has(t.id) || tracks.has(t.id)) throw Error("Duplicate track or event " + t.id);
    tracks.set(t.id, t);
  }
  const result = new Map<string, Interval>();
  function resolve(name: string): number {
    const found = ends.get(name);
    if (found !== undefined) return found;
    const t = tracks.get(name);
    if (!t || visiting.has(name)) throw Error("Unknown or cyclic sync " + name);
    visiting.add(name);
    const start = (t.start ?? 0) + (t.sync ? resolve(t.sync) : 0),
      duration = t.duration ?? source.duration - start;
    if (
      start < 0 ||
      duration < 0.001 ||
      start + duration > source.duration + 1e-7 ||
      (t.fadeIn ?? 0) > duration ||
      (t.fadeOut ?? 0) > duration
    )
      throw Error("Invalid motion window " + name);
    if (
      t.kind === "speech" &&
      t.cues.some(
        ({ time }, i) =>
          time > duration / (t.repeat ?? 1) + 1e-7 || time <= (t.cues[i - 1]?.time ?? -1),
      )
    )
      throw Error("Unordered or late speech cue " + name);
    ends.set(name, start + duration);
    result.set(name, { track: t, start, duration });
    visiting.delete(name);
    return start + duration;
  }
  for (const name of tracks.keys()) resolve(name);
  return source.tracks.map((t) => {
    const interval = result.get(t.id);
    if (!interval) throw Error("Missing window");
    return interval;
  });
}

/** @param score - One actor, no callbacks. Validate frame references and
 * topological dependencies before trying to resolve an object's location. */
function check(score: MotionRequest) {
  schedule(score);
  const props = score.props ?? [],
    lookup = new Map(props.map((p) => [p.id, p]));
  for (const p of props) {
    if ((p.solid || p.shape === "actor") && (p.opacity !== undefined || p.emission !== undefined))
      throw Error("Stage effects require a non-solid proxy");
    // Endpoints are display consumers sampled after FK. They cannot
    // move the frame used by an IK target or introduce a solver cycle.
    if (p.end && p.pivot) throw Error("A span already has two endpoint anchors");
    if (p.end && (p.shape !== "cylinder" || p.solid || p.turn))
      throw Error("A span needs a non-solid cylinder without an authored rotation");
    if (p.end?.space === "prop" && !lookup.has(p.end.id ?? ""))
      throw Error("Unknown span endpoint");
    const start = p.start ?? 0;
    if (start >= score.duration || start + (p.duration ?? 0) > score.duration + 1e-7)
      throw Error("Invalid prop window " + p.id);
  }
  if (lookup.size !== props.length) throw Error("Duplicate prop");
  if (props.filter((p) => p.shape === "actor").length > 4) throw Error("Partner budget exceeded");
  for (const entry of [...props, ...score.tracks]) {
    if (!("target" in entry)) continue;
    let t = entry.target;
    const seen = new Set<string>();
    while (t.space === "prop") {
      const p = lookup.get(t.id ?? "");
      if (!p || seen.has(p.id)) throw Error("Unknown or cyclic prop frame " + entry.id);
      seen.add(p.id);
      t = p.target;
    }
    if ("kind" in entry && entry.kind === "reach" && t.space === "joint" && t.id === entry.joint)
      throw Error("Effector targets its own follower " + entry.id);
  }
  for (const p of props)
    if (p.actor) {
      if (p.shape !== "actor") throw Error("Only actor frames carry a second program");
      check(p.actor);
    }
}
/** @param input - Untrusted parsed JSON or a programmatically authored score.
 * @returns An owned copy. Bound the input walk before allocating validator
 * errors, including the case of a cyclic JavaScript object from a plugin. */
export function decodeMotion(input: unknown): MotionRequest {
  let nodes = 0;
  function budget(v: unknown, depth: number) {
    if (++nodes > 65536 || depth > 24) throw Error("Motion input exceeds structural budget");
    if (v && typeof v === "object") {
      const proto: unknown = Object.getPrototypeOf(v);
      if (!Array.isArray(v) && proto !== Object.prototype && proto !== null)
        throw Error("Only JSON objects can be animated");
      for (const [key, child] of Object.entries(v)) {
        if (key.length > 128 || Object.hasOwn(Object.prototype, key))
          throw Error("Invalid JSON key");
        budget(child, depth + 1);
      }
    } else if (
      v === undefined ||
      typeof v === "function" ||
      typeof v === "symbol" ||
      (typeof v === "string" && v.length > 256)
    )
      throw Error("Expected bounded JSON values");
  }
  budget(input, 0);
  const result = scene.safeParse(input);
  if (!result.success) {
    const first = result.error.issues[0];
    throw Error((first?.path.join(".") || "motion") + ": " + (first?.message ?? "Invalid input"));
  }
  // Zod adds undefined to optional fields in its inferred type. The JSON
  // pass above expressly excludes it, including from nested object values.
  const score = result.data as MotionRequest;
  check(score);
  return score;
}
