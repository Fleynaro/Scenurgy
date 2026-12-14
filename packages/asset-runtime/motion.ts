import type {
  AssetRig,
  MotionProgram,
  MotionFrame,
  MotionObservation,
  MotionProvider,
  MotionRequest,
} from "@scenurgy/asset-sdk";
import { canonicalHash } from "@scenurgy/contracts";

/** A presentation checkpoint references a durable rig recipe supplied by
 * the host. Its reconstruction does not call a World action or emit events. */
export interface MotionCheckpoint {
  readonly provider: string;
  readonly version: string;
  readonly rigRecipe: string;
  readonly binding: string;
  readonly request: MotionRequest;
  readonly cursor: number;
  readonly observations: readonly MotionObservation[];
}

/** @param rig - Current validated palette. @returns Digest of every rig
 * input the procedural adapter reads, excluding unrelated embedded clips. */
function binding(rig: AssetRig) {
  return canonicalHash({
    joints: rig.joints,
    stature: rig.stature ?? null,
    channels: rig.channels,
    channelSet: rig.channelSet ?? null,
    focus: rig.focus,
  });
}
/** @param provider - Trusted installation. @param rig - Current palette.
 * @param rigRecipe - Exact asset identity, never an editor display name.
 * @param request - Authoring input. @param cursor - Seconds at the host tick.
 * @param observations - Dynamic world-space anchors at that same tick.
 * @returns Detached, replayable presentation data for a single tick. */
export async function checkpointMotion(
  provider: MotionProvider,
  rig: AssetRig,
  rigRecipe: string,
  request: MotionRequest,
  cursor: number,
  observations: readonly MotionObservation[] = [],
): Promise<MotionCheckpoint> {
  const score = provider.decode(request);
  if (!rigRecipe || !Number.isFinite(cursor) || cursor < 0 || cursor > score.duration)
    throw Error("Invalid motion checkpoint");
  const snapshot = structuredClone(observations);
  provider.compile(rig, score).sample(cursor, 0, snapshot);
  return {
    provider: provider.id,
    version: provider.version,
    rigRecipe,
    binding: await binding(rig),
    request: score,
    cursor,
    observations: snapshot,
  };
}
/** @param providers - Trusted installed editions. @param rig - Rebuilt palette.
 * @param recipe - Resolved host asset digest. @param data - Captured marker.
 * @returns A program and its exact sample. Later ticks require their own
 * input snapshots. Previously passed events stay informational only. */
export async function restoreMotion(
  providers: readonly MotionProvider[],
  rig: AssetRig,
  recipe: string,
  data: MotionCheckpoint,
) {
  const candidates = providers.filter((p) => p.id === data.provider && p.version === data.version);
  const provider = candidates[0];
  if (
    !provider ||
    candidates.length !== 1 ||
    !recipe ||
    recipe !== data.rigRecipe ||
    (await binding(rig)) !== data.binding
  )
    throw Error("Unavailable or ambiguous motion binding");
  const request = provider.decode(data.request);
  if (!Number.isFinite(data.cursor) || data.cursor < 0 || data.cursor > request.duration)
    throw Error("Invalid motion cursor");
  const program = provider.compile(rig, request);
  return { program, frame: program.sample(data.cursor, 0, data.observations) };
}

/** Display-only item. The host knows which gameplay interactions require a
 * fresh pose. The scheduler also recognizes declared tracks conservatively. */
export interface MotionActor {
  readonly id: string;
  readonly program: MotionProgram;
  readonly time: number;
  readonly lod: 0 | 1 | 2;
  readonly observations?: readonly MotionObservation[];
  readonly critical?: boolean;
}
/** @param program - Compiled windows, if a provider exposes them.
 * @returns True for any motion which may be carrying a contact through
 * the current tick. Unknown providers are never silently decimated. */
function protectedMotion(program: MotionProgram) {
  return (
    program.requiresExactSampling ||
    (program.intervals?.some(
      ({ track: t }) => t.kind === "gait" || t.kind === "reach" || t.kind === "grip" || t.hard,
    ) ??
      true)
  );
}

/** Schedule a bounded set of concurrently visible actors. This class owns
 * no GPU state. Call once per render tick and dispose with the residency
 * lease. A fresh map retires actors which left the visible batch. */
export class MotionBatch {
  private previous = new Map<
    string,
    { program: MotionProgram; lod: number; frame: MotionFrame; exact: boolean; requested: number }
  >();
  /** @param actors - Current residents, uniquely named within this batch.
   * @param pressure - [0,1] fraction of display budget under contention.
   * @param signal - Cooperative cancellation between actors.
   * @returns Display samples and the number of fresh evaluations. Reverse
   * seek, LOD change, programme replacement and live anchors bypass reuse.
   * Never reuse old frames to decide authoritative actions. */
  sample(actors: readonly MotionActor[], pressure = 0, signal?: AbortSignal) {
    if (!Number.isFinite(pressure) || pressure < 0 || pressure > 1)
      throw Error("Invalid motion pressure");
    const next: typeof this.previous = new Map(),
      frames = new Map<string, MotionFrame>();
    let evaluated = 0;
    signal?.throwIfAborted();
    for (const actor of actors) {
      signal?.throwIfAborted();
      const { id, program, lod, time, observations } = actor;
      if (!Number.isFinite(time) || next.has(id)) throw Error("Invalid or duplicate visible actor");
      const old = this.previous.get(id);
      const exact = !!actor.critical || !!observations?.length || protectedMotion(program);
      const hz = (lod === 0 ? 60 : lod === 1 ? 30 : 15) / (1 + pressure);
      let frame: MotionFrame;
      if (
        !exact &&
        old &&
        !old.exact &&
        old.program === program &&
        old.lod === lod &&
        time >= old.requested &&
        time >= old.frame.time &&
        time - old.frame.time < 1 / hz
      )
        frame = old.frame;
      else {
        frame = program.sample(time, lod, observations);
        evaluated++;
      }
      next.set(id, { program, lod, frame, exact, requested: time });
      frames.set(id, frame);
    }
    this.previous = next;
    return { frames, evaluated };
  }
  /** Drop all retained samples and borrowed program references on scene exit. */
  dispose() {
    this.previous.clear();
  }
}

/** Resolve a cue in a second, clock-aligned score from an observed contact.
 * @param provider - Validator for the follow-up. The driver can use any provider.
 * @param response - Unsynchronized score with tracks referring to markerId.
 * @param markerId - New marker to store in the replayable response.
 * @param targetId - Particular driver effector, never just "any hand".
 * @param current - Exact sample, including external observations at this tick.
 * @param previous - Previous exact sample on this forward pass, if one exists.
 * @returns A detached, validated score on contact onset, otherwise undefined.
 * No repeated trigger during a hold. Use the returned data for reverse seeks.
 * Transactions and gameplay events are deliberately outside this adapter. */
export function cueOnContact(
  provider: MotionProvider,
  response: MotionRequest,
  markerId: string,
  targetId: string,
  current: MotionFrame,
  previous?: MotionFrame,
): MotionRequest | undefined {
  if (previous && previous.time >= current.time) return;
  const active = (frame: MotionFrame) =>
    frame.targets.some((target) => target.id === targetId && target.contact);
  if (!active(current) || (previous && active(previous))) return;
  return provider.decode({
    ...response,
    events: [...(response.events ?? []), { id: markerId, time: current.time }],
  });
}

/** Signed local head demand. Positive yaw turns +Z toward +X; positive pitch looks up.
 * The joint address prevents a saved input from migrating to a different articulated part. */
export interface RigLook {
  readonly joint: string;
  readonly yaw: number;
  readonly pitch: number;
}

/** @param rig - The installed, validated rig, not a camera target.
 * @param look - Absolute signed controls in [-1, 1].
 * @returns Local XYZW offset. Postmultiply the current sample once: q_pose * q_look.
 * No root, animation clock or prior answer participates in this signal. */
export function sampleRigLook(
  rig: AssetRig,
  look: RigLook,
): readonly [number, number, number, number] {
  const { attention } = rig;
  if (
    !attention ||
    look.joint !== attention.joint ||
    !Number.isFinite(look.yaw) ||
    Math.abs(look.yaw) > 1 ||
    !Number.isFinite(look.pitch) ||
    Math.abs(look.pitch) > 1
  )
    throw new RangeError("Invalid head orientation");
  const x = (-look.pitch * attention.pitch) / 2;
  const y = (look.yaw * attention.yaw) / 2;
  // Hamilton product Y * X turns in the authored frame, then pitches about
  // the already turned lateral axis, without an extra world-space roll.
  return [
    Math.cos(y) * Math.sin(x),
    Math.sin(y) * Math.cos(x),
    -Math.sin(y) * Math.sin(x),
    Math.cos(y) * Math.cos(x),
  ];
}
