import { mechanicalWalker } from "./mechanical";
export { walkerLegs } from "./mechanical";
import { sprawl } from "./crocodilians";
import { undulation } from "./snakes";
import { birdFlight } from "./birds";
import type { AssetRig, MotionClip, RigJoint } from "@scenurgy/asset-sdk";
import { AnimalMotion, type Locomotion } from "./score";
import { quadruped } from "./quadrupeds";
export { sprawl, undulation, birdFlight, quadruped, AnimalMotion, type Locomotion };
export const animalMotions = [birdFlight, sprawl, undulation, quadruped, mechanicalWalker()].map(
  (spec) => new AnimalMotion(spec),
);
/** @param program - Solver. @param rig - Actual rest lengths.
 * @param presentation - Models can resample walking at higher frequency;
 * a v1 World recipe retains its original key count and fixed-body stride.
 * @returns Wrap-safe inspector clips from editable scores. Omit constant
 * tracks. Manual face coefficients remain separate from skeletal poses. */
function clips(
  program: AnimalMotion,
  rig: AssetRig,
  presentation = false,
  steps = 96,
): MotionClip[] {
  return program.presets.slice(0, 3).map(({ id, name, request }) => {
    const score = program.compile(rig, request),
      // Extra gait samples bound native track interpolation drift at
      // stance transitions. Other gestures and legacy clips keep their cost.
      samples = presentation && request.tracks.some((t) => t.kind === "gait") ? steps : 32;
    // Stream to the final Float32 buffers rather than retaining 97 complete
    // FK poses plus a flattened JS number array for every key stream.
    const turns = rig.joints.map(() => new Float32Array(4 * (samples + 1)));
    const moves = new Map<number, Float32Array>();
    for (let i = 0; i <= samples; i++) {
      const frame = score.sample((i / samples) * request.duration);
      for (const [joint, rotations] of turns.entries()) {
        const q = frame.rotations[joint],
          p = frame.translations[joint];
        if (!q || !p) throw Error("Incomplete animal pose");
        rotations.set(q, i * 4);
        // Only moving joints need a translation track. Earlier keys were
        // neutral, so the array's implicit zero prefix is their exact value.
        if (p[0] || p[1] || p[2]) {
          let positions = moves.get(joint);
          if (!positions) {
            positions = new Float32Array(3 * (samples + 1));
            moves.set(joint, positions);
          }
          positions.set(p, i * 3);
        }
      }
    }
    const tracks = turns.flatMap((rotations, joint) => {
      const translations = moves.get(joint);
      if (!translations && !rotations.some((v, i) => i % 4 !== 3 && Math.abs(v) > 1e-6)) return [];
      return [{ joint, rotations, ...(translations ? { translations } : {}) }];
    });
    return { id, label: name, duration: request.duration, tracks };
  });
}
/** @param rig - Built inspector skeleton. @returns A new set of
 * native playback keys for Models only. Don't rewrite persisted clip
 * buffers or pay another resampling pass for unaffected axial rigs. */
export function locomotionClips(rig: AssetRig): readonly MotionClip[] {
  const provider = animalMotions.find((motion) => motion.supportsRig(rig));
  return provider?.hasPresentationStride ? clips(provider, rig, true) : rig.clips;
}
/** @param joints - Parent-first palette. @param stature - Reference length.
 * @param radius - Portrait radius. @param spec - Anatomy capability. */
export function animalRig(
  joints: readonly RigJoint[],
  stature: number,
  radius: number,
  spec: Locomotion,
): AssetRig {
  const joint = joints.findIndex((j) => j.id === "head"),
    head = joints[joint];
  if (!head) throw Error("Missing portrait joint");
  const rig: AssetRig = {
    joints,
    stature,
    focus: { joint, at: head.at, radius },
    clips: [],
    channelSet: "Animal",
    channels: ["jawOpen", "tongueOut", "eyeBlinkLeft", "eyeBlinkRight"],
    expressions: [
      { label: "Pant", values: { jawOpen: 0.82, tongueOut: 0.96 } },
      { label: "Open", values: { jawOpen: 1 } },
      { label: "Blink", values: { eyeBlinkLeft: 1, eyeBlinkRight: 1 } },
      { label: "Wink", values: { eyeBlinkLeft: 1 } },
    ],
  };
  const retained = spec.registeredStride ? { ...spec, stride: spec.registeredStride } : spec;
  return { ...rig, clips: clips(new AnimalMotion(retained), rig) };
}

/** @param rig - Mechanical palette with no inherited animal face or tail.
 * @param period - Seconds per pass. @param stride - Travel in statures.
 * @param lift - Clearance in statures. @returns Native keys for Animate;
 * the editor independently compiles editable scores through the same solver. */
export function walkerClips(
  rig: AssetRig,
  period: number,
  stride: number,
  lift: number,
): MotionClip[] {
  return clips(new AnimalMotion(mechanicalWalker(period, stride, lift)), rig, true, 288);
}
