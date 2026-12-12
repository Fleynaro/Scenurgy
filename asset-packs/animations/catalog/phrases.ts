import type {
  MotionPath,
  MotionProp,
  MotionTarget,
  MotionValue,
  MotionVec,
} from "@scenurgy/asset-sdk";
import { arc, flow, paint, prop } from "./authoring";

/** One reference pose on a normalized score clock. T is any set of
 * measurements, not a list of roles or a catalogue of permitted motions. */
export type Key<T> = readonly [phase: number, sample: T];

/** @param keys - Ordered rehearsal marks in [0,1].
 * @returns An authoring-time projection. Reuse the same clock for a
 * torso and a held frame without storing callbacks in the request. Each
 * projected scalar uses monotone tangents to avoid overshoot at a hold. */
export function phrase<T>(keys: readonly Key<T>[]) {
  const value = (read: (mark: T) => number): MotionValue =>
    flow(...keys.map(([u, mark]) => [u, read(mark)] as const));
  const path = (read: (mark: T) => MotionVec): MotionPath => [
    value((m) => read(m)[0]),
    value((m) => read(m)[1]),
    value((m) => read(m)[2]),
  ];
  return { value, path };
}

/** @param id - Stable name in the actor's prop namespace.
 * @param target - Local attachment, e.g. an illuminated contact.
 * @param at - Peak as a fraction of the entire score.
 * @param duration - Total seconds, used to keep short cues at film speed.
 * @param size - Full spans of the luminous accent in metres.
 * @returns A seekable display-only pulse. Rise in 40 ms (one film frame),
 * then lose brightness before the last 140 ms of coverage decays. */
export function flare(
  id: string,
  target: MotionTarget,
  at: number,
  duration: number,
  size: MotionVec,
): MotionProp {
  const before = Math.max(0, at - 0.04 / duration),
    after = Math.min(1, at + 0.14 / duration);
  return {
    ...prop(id, "sphere", size, paint.amber, target),
    opacity: arc([before, 0], [at, 1], [after, 0]),
    emission: arc([before, 0], [at, 4], [after, 0.2]),
  };
}
