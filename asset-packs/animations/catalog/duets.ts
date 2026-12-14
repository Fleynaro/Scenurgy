import type { MotionPreset, MotionSide, MotionTrack } from "@scenurgy/asset-sdk";
import { actor, arc, face, fit, gaze, grip, reach, world } from "./authoring";
import { flightStudies } from "./duet-aerial";
import { accent, carriage, pairs, palm, stagger, supports, travel } from "./duet-staging";

// Both pairs of wrists follow the moving plane between the players. Leave
// 22 mm on each side of the plane for the palm pad and soft tissue.
const padHeight = arc([0, 1.05], [0.34, 1.33], [0.5, 1.22], [0.65, 1.32], [1, 1.07]);
const padCurl = arc([0, 0.29], [0.26, 0.02], [0.69, 0.02], [1, 0.35]);

/** @param side - Wrist on one side of a brace.
 * @param sign - +1 for the lead and −1 for the partner, whose local Z is reversed.
 * @returns A compressing two-sided contact. Between 34% and 65% each pair
 * follows one common plane, then separates at different speeds. */
function brace(side: MotionSide, sign: number): MotionTrack[] {
  return palm(
    side,
    [
      side === "left" ? 0.196 : -0.196,
      padHeight,
      arc(
        [0, 0.23],
        [0.34, 0.448],
        [0.5, 0.448 + sign * 0.065],
        [0.65, 0.448 - sign * 0.04],
        [0.86 + 0.08 * sign, 0.254],
      ),
    ],
    padCurl,
  );
}

// Interlocking hand silhouettes are offset along X by two palm thicknesses.
// Fingers point along +Z from each player's perspective as they close.
const clasp = arc([0, 1.21], [0.29, 0.965], [0.39, 0.948], [0.68, 1.32], [0.76, 1.32], [1, 1.09]);
const close = arc([0.26, 0.09], [0.36, 0.53], [0.68, 0.54], [0.77, 0.08], [1, 0.24]);

/** @param side - Anatomical side.
 * @param phase - Time of maximum extension as a fraction of the whole take.
 * @param length - Maximum forward displacement of the wrist in reference metres.
 * @returns A closed-hand silhouette with the wrist kept in the actor's own
 * half of the stage. The much shorter lift precedes the full extension. */
function feint(side: MotionSide, phase: number, length: number): MotionTrack[] {
  const s = side === "left" ? 1 : -1;
  return [
    reach(
      side + "Arc",
      side + "Hand",
      fit(
        actor(
          s * 0.162,
          accent(phase - 0.14, phase - 0.03, phase + 0.14, 1.392, 1.52),
          accent(phase - 0.095, phase, phase + 0.126, 0.283, length),
        ),
      ),
      { turn: [accent(phase - 0.1, phase, phase + 0.13, -2.37, -1.55), -s * 0.19, 0] },
    ),
    grip(side, accent(phase - 0.16, phase, phase + 0.3, 0.59, 0.93)),
  ];
}

export const duets: readonly MotionPreset[] = pairs([
  {
    id: "duet-sweep",
    name: "Under the broad swing",
    description:
      "A wide stage swing passes over a partner who ducks and reappears on the other side.",
    expected: [
      "The partner folds before the hand crosses the centre line.",
      "The head comes back up after the wrist clears.",
    ],
    mark: [0.06, 0.964, Math.PI],
    duration: 2.4,
    seed: 1370,
    events: [{ id: "cross", time: 1.08 }],
    tracks: [
      ...stagger(0.173, 0.18),
      travel([
        arc([0, 0], [0.24, -0.086], [0.56, 0.085], [1, 0]),
        -0.113,
        accent(0.24, 0.46, 0.91, 0, 0.119),
      ]),
      carriage({
        spine: [0.155, arc([0, 0.05], [0.23, -0.37], [0.53, 0.55], [1, -0.06]), 0.018],
        chest: [0.046, accent(0.29, 0.55, 0.83, 0, 0.2), 0],
        leftUpperArm: [-0.68, 0, 0.32],
        leftForearm: [-1.47, 0, 0],
      }),
      reach(
        "swing",
        "rightHand",
        fit(
          actor(
            arc([0, -0.216], [0.28, -0.511], [0.55, 0.26], [0.77, -0.07], [1, -0.199]),
            arc([0, 1.33], [0.27, 1.47], [0.44, 1.604], [0.64, 1.351], [1, 1.29]),
            arc([0, 0.24], [0.25, 0.142], [0.425, 0.589], [0.56, 0.483], [1, 0.24]),
          ),
        ),
        {
          pole: [-0.72, -0.92, -0.62],
          turn: [-1.73, arc([0, 0], [0.28, -0.33], [0.55, 1.1], [1, 0.09]), 0],
        },
      ),
      grip("right", 0.84),
      grip("left", 0.67),
      gaze(fit(world(0.04, accent(0.26, 0.47, 0.85, 1.48, 1.04), 1.02))),
      face({
        browDownRight: 0.69,
        mouthPressLeft: 0.56,
        jawOpen: accent(0.32, 0.52, 0.87, 0, 0.38),
      }),
    ],
    partner: [
      ...stagger(0.237, -0.086),
      travel([
        arc([0, -0.11], [0.31, -0.132], [0.62, 0.17], [1, 0.031]),
        arc(
          [0, -0.095],
          [0.2, -0.121],
          [0.39, -0.472],
          [0.54, -0.434],
          [0.85, -0.072],
          [1, -0.107],
        ),
        accent(0.2, 0.44, 0.76, 0, -0.139),
      ]),
      carriage({
        spine: [accent(0.2, 0.43, 0.78, 0.099, 0.532), 0.11, accent(0.25, 0.49, 0.77, 0, -0.204)],
        neck: [-0.115, 0, 0],
        leftUpperArm: [-0.66, 0, 0.41],
        rightUpperArm: [-0.77, 0, -0.35],
        leftForearm: [-1.99, 0, 0],
        rightForearm: [-1.835, 0, 0],
      }),
      grip("right", 0.61),
      grip("left", 0.71),
      face({
        eyeSquintLeft: accent(0.2, 0.39, 0.69, 0, 0.94),
        eyeSquintRight: accent(0.23, 0.41, 0.61, 0, 0.89),
        mouthPressRight: 0.51,
      }),
    ],
  },
  {
    id: "duet-double-bluff",
    name: "Three beats in the ring",
    description:
      "One short feint draws a late reply. The other glove comes forward as both players change their weight.",
    expected: [
      "The opening gesture stops short of the reply.",
      "Each performer draws back from the other’s longer reach.",
    ],
    duration: 3.05,
    seed: 1306,
    mark: [0.034, 1.004, Math.PI],
    events: [
      { id: "fake", time: 0.61 },
      { id: "answer", time: 1.403 },
      { id: "return", time: 2.135 },
    ],
    tracks: [
      ...stagger(0.16, 0.21),
      travel([
        arc([0, -0.043], [0.21, 0.073], [0.46, -0.139], [0.7, 0.11], [1, 0.009]),
        arc([0, -0.103], [0.32, -0.122], [0.46, -0.27], [0.68, -0.119], [1, -0.093]),
        arc([0, 0], [0.22, 0.072], [0.46, -0.119], [0.7, 0.117], [1, 0]),
      ]),
      carriage({
        spine: [
          0.17,
          arc([0, 0], [0.2, 0.145], [0.47, 0.33], [0.7, -0.394], [1, -0.09]),
          accent(0.27, 0.46, 0.63, 0, 0.18),
        ],
      }),
      ...feint("right", 0.2, 0.391),
      ...feint("left", 0.7, 0.592),
      gaze(fit(world(0, 1.396, 1.28))),
      face({ browDownLeft: 0.65, mouthPressRight: 0.53 }),
    ],
    partner: [
      ...stagger(0.166, -0.166),
      travel([
        arc([0, 0], [0.27, -0.071], [0.47, 0.061], [0.7, 0.165], [1, 0.052]),
        arc([0, -0.106], [0.29, -0.185], [0.48, -0.09], [0.735, -0.28], [1, -0.087]),
        arc([0, 0], [0.26, -0.082], [0.49, 0.117], [0.73, -0.119], [1, 0]),
      ]),
      carriage({
        spine: [
          0.136,
          arc([0, -0.05], [0.29, -0.217], [0.46, 0.36], [0.71, -0.261], [1, 0.098]),
          accent(0.59, 0.725, 0.936, 0, -0.23),
        ],
      }),
      ...feint("right", 0.46, 0.591),
      reach("shield", "leftHand", fit(actor(0.185, accent(0.58, 0.7, 0.91, 1.397, 1.591), 0.288)), {
        turn: [-2.48, -0.22, 0],
      }),
      grip("left", 0.79),
      gaze(fit(world(0, 1.46, 1.23))),
      face({ eyeSquintLeft: 0.57, jawOpen: accent(0.31, 0.52, 0.7, 0.07, 0.46) }),
    ],
  },
  {
    id: "duet-palm-check",
    name: "Give ground, spring apart",
    description:
      "Four palms meet. The pair trade the lead twice before separating with an uneven bounce.",
    expected: [
      "Both left palms meet the opposite right palm.",
      "The same four hands travel back and forth together before release.",
    ],
    mark: [0, 0.94, Math.PI],
    duration: 2.8,
    seed: 2278,
    events: [
      { id: "meet", time: 0.952 },
      { id: "release", time: 1.82 },
    ],
    tracks: [
      ...stagger(0.17, 0.216),
      travel([
        accent(0.24, 0.57, 0.91, 0, 0.061),
        arc([0, -0.081], [0.18, -0.173], [0.35, -0.11], [0.55, -0.18], [0.8, -0.224], [1, -0.096]),
        arc([0, -0.048], [0.34, 0.061], [0.5, 0.146], [0.8, -0.142], [1, 0]),
      ]),
      carriage({ spine: [arc([0, 0.073], [0.48, 0.28], [0.8, -0.149], [1, 0.037]), 0.04, 0] }),
      ...brace("left", 1),
      ...brace("right", 1),
      gaze(fit(world(0, 1.364, 0.99))),
      face({
        noseSneerLeft: accent(0.18, 0.58, 0.87, 0, 0.52),
        browDownRight: 0.58,
        mouthPressLeft: 0.71,
      }),
    ],
    partner: [
      ...stagger(0.192, -0.185),
      travel([
        0,
        arc([0, -0.094], [0.29, -0.142], [0.5, -0.214], [0.65, -0.101], [0.78, -0.16], [1, -0.069]),
        arc([0, 0], [0.34, 0.083], [0.5, -0.048], [0.66, 0.104], [0.86, -0.076], [1, 0]),
      ]),
      carriage({
        spine: [arc([0, 0.05], [0.37, 0.166], [0.5, 0.039], [0.65, 0.31], [1, 0.08]), -0.03, 0.032],
      }),
      ...brace("left", -1),
      ...brace("right", -1),
      gaze(fit(world(0, 1.41, 0.98))),
      face({ mouthPressRight: 0.75, eyeSquintRight: accent(0.25, 0.46, 0.81, 0, 0.6) }),
    ],
  },
  {
    id: "duet-lifeline",
    name: "A hand up from the floor",
    description:
      "A crouched performer catches the offered hand and climbs back to standing as the partner rocks onto the rear leg.",
    expected: [
      "The two hands close before the lower hips rise.",
      "The pair let go once their shoulders are level.",
    ],
    duration: 3.7,
    seed: 1380,
    mark: [0.398, 0.868, Math.PI],
    events: [
      { id: "clasp", time: 1.295 },
      { id: "up", time: 2.516 },
      { id: "free", time: 2.812 },
    ],
    tracks: [
      ...stagger(0.14, 0.194),
      travel([
        0,
        arc([0, -0.064], [0.36, -0.238], [0.64, -0.136], [1, -0.071]),
        arc([0, 0], [0.34, 0.116], [0.63, -0.037], [1, 0.009]),
      ]),
      carriage({
        spine: [arc([0, 0.048], [0.34, 0.335], [0.63, -0.028], [1, 0.076]), -0.143, -0.074],
        rightUpperArm: [accent(0.26, 0.56, 0.91, -0.094, 0.45), 0, -0.317],
        rightForearm: [-0.45, 0, 0],
      }),
      reach(
        "offer",
        "leftHand",
        fit(world(0.221, clasp, arc([0, 0.154], [0.29, 0.374], [0.76, 0.374], [1, 0.162]))),
        { turn: [-1.57, 0, 0] },
      ),
      grip("left", close),
      gaze(fit(world(0.36, arc([0.37, 0.928], [0.69, 1.58]), 0.94))),
      face({ browInnerUp: 0.56, jawOpen: accent(0.15, 0.36, 0.63, 0, 0.36) }),
    ],
    partner: [
      ...stagger(0.207, -0.153),
      travel([
        arc([0.32, -0.077], [0.66, 0.039], [1, 0]),
        arc([0, -0.482], [0.37, -0.523], [0.69, -0.092], [0.78, -0.124], [1, -0.057]),
        arc([0, -0.044], [0.55, 0.055], [1, 0]),
      ]),
      carriage({
        spine: [
          arc([0, 0.456], [0.28, 0.192], [0.48, 0.43], [0.71, 0.033], [1, 0.068]),
          0.021,
          0.092,
        ],
        rightUpperArm: [
          arc([0, -0.82], [0.55, -0.13], [1, 0]),
          0,
          accent(0.32, 0.61, 0.97, -0.32, -1.184),
        ],
        rightForearm: [-0.319, 0, 0],
      }),
      reach(
        "take",
        "leftHand",
        fit(world(0.221, clasp, arc([0, 0.178], [0.29, 0.374], [0.76, 0.374], [1, 0.184]))),
        { turn: [-1.57, 0, 0] },
      ),
      grip("left", close),
      gaze(fit(world(0.354, 1.458, 0.91))),
      face({
        mouthSmileLeft: arc([0.56, 0], [0.89, 0.59]),
        eyeSquintRight: accent(0.31, 0.47, 0.69, 0, 0.76),
      }),
    ],
  },
  {
    id: "duet-crossing",
    name: "Shoulders past at speed",
    description:
      "Two performers sprint in opposite directions, turn their shoulders to pass and glance back.",
    expected: [
      "The actors swap their order along the runway.",
      "At the pass the shoulders turn in opposite directions.",
    ],
    duration: 2.46,
    seed: 2706,
    mark: [0.749, 3.89, Math.PI],
    events: [{ id: "pass", time: 1.21 }],
    tracks: [
      {
        kind: "gait",
        id: "charge",
        speed: arc([0, 0.76], [0.38, 2.17], [0.66, 2.01], [1, 0.41]),
        cadence: arc([0, 2.27], [0.45, 3.53], [1, 2.11]),
        stance: 0.45,
        lift: 0.13,
        swing: 0.63,
      },
      carriage({
        chest: [0.04, accent(0.29, 0.495, 0.76, 0.01, -0.51), accent(0.26, 0.48, 0.72, 0, 0.21)],
        head: [0, arc([0, 0], [0.49, 0.49], [0.65, 0.79], [1, 0.048]), 0],
        neck: [0, accent(0.37, 0.68, 0.95, 0, 0.39), 0],
      }),
      grip("left", 0.44),
      grip("right", 0.42),
      face({ eyeWideLeft: accent(0.28, 0.46, 0.66, 0, 0.81), jawOpen: 0.26 }),
    ],
    partner: [
      {
        kind: "gait",
        id: "dash",
        speed: arc([0, 1.44], [0.58, 1.75], [1, 0.75]),
        cadence: arc([0, 2.85], [0.66, 3.19], [1, 2.28]),
        stance: 0.49,
        lift: 0.126,
        swing: 0.47,
      },
      carriage({
        chest: [0.144, accent(0.34, 0.51, 0.73, 0, 0.456), accent(0.35, 0.51, 0.71, 0, 0.174)],
        neck: [-0.128, accent(0.26, 0.64, 0.9, 0, 0.465), 0],
      }),
      grip("left", 0.31),
      grip("right", 0.5),
      face({ browDownLeft: 0.45, mouthPressRight: 0.61 }),
    ],
  },
  {
    id: "duet-ripple-fall",
    name: "A shock through the line",
    description:
      "A backward stagger ends on the floor. A beat later the second performer reels and catches their balance.",
    expected: [
      "The first performer's hips meet the mat before their back.",
      "The second stays upright after a delayed flinch and a recovery step.",
    ],
    duration: 3.18,
    seed: 3136,
    mark: [-1.084, -0.21, 0.18],
    events: [
      { id: "shock", time: 0.636 },
      { id: "echo", time: 1.097 },
    ],
    tracks: [
      ...stagger(0.164, -0.07),
      {
        ...travel(
          [
            arc([0, 0], [0.37, 0.084], [0.73, 0.057]),
            arc(
              [0, -0.062],
              [0.19, -0.122],
              [0.26, -0.065],
              [0.51, -0.761],
              [0.57, -0.721],
              [0.71, -0.76],
            ),
            arc([0, 0], [0.17, 0.049], [0.36, -0.318], [0.55, -0.55], [1, -0.608]),
          ],
          [
            arc(
              [0, 0],
              [0.17, 0.106],
              [0.29, -0.263],
              [0.52, -0.809],
              [0.68, -1.56],
              [0.75, -1.443],
              [1, -1.526],
            ),
            0,
            0,
          ],
        ),
        hard: true,
      },
      carriage({
        spine: [
          arc([0, 0.04], [0.25, -0.13], [0.48, 0.333], [0.67, 0.053]),
          0,
          accent(0.2, 0.34, 0.58, 0, -0.132),
        ],
        neck: [accent(0.25, 0.46, 0.74, 0.09, 0.412), 0.15, 0],
        rightUpperArm: [
          accent(0.13, 0.33, 0.65, -0.12, -1.81),
          0,
          arc([0.21, -0.13], [0.4, -1.079], [0.76, -0.514]),
        ],
        leftUpperArm: [
          accent(0.18, 0.42, 0.68, -0.119, -1.364),
          0,
          arc([0.18, 0.165], [0.37, 1.022], [0.76, 0.721]),
        ],
        leftForearm: [-0.239, 0, 0],
        rightForearm: [-0.11, 0, 0],
      }),
      face({
        jawOpen: accent(0.18, 0.31, 0.72, 0.06, 0.59),
        eyeBlinkLeft: accent(0.41, 0.52, 0.79, 0, 0.95),
        eyeBlinkRight: accent(0.43, 0.54, 0.76, 0, 0.88),
      }),
    ],
    partner: [
      travel([
        accent(0.32, 0.49, 0.91, 0, 0.15),
        arc([0, -0.084], [0.36, -0.063], [0.548, -0.239], [0.75, -0.084], [1, -0.121]),
        arc([0.32, 0], [0.598, -0.347], [1, -0.238]),
      ]),
      reach("anchor", "rightFoot", fit(world(-0.164, 0.076, -0.028)), { contact: true }),
      ...supports("left", 3.18, [0.39, 0.196, 0.054], [0.56, 0.196, -0.51]),
      reach(
        "step",
        "leftFoot",
        fit(
          world(0.196, accent(0.39, 0.474, 0.56, 0.076, 0.207), arc([0.39, 0.054], [0.56, -0.51])),
        ),
      ),
      carriage({
        spine: [
          arc([0, 0.12], [0.32, 0.084], [0.44, -0.345], [0.61, 0.324], [1, 0.151]),
          -0.163,
          0.05,
        ],
        rightUpperArm: [accent(0.35, 0.5, 0.81, -0.19, -1.71), 0, -0.43],
        leftUpperArm: [-0.462, 0, accent(0.36, 0.54, 0.87, 0.209, 1.49)],
        leftForearm: [-0.51, 0, 0],
        rightForearm: [-0.49, 0, 0],
      }),
      face({ eyeWideRight: accent(0.29, 0.43, 0.72, 0, 0.89), browInnerUp: 0.67 }),
    ],
  },
  ...flightStudies,
]);
