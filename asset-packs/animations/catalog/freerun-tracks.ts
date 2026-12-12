import type { MotionPath, MotionValue, MotionVec } from "@scenurgy/asset-sdk";
import { arc, face, fit, grip, paint, prop, world } from "./authoring";
import { sides } from "./stunt-tracks";

/** Local XYZ joint deltas, in radians on the score's normalized clock. */
type Channels = Record<string, MotionPath>;

/** @param pitch - Common shoulder swing, negative toward +Z.
 * @param spread - Magnitude of outward abduction on each side, in radians.
 * @param bend - Common negative elbow flexion.
 * @returns Mirrored arm channels. Spread is signed independently of pitch so
 * the hands can clear a tucked knee without changing the timing of the swing. */
export function arms(pitch: MotionValue, spread: number, bend: MotionValue): Channels {
  return {
    leftUpperArm: [pitch, 0, spread],
    rightUpperArm: [pitch, 0, -spread],
    leftForearm: [bend, 0, 0],
    rightForearm: [bend, 0, 0],
  };
}

/** @param pitch - Hip swing, negative to raise the thighs.
 * @param knee - Positive knee flexion.
 * @param spread - Signed magnitude of lateral opening per thigh in radians.
 * @param foot - Ankle pitch in radians. Slight extension helps the toes trail.
 * @returns Free channels for both legs, below any stage-space support pins. */
export function legs(pitch: MotionValue, knee: MotionValue, spread = 0.09, foot = -0.13): Channels {
  return {
    leftThigh: [pitch, 0, spread],
    rightThigh: [pitch, 0, -spread],
    leftShin: [knee, 0, 0],
    rightShin: [knee, 0, 0],
    leftFoot: [foot, 0, 0],
    rightFoot: [foot, 0, 0],
  };
}

/** @param phase - Normalized peak of the effort. Leave a fifth of the take to recover.
 * @returns A preparatory squint, exhalation and two open balancing hands. */
export function effort(phase: number) {
  const breath = arc([phase - 0.18, 0.11], [phase, 0.49], [phase + 0.2, 0.13]);
  return [
    face({ browDownLeft: 0.54, browDownRight: 0.48, jawOpen: breath }),
    ...sides.map(([side]) => grip(side, 0.12, { spread: breath })),
  ];
}

/** @param id - Editable preview landmark.
 * @param top - Surface centre in reference metres.
 * @param size - Full width, thickness and depth in metres.
 * @param color - sRGB preview paint.
 * @returns A platform with its top at the rehearsal level on the 1.76 m rig. */
export function deck(
  id: string,
  [x, y, z]: MotionVec,
  size: MotionVec,
  color: string = paint.teal,
) {
  return prop(id, "box", size, color, fit(world(x, y - size[1] / 2, z)));
}
