import { grounded } from "../balance";
import type { MotionTrack } from "@scenurgy/asset-sdk";
import { example, scan, wink, type Locomotion } from "../score";
import { fourFeet } from "../quadrupeds";
/** @param amplitude - Radians of local bend near the paddle.
 * @param repeats - Integral periods of the tail stroke. A caudal train
 * inherits each bend. Lagging successive joints makes a travelling wave,
 * not a rigid tail rotating through the same angle at every station. */
export function paddle(amplitude: number, repeats: number): MotionTrack[] {
  return Array.from({ length: 10 }, (_, i) => ({
    kind: "cycle",
    id: "paddle" + String(i),
    joint: "tail" + String(i),
    phase: -0.64 * i,
    repeat: repeats,
    amplitude: [0, amplitude * (0.57 + 0.049 * i), 0],
  }));
}
const fold: MotionTrack = {
  kind: "pose",
  id: "trail",
  rotations: {
    leftFore: [0, 0.74, -0.19],
    rightFore: [0, -0.74, 0.19],
    leftHind: [0, 0.96, -0.03],
    rightHind: [0, -0.96, 0.03],
  },
};
/** The measured three-dimensional elbow plane supplies the pole for
 * fourFeet. No canine-specific emission or hand-authored contact points. */
export const sprawl: Locomotion = {
  id: "animations:sprawl",
  name: "Sprawling limbs & paddle",
  required: [
    "leftForeFoot",
    "rightForeFoot",
    "leftHindFoot",
    "rightHindFoot",
    "tail10",
    "neck",
    "head",
  ],
  stride: grounded(true),
  registeredStride: fourFeet,
  presets: [
    example(
      "walk",
      "Low walk",
      2.4,
      "Diagonal phase with broad support and tail balance.",
      {
        kind: "gait",
        id: "steps",
        cadence: 1.25,
        stance: 0.71,
        lift: 0.18,
        swing: 0.37,
        speed: 1.08,
      },
      ...paddle(0.078, 3),
      wink,
    ),
    example(
      "swim",
      "Paddle",
      1.6,
      "Fold the legs and propagate thrust down the tail.",
      { kind: "root", id: "buoy", relative: true, move: [0, 0.12, 0] },
      fold,
      ...paddle(0.35, 2),
      { kind: "cycle", id: "counter", joint: "neck", amplitude: [0, 0.166, 0], repeat: 2 },
    ),
    example(
      "watch",
      "Watch & gape",
      3,
      "Scan the bank, lift the muzzle and part the jaw.",
      scan,
      wink,
      { kind: "pose", id: "lift", rotations: { neck: [-0.46, 0, 0] } },
      {
        kind: "face",
        id: "jaw",
        channels: {
          jawOpen: {
            keys: [
              [0, 0.1],
              [0.4, 0.97],
              [0.75, 0.97],
              [1, 0.1],
            ],
          },
        },
      },
    ),
    example(
      "lunge",
      "Lunge & snap",
      1.1,
      "Stretch forward, snap and settle.",
      {
        kind: "root",
        id: "reach",
        relative: true,
        move: [
          0,
          {
            keys: [
              [0, 0],
              [0.4, 0.11],
              [1, 0],
            ],
          },
          {
            keys: [
              [0, 0],
              [0.19, -0.04],
              [0.5, 0.35],
              [1, 0.38],
            ],
          },
        ],
      },
      { kind: "pose", id: "lift", rotations: { neck: [-0.38, 0, 0] }, fadeIn: 0.27, fadeOut: 0.41 },
      {
        kind: "face",
        id: "snap",
        channels: {
          jawOpen: {
            keys: [
              [0, 0],
              [0.3, 1],
              [0.45, 1],
              [0.55, 0],
              [1, 0],
            ],
          },
        },
      },
      ...paddle(0.12, 1),
    ),
  ],
};
