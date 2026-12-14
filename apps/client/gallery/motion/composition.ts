import type { MotionProgram, MotionRequest, MotionTarget, MotionTrack } from "@scenurgy/asset-sdk";

/** @param score - Already admitted input.
 * @param program - The provider's resolved windows. Changes to score length must not
 * stretch existing tracks, change speech timing or move the end of a sync dependency.
 * @returns Tracks whose omitted duration has been fixed to its original value. */
function lockWindows(score: MotionRequest, program: MotionProgram): MotionTrack[] {
  const windows = new Map(program.intervals?.map((w) => [w.track.id, w.duration]));
  return score.tracks.map((track) => {
    if (track.duration !== undefined) return track;
    const duration = windows.get(track.id);
    if (duration === undefined && track.sync)
      throw Error("Resolve synchronized durations before composing.");
    return { ...track, duration: duration ?? score.duration - (track.start ?? 0) };
  });
}

/** @param first - Current score. @param current - Its compiled intervals.
 * @param second - Installed additional requirements. @param extra - Its compiled intervals.
 * @param offset - Placement of the second score in seconds from the beginning of the first.
 * @returns A candidate composition for provider validation. Seed and actor bindings live
 * at score scope. Props, partner windows and
 * markers can be offset. Rename references within the incoming scope only. */
export function combine(
  first: MotionRequest,
  current: MotionProgram,
  second: MotionRequest,
  extra: MotionProgram,
  offset: number,
): MotionRequest {
  const roles = { ...first.roles };
  for (const [role, joint] of Object.entries(second.roles ?? {})) {
    if (roles[role] !== undefined && roles[role] !== joint) throw Error("Conflicting role " + role);
    roles[role] = joint;
  }
  const taken = new Set(
    [...first.tracks, ...(first.events ?? []), ...(first.props ?? [])].map((v) => v.id),
  );
  let n = 1;
  const incoming = [...second.tracks, ...(second.events ?? []), ...(second.props ?? [])];
  while (incoming.some((v) => taken.has("L" + String(n) + "." + v.id))) n++;
  const id = (name: string) => "L" + String(n) + "." + name;
  const target = (value: MotionTarget): MotionTarget =>
    value.space === "prop" && value.id ? { ...value, id: id(value.id) } : value;
  const tracks = lockWindows(second, extra).map((t) => {
    const copy = { ...t, id: id(t.id) };
    // A sync offset is already measured relative to its named track or event.
    // Only independent starts and absolute markers receive the shift.
    if (t.sync) copy.sync = id(t.sync);
    else copy.start = (t.start ?? 0) + offset;
    if ("target" in copy) copy.target = target(copy.target);
    return copy;
  });
  return {
    ...first,
    roles,
    duration: Math.max(first.duration, offset + second.duration),
    tracks: [...lockWindows(first, current), ...tracks],
    events: [
      ...(first.events ?? []),
      ...(second.events ?? []).map((e) => ({ id: id(e.id), time: e.time + offset })),
    ],
    props: [
      ...(first.props ?? []).map((p) => ({
        ...p,
        duration: p.duration ?? first.duration - (p.start ?? 0),
      })),
      ...(second.props ?? []).map((p) => ({
        ...p,
        id: id(p.id),
        target: target(p.target),
        start: offset + (p.start ?? 0),
        duration: p.duration ?? second.duration - (p.start ?? 0),
      })),
    ],
  };
}

/** @param draft - Full validated score. @param index - Selected layer.
 * @returns A new layer with a separate ID, retaining the same timing references. */
export function duplicate(draft: MotionRequest, index: number): MotionRequest {
  const track = draft.tracks[index];
  if (!track) throw Error("Select a track first.");
  let i = 1;
  const names = new Set([...draft.tracks, ...(draft.events ?? [])].map((t) => t.id));
  while (names.has("copy" + String(i))) i++;
  return { ...draft, tracks: [...draft.tracks, { ...track, id: "copy" + String(i) }] };
}
