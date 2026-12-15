import type { AssetRig, RigJoint } from "@scenurgy/asset-sdk";
import { previewClips } from "@scenurgy/animations-pack/clips";
import { usesStudio } from "./base/edition";
import { headHeight, type Human } from "./parameters";

/** Coefficients follow ARFaceAnchor.BlendShapeLocation. Laterality always
 * belongs to the actor, so the viewer sees its left eye on screen right.
 * Keep this order independent of the first nonzero vertex in any mesh. */
export const faceChannels = [
  "browDownLeft",
  "browDownRight",
  "browInnerUp",
  "browOuterUpLeft",
  "browOuterUpRight",
  "cheekPuff",
  "cheekSquintLeft",
  "cheekSquintRight",
  "eyeBlinkLeft",
  "eyeBlinkRight",
  "eyeLookDownLeft",
  "eyeLookDownRight",
  "eyeLookInLeft",
  "eyeLookInRight",
  "eyeLookOutLeft",
  "eyeLookOutRight",
  "eyeLookUpLeft",
  "eyeLookUpRight",
  "eyeSquintLeft",
  "eyeSquintRight",
  "eyeWideLeft",
  "eyeWideRight",
  "jawForward",
  "jawLeft",
  "jawOpen",
  "jawRight",
  "mouthClose",
  "mouthDimpleLeft",
  "mouthDimpleRight",
  "mouthFrownLeft",
  "mouthFrownRight",
  "mouthFunnel",
  "mouthLeft",
  "mouthLowerDownLeft",
  "mouthLowerDownRight",
  "mouthPressLeft",
  "mouthPressRight",
  "mouthPucker",
  "mouthRight",
  "mouthRollLower",
  "mouthRollUpper",
  "mouthShrugLower",
  "mouthShrugUpper",
  "mouthSmileLeft",
  "mouthSmileRight",
  "mouthStretchLeft",
  "mouthStretchRight",
  "mouthUpperUpLeft",
  "mouthUpperUpRight",
  "noseSneerLeft",
  "noseSneerRight",
  "tongueOut",
] as const;

/** Shortcuts for editable poses. No coefficient participates in the permanent
 * anatomy decoder. Lower weights leave room to mix additional actions. */
const expressions = [
  {
    label: "Smile",
    values: {
      mouthSmileLeft: 0.9,
      mouthSmileRight: 0.9,
      cheekSquintLeft: 0.4,
      cheekSquintRight: 0.4,
    },
  },
  {
    label: "Laugh",
    values: {
      jawOpen: 0.54,
      mouthSmileLeft: 1,
      mouthSmileRight: 1,
      eyeSquintLeft: 0.74,
      eyeSquintRight: 0.74,
      cheekSquintLeft: 0.65,
      cheekSquintRight: 0.65,
    },
  },
  {
    label: "Surprise",
    values: {
      jawOpen: 0.72,
      browInnerUp: 0.9,
      browOuterUpLeft: 0.8,
      browOuterUpRight: 0.8,
      eyeWideLeft: 0.65,
      eyeWideRight: 0.65,
      mouthFunnel: 0.26,
    },
  },
  {
    label: "Concern",
    values: {
      browInnerUp: 0.9,
      mouthFrownLeft: 0.72,
      mouthFrownRight: 0.72,
      eyeLookDownLeft: 0.32,
      eyeLookDownRight: 0.32,
    },
  },
  {
    label: "Anger",
    values: {
      browDownLeft: 0.92,
      browDownRight: 0.92,
      eyeSquintLeft: 0.48,
      eyeSquintRight: 0.48,
      noseSneerLeft: 0.52,
      noseSneerRight: 0.52,
      mouthPressLeft: 0.6,
      mouthPressRight: 0.6,
    },
  },
  {
    label: "Wink",
    values: { eyeBlinkLeft: 1, browOuterUpRight: 0.56, mouthSmileLeft: 0.8, cheekSquintLeft: 0.34 },
  },
  { label: "Blink", values: { eyeBlinkLeft: 1, eyeBlinkRight: 1 } },
  { label: "Tongue out", values: { jawOpen: 0.65, tongueOut: 1 } },
] as const satisfies readonly {
  label: string;
  values: Partial<Record<(typeof faceChannels)[number], number>>;
}[];

/** Attach a portable in-place library to this geometry. The motion pack
 * needs only bind landmarks, never a clothing, mesh or appearance recipe.
 * @param p - Stature for portrait framing. @param joints - Shared palette.
 * @param legacy - Preserve the output shape for an older installed rig.
 * @returns Immutable rig description across all three render levels. */
export function motion(p: Human, joints: readonly RigJoint[], legacy = false): AssetRig {
  const joint = joints.findIndex((entry) => entry.id === "head");
  if (joint < 0) throw Error("Missing portrait joint");
  return {
    joints,
    ...(!legacy && { stature: p.height }),
    channels: faceChannels,
    channelSet: "ARKit",
    expressions,
    focus: { joint, at: [0, p.height - headHeight(p) * 0.52, 0], radius: headHeight(p) * 0.58 },
    clips: previewClips(joints, !usesStudio(p)),
  };
}
