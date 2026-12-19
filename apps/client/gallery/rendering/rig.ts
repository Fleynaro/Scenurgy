import { chartNormalTransport } from "./morph-chart-normals";
import { sampleRigLook, type RigLook } from "@scenurgy/asset-runtime";
import { Animation } from "@babylonjs/core/Animations/animation";
import { AnimationGroup } from "@babylonjs/core/Animations/animationGroup";
import { Bone } from "@babylonjs/core/Bones/bone";
import { Skeleton } from "@babylonjs/core/Bones/skeleton";
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { Matrix, Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import type {
  AssetRig,
  GalleryMesh,
  MotionClip,
  MotionFrame,
  VertexMorph,
} from "@scenurgy/asset-sdk";

/** Smooth Hermite interpolation with zero derivative on both sides of each
 * authored viseme. The manual expression remains independently adjustable;
 * compose positive weights without exceeding one. */
export function sampleClipFace(
  clip: MotionClip | undefined,
  phase: number,
  manual: PreviewPose["weights"],
) {
  const keys = clip?.faceKeys;
  if (!keys?.length) return manual;
  let idx = 1;
  while (idx < keys.length - 1 && keys[idx]!.phase < phase) idx++;
  const a = keys[idx - 1]!,
    b = keys[idx]!,
    t = (phase - a.phase) / (b.phase - a.phase),
    blend = t * t * (3 - 2 * t);
  const result: Record<string, number> = { ...manual };
  for (const k of new Set([...Object.keys(a.values), ...Object.keys(b.values)])) {
    const existing = manual[k] ?? 0,
      lo = a.values[k] ?? 0,
      hi = b.values[k] ?? 0;
    result[k] = existing + (1 - existing) * (lo + (hi - lo) * blend);
  }
  return result;
}
/** Stable controls survive a rebuild. No vertex, track or Babylon object crosses that boundary. */
export interface PreviewPose {
  /** Pack-local motion ID. Null selects the bind pose. */ readonly clip: string | null;
  /** Normalized time, including the last frame for manual inspection. */ readonly phase: number;
  /** Advance while this preview is visible. */ readonly playing: boolean;
  /** Additive gaze in authored head space. Null clears only this layer. */ readonly look?: RigLook | null;
  /** Positive multiple of the authored rate. */ readonly speed: number;
  /** Absolute coefficients in [0,1]. An absent channel is neutral. */
  readonly weights: Readonly<Record<string, number>>;
}

/** Only draws carrying sparse targets need a dynamic position and normal buffer. */
interface MorphDraw {
  /** Indexed immutable rest geometry. */ readonly source: GalleryMesh;
  /** Part of this preview. */ readonly mesh: Mesh;
  /** Shared channel names can affect multiple material splits. */ readonly morphs: readonly VertexMorph[];
  readonly transport: ReturnType<typeof chartNormalTransport>;
  /** Reused scratch streams in the undeformed skeleton frame. */ readonly positions: Float32Array;
  readonly normals: Float32Array;
}

/**
 * @param draw - One material split with at least one changed coefficient.
 * @param weights - Complete expression, evaluated from rest to avoid cumulative drift.
 * Accumulate sparse offsets before GPU skinning. Even on devices without texture-backed
 * morphs, all active channels can contribute together without recompiling a shader.
 */
function deform(
  { source, mesh, morphs, positions, normals, transport }: MorphDraw,
  weights: PreviewPose["weights"],
): void {
  positions.set(source.positions);
  let active = false;
  for (const { channel, modulator, vertices, deltas } of morphs) {
    // A corrective target contributes only when both of its input channels are active.
    const weight =
      (weights[channel] ?? 0) * (modulator === undefined ? 1 : (weights[modulator] ?? 0));
    if (!weight) continue;
    active = true;
    let i = 0;
    for (const vertex of vertices) {
      const start = vertex * 3;
      for (let axis = 0; axis < 3; axis++) {
        const k = start + axis;
        positions[k] = (positions[k] ?? 0) + weight * (deltas[i++] ?? 0);
      }
    }
  }
  if (!active && source.normals) normals.set(source.normals);
  else if (transport) transport(positions, normals);
  else
    VertexData.ComputeNormals(positions, source.indices, normals, { useRightHandedSystem: true });
  mesh.updateVerticesData(VertexBuffer.PositionKind, positions);
  mesh.updateVerticesData(VertexBuffer.NormalKind, normals);
}

/**
 * @param skeleton - Parent-first skeleton with local translations and identity rest rotations.
 * @param clip - Checked XYZW rotations and optional XYZ metre offsets including both endpoints.
 * @returns A native group on one time base, even if tracks have differing sample counts.
 * Frames are seconds at 1 fps. Babylon interpolates fractional frames, including quaternion SLERP.
 * The viewer supplies the time to make pause, seek and resumption independent of the World clock.
 */
function motion(skeleton: Skeleton, clip: MotionClip): AnimationGroup {
  const group = new AnimationGroup(clip.id, skeleton.getScene());
  for (const { joint, rotations, translations, rotationTimes, translationTimes } of clip.tracks) {
    const bone = skeleton.bones[joint];
    if (!bone) {
      group.dispose();
      throw new RangeError("Motion target outside the skeleton.");
    }
    const count = rotations.length / 4;
    // Preserve exact source timestamps. The final float32 key represents
    // clip.duration even if this number was authored at double precision.
    const seconds = (index: number, times: Float32Array | undefined) =>
      times
        ? index === times.length - 1
          ? clip.duration
          : Number(times[index])
        : clip.duration * (index / (count - 1));
    const turn = new Animation(
      bone.name,
      "rotationQuaternion",
      1,
      Animation.ANIMATIONTYPE_QUATERNION,
    );
    turn.setKeys(
      Array.from({ length: count }, (_, i) => ({
        frame: seconds(i, rotationTimes),
        value: Quaternion.FromArray(rotations, 4 * i),
      })),
    );
    group.addTargetedAnimation(turn, bone);
    if (translations) {
      const rest = bone.getRestMatrix().getTranslation();
      const move = new Animation(bone.name, "position", 1, Animation.ANIMATIONTYPE_VECTOR3);
      move.setKeys(
        Array.from({ length: translationTimes?.length ?? count }, (_, i) => ({
          frame: seconds(i, translationTimes),
          value: Vector3.FromArray(translations, 3 * i).addInPlace(rest),
        })),
      );
      group.addTargetedAnimation(move, bone);
    }
  }
  return group.start(true).pause();
}

/** One isolated native skeleton. A paused Babylon group is sampled by the gallery RAF clock. */
export class RigPlayer {
  /** The single native skin shared across all weighted draws. */
  private readonly skeleton: Skeleton;
  /** Draws affected by a change to expression coefficients. */
  private readonly targets: MorphDraw[] = [];
  /** Native keys exist only for the selected motion. */
  private group: AnimationGroup | undefined;
  /** Presentation settings change on input only. Time advances without React updates. */
  private controls: Omit<PreviewPose, "phase"> = {
    clip: null,
    playing: false,
    speed: 1,
    weights: {},
  };
  /** Procedural playback temporarily owns the same skin. Keep clip controls intact for Animate. */
  private solved = false;
  /** Last uploaded facial deltas, independent of which pose source painted them. */
  private expression: PreviewPose["weights"] = {};
  /** Native setters copy these values. Reuse the scratch pair across joints and frames. */
  private readonly offset = Vector3.Zero();
  private readonly rotation = Quaternion.Identity();
  private phase = 0;
  /** Cache the installed target, never infer permission from the portrait point.
   * Babylon setters copy scratch quaternions, so we never edit shared clip keys. */
  private readonly head: Bone | undefined;
  private readonly lookOffset = Quaternion.Identity();
  private readonly unsteered = Quaternion.Identity();
  private steering = false;
  /** Single optional timeline consumer. Dropped on replacement or inspector close. */
  private timeline: ((phase: number) => void) | undefined;

  /**
   * @param scene - Owning right-handed gallery scene.
   * @param rig - Worker-validated joint graph, clips and channel vocabulary.
   * @param draws - Uploaded meshes paired with their immutable source streams.
   * @param invalidate - Request a paint and refresh the otherwise static shadow map.
   * @param previous - Snapshot from the same builder before a parameter or LOD edit.
   */
  constructor(
    scene: Scene,
    readonly rig: AssetRig,
    draws: readonly { source: GalleryMesh; mesh: Mesh }[],
    private readonly invalidate: () => void,
    previous?: PreviewPose,
  ) {
    this.skeleton = new Skeleton("Preview", "preview", scene);
    try {
      for (const { id, parent, at } of rig.joints) {
        const offset = Vector3.FromArray(at);
        const origin = rig.joints[parent];
        if (origin) offset.subtractInPlace(Vector3.FromArray(origin.at));
        // Bind and inverse bind come from the same hierarchy in metres. No handedness conversion.
        new Bone(
          id,
          this.skeleton,
          this.skeleton.bones[parent] ?? null,
          Matrix.Translation(offset.x, offset.y, offset.z),
        );
      }
      if (rig.attention) {
        this.head = this.skeleton.bones.find((bone) => bone.name === rig.attention?.joint);
        if (!this.head?.getParent()) throw new RangeError("Missing head articulation");
      }
      for (const { mesh, source } of draws) {
        const skin = source.skin;
        if (!skin) continue;
        mesh.setVerticesData(VertexBuffer.MatricesIndicesKind, skin.indices);
        mesh.setVerticesData(VertexBuffer.MatricesWeightsKind, skin.weights);
        mesh.skeleton = this.skeleton;
        // Bind-pose boxes can lie outside the frustum even as a joint moves into a close-up.
        mesh.alwaysSelectAsActiveMesh = true;
        if (skin.morphs.length) {
          this.targets.push({
            source,
            mesh,
            morphs: skin.morphs,
            transport: chartNormalTransport(source),
            positions: new Float32Array(source.positions.length),
            normals: new Float32Array(source.positions.length),
          });
        }
      }
      if (previous) {
        const clip = rig.clips.some((c) => c.id === previous.clip) ? previous.clip : null;
        const weights = Object.fromEntries(
          Object.entries(previous.weights).filter(([name]) => rig.channels.includes(name)),
        );
        const { look, ...rest } = previous;
        this.set({
          ...rest,
          clip,
          weights,
          ...(look && look.joint === rig.attention?.joint && { look }),
        });
      }
    } catch (error) {
      this.dispose();
      throw error;
    }
  }

  /**
   * @param point - Reused output for the inspection target in current asset metres.
   * @param up - Optional receiver for the posed focus up axis.
   * @param forward - Optional receiver for its +Z forward axis.
   * Skin one point before the render pass. The inverse bind takes the declared centre
   * into joint space, then local matrices carry it through each animated ancestor.
   * Reading the previous frame's bone texture here would lag one sample after a seek.
   */
  focusToRef(point: Vector3, up?: Vector3, forward?: Vector3): void {
    const { at, joint } = this.rig.focus;
    point.set(...at);
    up?.set(0, 1, 0);
    forward?.set(0, 0, 1);
    if (joint === undefined) return;
    let bone: Bone | null = this.skeleton.bones[joint] ?? null;
    if (!bone) throw new RangeError("Focus target outside the skeleton.");
    Vector3.TransformCoordinatesToRef(point, bone.getAbsoluteInverseBindMatrix(), point);
    while (bone) {
      const local = bone.getLocalMatrix();
      Vector3.TransformCoordinatesToRef(point, local, point);
      // SDK bind transforms are translation-only. Orientation axes therefore
      // need no inverse bind and, unlike points, ignore the animated translations.
      if (up) Vector3.TransformNormalToRef(up, local, up);
      if (forward) Vector3.TransformNormalToRef(forward, local, forward);
      bone = bone.getParent();
    }
  }

  /** @returns A data-only snapshot suitable for a newly generated topology. */
  get pose(): PreviewPose {
    return { ...this.controls, phase: this.phase };
  }

  /** @returns Whether the viewer should request another frame. */
  get playing(): boolean {
    return !this.solved && this.controls.playing;
  }

  /**
   * @param next - Changed controls. A new clip starts at zero unless explicitly seeking.
   * Reject invalid input before changing the displayed pose. Selecting rest leaves expressions intact.
   */
  set(next: Partial<PreviewPose>): void {
    const { clip, speed, playing, weights, look } = { ...this.controls, ...next };
    const changed = clip !== this.controls.clip;
    const phase = next.phase ?? (changed ? 0 : this.phase);
    const track = this.rig.clips.find((c) => c.id === clip);
    if (clip !== null && !track) throw new RangeError("Unknown preview clip.");
    if (!Number.isFinite(phase) || phase < 0 || phase > 1 || !Number.isFinite(speed) || speed <= 0)
      throw new RangeError("Invalid preview time or speed.");
    const delta = look ? sampleRigLook(this.rig, look) : null;
    this.morph(weights);
    if (delta) this.lookOffset.set(...delta);
    if (changed || this.solved) {
      this.solved = false;
      this.group?.dispose();
      // A new clip may animate a disjoint subset of bones.
      this.steering = false;
      this.skeleton.returnToRest();
      this.group = track ? motion(this.skeleton, track) : undefined;
    }
    this.controls = {
      clip,
      speed,
      playing: playing && !!track,
      weights,
      ...(look && { look: { ...look } }),
    };
    this.sample(track ? phase : 0);
    this.invalidate();
  }

  /** @param weights - Sparse absolute coefficients. An omitted channel returns to neutral. */
  private morph(weights: PreviewPose["weights"]): void {
    if (weights !== this.expression) {
      for (const [name, value] of Object.entries(weights)) {
        if (!this.rig.channels.includes(name) || !Number.isFinite(value) || value < 0 || value > 1)
          throw new RangeError("Invalid preview channel.");
      }
      for (const draw of this.targets) {
        if (
          draw.morphs.some(
            ({ channel, modulator }) =>
              weights[channel] !== this.expression[channel] ||
              (modulator !== undefined && weights[modulator] !== this.expression[modulator]),
          )
        )
          deform(draw, weights);
      }
    }
    this.expression = weights;
  }

  /**
   * @param frame - Dense parent-local quaternion and metre deltas in this rig's joint order,
   * with facial weights on the same clock. The caller owns invalidation after the entire
   * scene (including any partners and props) has been posed.
   * Suspend native clip playback until the next set(). The absolute bind translations
   * prevent backwards scrubbing, dropped frames or a disjoint preceding clip from leaking
   * any state. Validate the complete sample before touching the previous pose.
   */
  solve({
    rotations,
    translations,
    face,
  }: Pick<MotionFrame, "rotations" | "translations" | "face">): void {
    const bones = this.skeleton.bones;
    if (rotations.length !== bones.length || translations.length !== bones.length)
      throw new RangeError("Motion palette does not match this rig.");
    for (let i = 0; i < bones.length; i++) {
      const q = rotations[i],
        p = translations[i];
      if (
        !q ||
        !p ||
        !q.every(Number.isFinite) ||
        !p.every(Number.isFinite) ||
        Math.abs(q[0] * q[0] + q[1] * q[1] + q[2] * q[2] + q[3] * q[3] - 1) > 0.001
      )
        throw new RangeError("Invalid joint transform.");
    }
    this.morph(face);
    if (!this.solved) {
      this.group?.dispose();
      this.group = undefined;
      this.solved = true;
    }
    for (let i = 0; i < bones.length; i++) {
      const bone = bones[i],
        q = rotations[i],
        p = translations[i];
      if (!bone || !q || !p) continue;
      bone.getRestMatrix().getTranslationToRef(this.offset);
      this.offset.addInPlaceFromFloats(...p);
      bone.position = this.offset;
      bone.rotationQuaternion = this.rotation.set(...q);
    }
  }

  /** @param seconds - Bounded elapsed preview time since the last paint. */
  advance(seconds: number): void {
    if (this.playing && this.group)
      this.sample((this.phase + (seconds * this.controls.speed) / this.group.to) % 1);
  }

  /** @param fraction - Normalized time in the selected clip, including either endpoint. */
  private sample(fraction: number): void {
    this.phase = fraction;
    const clip = this.rig.clips.find((c) => c.id === this.controls.clip);
    if (clip?.faceKeys) this.morph(sampleClipFace(clip, fraction, this.controls.weights));
    // A clip need not key the head. Restore its UNLAYERED rotation even for
    // a paused frame or no track, then read the fresh local sample exactly once.
    // Procedural solve() remains absolute and owns its entire separate palette.
    const head = this.head;
    if (head && this.steering) head.rotationQuaternion = this.unsteered;
    this.group?.goToFrame(fraction * this.group.to);
    this.steering = !!this.controls.look;
    if (head && this.steering) {
      this.unsteered.copyFrom(head.rotationQuaternion);
      this.unsteered.multiplyToRef(this.lookOffset, this.rotation);
      head.rotationQuaternion = this.rotation;
    }
    this.timeline?.(fraction);
  }

  /** @param listener - Paint only the timeline without rerendering every expression control.
   * @returns Detach this listener when the current tab closes. */
  watch(listener: (phase: number) => void): () => void {
    this.timeline = listener;
    listener(this.phase);
    return () => {
      if (this.timeline === listener) this.timeline = undefined;
    };
  }

  /** Viewer owns meshes. Release the independent clock, native animations and bone texture. */
  dispose(): void {
    this.timeline = undefined;
    this.group?.dispose();
    this.skeleton.dispose();
  }
}
