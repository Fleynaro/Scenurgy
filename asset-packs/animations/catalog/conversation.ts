import {
  actor,
  arc,
  face,
  fit,
  flow,
  forward,
  gaze,
  grip,
  group,
  joint,
  line,
  paint,
  prop,
  reach,
  voice,
  world,
} from "./authoring";

import type { MotionTrack } from "@scenurgy/asset-sdk";
import { carriage, stagger, travel } from "./duet-staging";

/** @param peak - Whole-take phase of maximum extension.
 * @param load - Fraction of the reference weight shift.
 * @returns A grounded counter-swing for a raised left arm. The hips
 * preload the rear foot before the chest turns. The trailing arm lags
 * that turn by 5% of the take. The reaching hand stays independent. */
function counterweight(peak: number, load: number): MotionTrack[] {
  // All knots span a fraction of the approach or recovery, so a longer
  // hold can start early without forcing the recovery off the clock.
  const shift = (rest: number, back: number, up: number, delay = 0) =>
    flow(
      [0, rest],
      [peak * 0.46 + delay, rest + back * load],
      [peak + delay, rest + up * load],
      [peak + (1 - peak) * 0.57 + delay, rest - up * load * 0.25],
      [1, rest],
    );
  return [
    ...stagger(0.118, 0.105),
    travel([shift(0, -0.037, 0.065), shift(-0.025, -0.048, 0.009), shift(0, -0.041, 0.075)]),
    carriage({
      spine: [shift(0.02, 0.045, 0.073), shift(0, 0.089, -0.165), shift(0, -0.025, 0.07)],
      rightUpperArm: [shift(0, -0.24, 0.31, 0.05), 0, shift(-0.05, -0.034, -0.132)],
      rightForearm: [shift(-0.15, -0.28, 0.08, 0.05), 0, 0],
    }),
    grip("right", shift(0.26, 0.11, -0.15, 0.05)),
    { kind: "breath", id: "breathe", depth: 0.42 },
  ];
}

// Both palms approach a common vertical plane from opposite directions.
// The 0.45 m lateral separation leaves room to look past the other actor.
// At 1.25 s, a 0.225 m local offset maps to the same stage X on each side.
const meet = arc([0, 1.02], [0.28, 1.59], [0.5, 1.51], [0.59, 1.57], [1, 0.97]);
// Two 21 mm palm pads just touch at z=0.427 m. The brief plateau also
// keeps the contact visible from either side of the marked instant.
const near = arc([0, 0.14], [0.32, 0.25], [0.472, 0.405], [0.528, 0.405], [0.64, 0.28], [1, 0.11]);
const beat = arc([0, 0.16], [0.26, 0.38], [0.53, 0.16], [0.78, 0.46], [1, 0.16]);

export const conversation = group("Conversation", [
  {
    id: "wave",
    name: "Over here!",
    description:
      "Spot a friend, lift the elbow, flutter an open hand and let the shoulder settle last.",
    expected: [
      "The waving wrist clears eye level.",
      "The forearm oscillates while the other arm hangs free.",
    ],
    duration: 3.4,
    seed: 52,
    events: [{ id: "recognition", time: 0.36 }],
    tracks: [
      ...counterweight(0.39, 0.76),
      gaze(fit(actor(arc([0, -1.6], [0.16, 1.3], [1, 1.3]), 1.7, 2))),
      reach("signal", "leftHand", fit(actor(arc([0, 0.41], [0.5, 0.53], [1, 0.41]), 1.75, 0.156)), {
        start: 0.39,
        duration: 2.85,
        fadeIn: 0.53,
        fadeOut: 0.74,
        repeat: 4,
        pole: [1, -1, -0.5],
      }),
      {
        kind: "cycle",
        id: "flutter",
        joint: "leftHand",
        amplitude: [0, 0.15, 0.31],
        frequency: 2.24,
        sync: "recognition",
        start: 0.38,
        duration: 2,
        fadeIn: 0.29,
        fadeOut: 0.41,
      },
      grip("left", 0.07, { spread: 0.68 }),
      face(
        { mouthSmileLeft: 0.93, mouthSmileRight: 0.73, browOuterUpLeft: 0.52 },
        { sync: "recognition", duration: 2.9, fadeIn: 0.37, fadeOut: 0.79 },
      ),
      voice(
        [
          [0.26, "OH"],
          [0.43, "FV"],
          [0.58, "EE"],
          [0.94, "rest"],
        ],
        { sync: "recognition", duration: 1.1, gesture: 0 },
      ),
    ],
  },
  {
    id: "count",
    name: "Three conditions",
    description:
      "Hold the right hand up, extend one finger per syllable and nod on the last point.",
    expected: [
      "The index opens before the middle and ring fingers.",
      "Little finger stays curled through the count.",
    ],
    duration: 3.6,
    seed: 211,
    events: [{ id: "third", time: 2.12 }],
    tracks: [
      reach("raised", "rightHand", fit(actor(-0.287, 1.406, 0.285)), {
        turn: [-2.83, 0.32, 0],
        fadeIn: 0.48,
        fadeOut: 0.53,
      }),
      grip("right", 0.81, {
        spread: 0.28,
        fingers: {
          Index: arc([0, 0.82], [0.14, 0.82], [0.2, 0.04], [0.82, 0.04], [1, 0.4]),
          Middle: arc([0, 0.82], [0.35, 0.82], [0.42, 0.07], [0.82, 0.07], [1, 0.4]),
          Ring: arc([0, 0.81], [0.56, 0.81], [0.63, 0.09], [0.82, 0.09], [1, 0.4]),
          Thumb: 0.42,
        },
      }),
      voice(
        [
          [0.56, "OO"],
          [0.72, "AA"],
          [0.98, "rest"],
          [1.35, "L"],
          [1.56, "OO"],
          [1.83, "rest"],
          [2.12, "TH"],
          [2.37, "EE"],
          [2.83, "rest"],
        ],
        { gesture: 0.19, side: "left" },
      ),
      {
        kind: "pose",
        id: "nod",
        sync: "third",
        duration: 0.72,
        rotations: { neck: [arc([0, 0], [0.5, 0.22], [1, 0]), 0, 0] },
      },
      face({ browOuterUpRight: beat }),
    ],
  },
  {
    id: "whisper",
    name: "Keep it quiet",
    description: "Lean in, shelter the lips with the left hand and glance aside during the pause.",
    expected: [
      "The palm remains beside the cheek across both phrases.",
      "The lips close before the final glance.",
    ],
    duration: 4,
    seed: 119,
    tracks: [
      {
        kind: "pose",
        id: "incline",
        rotations: { spine: [0.185, 0.18, 0.09], chest: [0.04, 0.16, 0.09] },
        fadeIn: 0.83,
        fadeOut: 0.91,
      },
      gaze(
        fit(actor(arc([0, 0.7], [0.34, 0.87], [0.5, -0.64], [0.73, 0.8], [1, 1.8]), 1.56, 1.1)),
        {
          head: 0.51,
        },
      ),
      reach("screen", "leftHand", fit(joint("head", 0.142, -0.09, 0.184)), {
        turn: [-2.92, -0.2, -0.32],
        fadeIn: 0.79,
        fadeOut: 0.89,
      }),
      grip("left", 0.19, { spread: -0.26 }),
      voice(
        [
          [0.76, "S", 0.3],
          [0.92, "EE", 0.49],
          [1.24, "MBP"],
          [1.4, "OO", 0.51],
          [1.65, "rest"],
          [2.15, "TH", 0.46],
          [2.32, "EE", 0.5],
          [2.63, "S", 0.42],
          [2.88, "rest"],
        ],
        { gesture: 0 },
      ),
      face({ eyeSquintRight: 0.27, eyeSquintLeft: 0.38, browInnerUp: 0.42 }),
    ],
  },
  {
    id: "reconsider",
    name: "On second thought",
    description:
      "Shake the head, dismiss a suggestion with one palm, pause and soften into a lopsided smile.",
    expected: [
      "Two head turns precede the nod.",
      "The frown fades before the smile reaches its peak.",
    ],
    duration: 4.1,
    seed: 1024,
    events: [{ id: "pause", time: 1.65 }],
    tracks: [
      {
        kind: "cycle",
        id: "refusal",
        joint: "head",
        amplitude: [0.015, 0.298, 0.021],
        frequency: 1.45,
        duration: 1.59,
        fadeIn: 0.28,
        fadeOut: 0.35,
      },
      reach(
        "dismiss",
        "rightHand",
        fit(actor(arc([0, -0.06], [0.4, -0.13], [0.71, -0.54], [1, -0.48]), 1.31, 0.292)),
        { turn: [-2.53, 0.25, 0], duration: 1.86, fadeIn: 0.35, fadeOut: 0.57 },
      ),
      face(
        { mouthFrownLeft: 0.59, browDownRight: 0.63, browDownLeft: 0.42 },
        { duration: 1.89, fadeOut: 0.55 },
      ),
      face(
        { mouthSmileLeft: 0.82, mouthSmileRight: 0.36, browOuterUpRight: 0.71 },
        { id: "accept", sync: "pause", start: 0.28, duration: 2, fadeIn: 0.82, fadeOut: 0.45 },
      ),
      {
        kind: "pose",
        id: "nod",
        sync: "pause",
        start: 0.54,
        duration: 1.47,
        rotations: { neck: [arc([0, 0], [0.39, 0.28], [1, 0]), 0.12, 0.052] },
        fadeIn: 0.31,
        fadeOut: 0.38,
      },
      voice(
        [
          [0.14, "OH"],
          [0.42, "OO"],
          [0.77, "rest"],
          [2.52, "MBP"],
          [2.79, "AA"],
          [3.02, "EE"],
          [3.22, "MBP"],
          [3.42, "EE"],
          [3.67, "rest"],
        ],
        { side: "left", gesture: 0.31 },
      ),
    ],
  },
  {
    id: "high-five",
    name: "Meet halfway",
    description:
      "Two friends time an overhead greeting, rebound and lower their hands at different rates.",
    expected: [
      "Both palms meet at 1.25 s.",
      "The partner answers with a grin and an independent head accent.",
    ],
    duration: 2.5,
    seed: 88,
    events: [{ id: "touch", time: 1.25 }],
    props: [
      {
        ...prop("friend", "actor", [1, 1, 1], paint.sea, fit(world(0.45, 0, 0.854)), [
          0,
          Math.PI,
          0,
        ]),
        actor: {
          version: 1,
          duration: 2.5,
          seed: 478,
          tracks: [
            ...counterweight(0.53, 0.78),
            reach("answer", "leftHand", fit(world(0.225, meet, near)), {
              turn: [-Math.PI, Math.PI / 2, 0],
              fadeIn: 0.44,
              fadeOut: 0.55,
            }),
            gaze(fit(actor(0.45, 1.63, 0.86))),
            grip("left", 0.05, { spread: 0.34 }),
            face({ mouthSmileLeft: 0.87, mouthSmileRight: 0.95 }),
            {
              kind: "impulse",
              id: "accent",
              joint: "neck",
              amplitude: [-0.14, 0.08, 0],
              frequency: 2,
              damping: 5,
              start: 1.25,
              duration: 1,
            },
          ],
        },
      },
    ],
    tracks: [
      ...counterweight(0.45, 1),
      reach("lift", "leftHand", fit(world(0.225, meet, near)), {
        turn: [-Math.PI, Math.PI / 2, 0],
        fadeIn: 0.35,
        fadeOut: 0.34,
      }),
      grip("left", 0.034, { spread: 0.46 }),
      gaze(fit(actor(0.45, 1.61, 0.86))),
      {
        kind: "impulse",
        id: "rebound",
        joint: "chest",
        amplitude: [-0.16, 0, 0.07],
        sync: "touch",
        duration: 1.1,
        frequency: 1.85,
        damping: 4.4,
      },
      face({ jawOpen: beat, mouthSmileLeft: 0.84, mouthSmileRight: 0.7 }),
    ],
  },
  {
    id: "curtain",
    name: "Curtain call",
    description:
      "A performer acknowledges a colleague. The colleague applauds as the performer bends and rises.",
    expected: [
      "The head drops below its neutral level and returns.",
      "The second actor repeats four applause cycles.",
    ],
    duration: 4,
    seed: 120,
    props: [
      {
        ...prop(
          "colleague",
          "actor",
          [1, 1, 1],
          paint.coral,
          fit(world(-0.92, 0, 0.07)),
          [0, 1.23, 0],
        ),
        actor: {
          version: 1,
          duration: 4,
          seed: 214,
          tracks: [
            reach(
              "clapL",
              "leftHand",
              fit(actor(arc([0, 0.24], [0.45, 0.052], [1, 0.24]), 1.28, 0.335)),
              { repeat: 4, turn: [-2.2, -0.25, 0], fadeIn: 0.5, fadeOut: 0.51 },
            ),
            reach(
              "clapR",
              "rightHand",
              fit(actor(arc([0, -0.27], [0.45, -0.052], [1, -0.27]), 1.32, 0.307)),
              { repeat: 4, turn: [-2.2, 0.25, 0], fadeIn: 0.5, fadeOut: 0.51 },
            ),
            gaze(fit(actor(0, 1.47, 1))),
            face({ mouthSmileLeft: 0.82, mouthSmileRight: 0.67 }),
          ],
        },
      },
    ],
    tracks: [
      {
        kind: "pose",
        id: "bow",
        rotations: {
          spine: [0.48, -0.12, 0],
          chest: [0.24, 0, 0],
          neck: [0.17, 0, 0],
          leftUpperArm: [0.31, 0, 0.14],
        },
        start: 0.62,
        duration: 2.84,
        fadeIn: 1.17,
        fadeOut: 1.36,
      },
      reach("thanks", "rightHand", fit(joint("chest", -0.108, 0.096, 0.146)), {
        turn: [-1.96, 1.19, 0],
        fadeIn: 0.88,
        fadeOut: 1.08,
      }),
      face({
        mouthSmileLeft: 0.64,
        mouthSmileRight: 0.56,
        eyeBlinkLeft: beat,
        eyeBlinkRight: beat,
      }),
      { kind: "breath", id: "exhale", rate: 13, depth: 0.66 },
    ],
  },
  {
    id: "directions",
    name: "Take the next left",
    description: "Consult the map, point beyond its edge, then look back for an answer.",
    expected: [
      "The left index stays extended while the other digits curl.",
      "The right hand keeps the map level through the pointing arc.",
    ],
    duration: 4,
    seed: 41,
    props: [
      prop(
        "map",
        "box",
        [0.282, 0.01, 0.19],
        paint.ceramic,
        fit(actor(-0.144, 1.203, 0.316)),
        [0.32, 0, 0],
      ),
      prop(
        "route",
        "box",
        [0.17, 0.002, 0.016],
        paint.coral,
        { space: "prop", id: "map", at: [0, 0.006, 0] },
        [0, 0.5, 0],
      ),
    ],
    tracks: [
      reach("hold", "rightHand", fit(actor(-0.28, 1.153, 0.258)), { turn: forward, contact: true }),
      grip("right", 0.44),
      reach(
        "point",
        "leftHand",
        fit(
          actor(
            arc([0, 0.022], [0.36, 0.061], [0.58, 0.497], [0.82, 0.55], [1, 0.27]),
            arc([0, 1.31], [0.34, 1.33], [0.6, 1.49], [1, 1.32]),
            0.319,
          ),
        ),
        {
          turn: [-1.63, arc([0, -0.94], [0.29, -0.6], [0.6, 0.91], [1, 0.45]), 0],
          fadeIn: 0.37,
          fadeOut: 0.59,
        },
      ),
      grip("left", 0.78, { fingers: { Index: 0.015, Thumb: 0.32 } }),
      gaze(
        fit(
          actor(
            arc([0, -0.26], [0.33, -0.19], [0.55, 1.42], [0.75, 1.67], [1, 0]),
            arc([0, 1.03], [0.34, 1.05], [0.58, 1.63], [1, 1.64]),
            0.85,
          ),
        ),
      ),
      voice(
        [
          [0.19, "L"],
          [0.38, "OO"],
          [0.83, "rest"],
          [1.62, "TH"],
          [1.86, "EE"],
          [2.09, "L"],
          [2.36, "AA"],
          [2.6, "FV"],
          [2.95, "rest"],
        ],
        { gesture: 0 },
      ),
    ],
  },
  {
    id: "conduct",
    name: "Bring in the altos",
    description:
      "Mark a flowing beat with a baton. Sustain a rising left hand and shape the vowel.",
    expected: [
      "Four downbeats pass under a single left-hand crescendo.",
      "The baton follows the right wrist through every reversal.",
    ],
    duration: 4,
    seed: 640,
    props: [
      prop(
        "baton",
        "cylinder",
        [0.012, 0.334, 0.012],
        paint.amber,
        fit(joint("rightHand", 0.029, -0.071, 0.124)),
        [1.23, 0, 0],
      ),
    ],
    tracks: [
      reach(
        "meter",
        "rightHand",
        fit(
          actor(
            arc([0, -0.29], [0.32, -0.16], [0.65, -0.43], [1, -0.29]),
            arc([0, 1.55], [0.29, 1.159], [0.68, 1.362], [1, 1.55]),
            0.34,
          ),
        ),
        { repeat: 4, turn: [-2.04, 0.38, 0.09] },
      ),
      grip("right", 0.73),
      grip("left", 0.13, { spread: 0.46 }),
      reach(
        "crescendo",
        "leftHand",
        fit(actor(0.456, arc([0, 0.99], [0.75, 1.58], [0.9, 1.69], [1, 1.42]), 0.265)),
        { turn: [-1.86, 0, 0.57] },
      ),
      gaze(fit(actor(line(-1, 0.2, 1), 1.45, 1.7))),
      voice(
        [
          [0.2, "OO", 0.34],
          [1, "OH", 0.45],
          [1.7, "AA", 0.58],
          [2.5, "AA", 0.83],
          [3.3, "AA", 0.96],
          [3.69, "rest"],
        ],
        { gesture: 0 },
      ),
      face({ browInnerUp: arc([0, 0.07], [0.79, 0.89], [1, 0.24]) }),
    ],
  },
]);
