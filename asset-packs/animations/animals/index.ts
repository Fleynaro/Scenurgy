import { sprawl } from "./crocodilians";
import { undulation } from "./snakes";
import { birdFlight } from "./birds";
import type { AssetRig, MotionClip, RigJoint } from "@scenurgy/asset-sdk";
import { AnimalMotion, type Locomotion } from "./score";
import { quadruped } from "./quadrupeds";
export { sprawl, undulation, birdFlight, quadruped, AnimalMotion, type Locomotion };
export const animalMotions = [birdFlight, sprawl, undulation, quadruped].map(
  (spec) => new AnimalMotion(spec),
);
/** @param program - Solver. @param rig - Actual rest lengths.
 * @returns Wrap-safe inspector clips from editable scores. Omit constant
 * tracks. Manual face coefficients remain separate from skeletal poses. */
function clips(program: AnimalMotion, rig: AssetRig): MotionClip[] {
  return program.presets.slice(0, 3).map(({ id, name, request }) => {
    const score = program.compile(rig, request),
      samples = 32;
    const frames = Array.from({ length: samples + 1 }, (_, i) =>
      score.sample((i / samples) * request.duration),
    );
    const tracks = rig.joints.flatMap((_, joint) => {
      const rotations = new Float32Array(frames.flatMap((f) => f.rotations[joint] ?? []));
      const positions = new Float32Array(frames.flatMap((f) => f.translations[joint] ?? []));
      const moves = positions.some((v) => v !== 0);
      if (!moves && !rotations.some((v, i) => i % 4 !== 3 && Math.abs(v) > 1e-6)) return [];
      return [{ joint, rotations, ...(moves ? { translations: positions } : {}) }];
    });
    return { id, label: name, duration: request.duration, tracks };
  });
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
  return { ...rig, clips: clips(new AnimalMotion(spec), rig) };
}
