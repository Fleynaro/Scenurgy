import type { MotionPath, MotionSide, MotionTrack, MotionValue } from "@scenurgy/asset-sdk";
import { arc, face, fit, flow, grip, reach, world } from "./authoring";
import { carriage, palm, supports, travel } from "./duet-staging";

/** Time in fractions of a take, pelvis in reference metres (positive drop
 * lowers it), upper body attitude in radians. Lean and twist are distributed
 * down the trunk so neither the head nor the chest moves like a rigid plank. */
type Shift = readonly [
  phase: number,
  x: number,
  drop: number,
  z: number,
  pitch: number,
  yaw: number,
  roll?: number,
];

/** @param shifts - Ordered transfers. A phase-one mark can specify the new
 * resting stance after travel. Otherwise restore neutral posture.
 * @returns Pelvis, trunk, gaze compensation and facial effort on a common
 * clock. The upper chest follows the lumbar curve by a fraction of a beat. */
export function shift(...shifts: Shift[]): MotionTrack[] {
  const beats: Shift[] = [[0, 0, 0.087, 0, 0.11, -0.08], ...shifts];
  if (shifts.at(-1)?.[0] !== 1) beats.push([1, 0, 0.079, 0, 0.081, 0.09]);
  /** @param index - Pose component. @param scale - Signed portion of its excursion.
   * @param lag - Fraction of the take reserved for follow-through.
   * @returns A continuous signal in the receiving joint's coordinates. */
  const path = (index: number, scale = 1, lag = 0) =>
    flow(...beats.map((b) => [b[0] * (1 - lag) + lag, scale * (b[index] ?? 0)] as const));
  return [
    travel([path(1), path(2, -1), path(3)]),
    carriage({
      spine: [path(4, 0.68), path(5, 0.65), path(6, 0.7)],
      chest: [path(4, 0.32, 0.038), path(5, 0.35, 0.043), path(6, 0.3, 0.044)],
      neck: [path(4, -0.46), path(5, -0.59), path(6, -0.44)],
      head: [path(4, -0.16, 0.065), path(5, -0.19, 0.051), path(6, -0.22, 0.055)],
    }),
    face({ jawOpen: path(2, 1.17, 0.07), browDownRight: 0.49, eyeSquintLeft: path(2, 1.68) }),
  ];
}

/** Shoulder elevation from down, elbow bend, outward yaw and abduction
 * in radians; optional finger closure is a unit fraction. */
type Gesture = readonly [
  phase: number,
  raise: number,
  fold: number,
  out?: number,
  spread?: number,
  curl?: number,
];

/** @param side - Anatomical arm, mirroring only lateral channels.
 * @param gestures - Accents between the initial guard and a relaxed return.
 * @returns A free limb arc and articulated fingers. Forward kinematics
 * carries attached fingers through turns and inversions without IK flips. */
export function arm(side: MotionSide, ...gestures: Gesture[]): MotionTrack[] {
  const s = side === "left" ? 1 : -1;
  const beats: Gesture[] = [
    [0, 0.72, 1.87, -0.13],
    ...gestures,
    [1, 0.55, 1.58, -0.08, 0.29, 0.46],
  ];
  /** @param f - Local angle or digit coefficient.
   * @returns Interpolated gesture, holding only at true reversals. */
  const path = (f: (b: Gesture) => number) => flow(...beats.map((b) => [b[0], f(b)] as const));
  return [
    {
      ...carriage({
        [side + "UpperArm"]: [
          path((b) => -b[1]),
          path((b) => s * (b[3] ?? 0)),
          path((b) => s * (b[4] ?? 0.22)),
        ],
        [side + "Forearm"]: [path((b) => -b[2]), 0, 0],
      }),
      id: side + "Arc",
    },
    grip(
      side,
      path((b) => b[5] ?? 0.77),
      { spread: 0.34 },
    ),
  ];
}

/** Shared contact plane. X and Y are measured on the lead's stage, depth
 * offsets the plane from halfway, gap withdraws each wrist independently
 * of the direction in which it is facing. All distances in reference metres. */
type Meeting = readonly [phase: number, x: number, y: number, depth?: number, gap?: number];

/** @param separation - Distance between facing stage origins.
 * @param side - Lead palm participating in this phrase.
 * @param beats - Meeting, travel and release marks in one coordinate frame.
 * @returns Independent lead and partner tracks. An identical smooth clock
 * makes pad coincidence hold throughout any interval with zero gap. A
 * slope chosen independently on each side could cause interpenetration. */
export function join(separation: number, side: MotionSide, ...beats: Meeting[]) {
  const s = side === "left" ? 1 : -1;
  const rest = separation / 2 - 0.298;
  const points: Meeting[] = [[0, 0.19 * s, 1.28, 0, rest], ...beats, [1, 0.23 * s, 1.17, 0, rest]];
  /** @param f - Wrist component or finger closure from one stage mark.
   * @returns A scalar on the shared clock with no overshoot at contact. */
  const path = (f: (b: Meeting) => number) => arc(...points.map((b) => [b[0], f(b)] as const));
  /** @param sign - Facing sign in the common Z frame.
   * @returns Local wrist and digit controls with a 22 mm palm offset. */
  const half = (sign: number) =>
    palm(
      sign * s > 0 ? "left" : "right",
      [
        path((b) => sign * b[1]),
        path((b) => b[2]),
        path((b) => separation / 2 - 0.022 + sign * (b[3] ?? 0) - (b[4] ?? 0)),
      ],
      path((b) => 0.045 + Math.min(0.42, 1.7 * (b[4] ?? 0))),
    );
  return { lead: half(1), partner: half(-1) };
}

/** A floor mark or airborne ankle pivot in reference metres, followed by
 * optional yaw and pitch in radians. Initial and final heights are fixed. */
type Step = readonly [
  phase: number,
  x: number,
  z: number,
  height?: number,
  yaw?: number,
  pitch?: number,
];

/** Release and touchdown lie on the same horizontal plane. Keeping these
 * marks position-only makes a mismatched landing height unrepresentable. */
type FloorMark = readonly [phase: number, x: number, z: number];

/** @param duration - Take length in seconds.
 * @param side - Moving foot. @param marks - Release, airborne guides and
 * subsequent touchdown with stationary holds before and after the motion.
 * @returns One planted foot and one free foot with non-sliding supports.
 * Use the same orientations and knee hints at the two constraint handoffs. */
export function step(
  duration: number,
  side: MotionSide,
  ...marks: [FloorMark, ...Step[], FloorMark]
): MotionTrack[] {
  const s = side === "left" ? 1 : -1;
  const from = marks[0],
    to = marks[marks.length - 1];
  if (!to) throw Error("Missing touchdown");
  const post = side === "left" ? "right" : "left";
  // A flat forward pole becomes collinear as an ankle passes hip height.
  // An upward preference leaves a continuous knee arc across that crossing.
  const pole: [number, number, number] = [s * 0.087, 0.412, 1];
  /** @param index - Step component. @param fallback - Flat sole default.
   * @returns Curve shared with the pinned endpoints. */
  const path = (index: number, fallback = 0): MotionValue =>
    flow(...marks.map((m) => [m[0], m[index] ?? fallback] as const));
  const turn: MotionPath = [path(5), path(4, s * 0.15), 0];
  return [
    reach(post + "Plant", post + "Foot", fit(world(-s * 0.147, 0.076, 0.066)), {
      contact: true,
      turn: [0, -s * 0.15, 0],
    }),
    ...supports(
      side,
      duration,
      [from[0], from[1], from[2]],
      [to[0], to[1], to[2]],
      [0, s * 0.15, 0],
      pole,
    ),
    reach(side + "Step", side + "Foot", fit(world(path(1), path(3, 0.076), path(2))), {
      pole,
      turn,
    }),
  ];
}
