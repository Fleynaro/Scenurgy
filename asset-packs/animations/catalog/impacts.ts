import type { MotionRequest, MotionVec } from "@scenurgy/asset-sdk";
import {
  actor,
  arc,
  face,
  fit,
  flow,
  gaze,
  grip,
  group,
  joint,
  local,
  paint,
  prop,
  reach,
  voice,
  world,
} from "./authoring";
import { carriage, stagger, travel } from "./duet-staging";
import { accents, bounce, carry, shortProp, longProp, type CuePose } from "./impacts-staging";

/** @param centre - Actor-relative reference metres.
 * @param turn - Local XYZ radians.
 * @param hips - Reference XYZ weight transfer in metres.
 * @returns A reusable control mark on an absolute-time phrase. */
const mark = (centre: MotionVec, turn: MotionVec, hips: MotionVec): CuePose => ({
  centre,
  turn,
  hips,
});

const rest = mark([-0.23, 1.029, 0.285], [0.69, 0, 0.02], [0, -0.067, 0]),
  raised = mark([-0.155, 1.385, 0.535], [0.02, 0, 0], [0.024, -0.093, 0.055]),
  tucked = mark([-0.11, 1.21, 0.265], [0.28, 0.06, 0.05], [-0.036, -0.226, -0.066]),
  heavy = mark([-0.064, 1.329, 0.309], [0.04, 0.09, 0], [0.054, -0.143, 0.06]),
  lifted = mark([-0.266, 1.686, 0.307], [-0.11, -0.27, -0.09], [0.061, -0.04, 0.031]);

const compact = carry(
  2.55,
  833,
  [[0, rest], [0.54, tucked], ...bounce(raised, 0.85, 1.12), [2.04, tucked], [2.55, rest]],
  [[1.12, 0.86]],
  shortProp,
);
const broad = carry(
  3.05,
  871,
  [[0, tucked], [0.62, heavy], ...bounce(heavy, 1.34, 1.36), [2.36, tucked], [3.05, heavy]],
  [[1.36, 1.41]],
  longProp,
);

// A shared stage, independent clocks. Each actor has a local visual cue.
// All three markers are also exposed on the master editor timeline.
const first = carry(
  3.66,
  335,
  [
    [0, rest],
    ...bounce(raised, 0.84, 0.86),
    [1.72, tucked],
    ...bounce(raised, 0.98, 2.48),
    [3.66, rest],
  ],
  [
    [0.86, 0.87],
    [2.48, 1],
  ],
  shortProp,
);
const reply = carry(
  3.66,
  445,
  [[0, tucked], [0.88, tucked], ...bounce(heavy, 1.23, 1.71), [2.95, tucked], [3.66, heavy]],
  [[1.71, 1.32]],
  longProp,
);
const alternating: MotionRequest = {
  ...first,
  events: [
    { id: "cue0", time: 0.86 },
    { id: "answer", time: 1.71 },
    { id: "cue1", time: 2.48 },
  ],
  props: [
    ...(first.props ?? []),
    {
      ...prop("partner", "actor", [1, 1, 1], paint.sea, fit(world(0, 0, -1.04)), [0, Math.PI, 0]),
      actor: reply,
    },
  ],
};

// A hand lamp and a separate swinging bag turn the same impulse into
// a different task. The bag rides the final wrist, never the lamp clock.
const lantern = carry(
  3.84,
  718,
  [
    [0, rest],
    [0.72, raised],
    ...bounce(lifted, 0.63, 1.52),
    [2.42, tucked],
    [3.18, raised],
    [3.84, rest],
  ],
  [[1.52, 1.18]],
  {
    props: [
      prop("lamp", "sphere", [0.141, 0.141, 0.141], paint.ceramic, local("rail", 0, 0.124, 0)),
      prop(
        "satchel",
        "box",
        [0.16, 0.245, 0.215],
        paint.wood,
        fit(joint("leftHand", -0.035, -0.167, 0.02)),
      ),
    ],
    light: local("lamp", 0, 0.044, 0),
    tracks: [
      reach(
        "baggage",
        "leftHand",
        fit(actor(0.31, 0.928, flow([0, 0.095], [0.4, -0.038], [0.61, 0.195], [1, 0.095]))),
        { turn: [0, 0, 0] },
      ),
      grip("left", 0.69),
      voice(
        [
          [2.47, "OH"],
          [2.69, "AA"],
          [2.9, "rest"],
        ],
        { gesture: 0 },
      ),
    ],
  },
);

// A moving external light causes the same staggered reaction in free
// joints while the legs follow the continuous gait integrator.
const lightning = accents(
  [
    [1.08, 1.41],
    [1.62, 0.86],
  ],
  3.42,
  fit(actor(-0.635, 1.78, 0.724)),
  1,
);
const shield: MotionRequest = {
  version: 1,
  duration: 3.42,
  seed: 499,
  events: lightning.events,
  props: lightning.props,
  tracks: [
    {
      kind: "gait",
      id: "run",
      speed: flow([0, 1.52], [0.28, 1.41], [0.49, 0.41], [0.79, 1.68], [1, 1.49]),
      cadence: 2.4,
      lift: 0.138,
    },
    reach("shade", "leftHand", fit(actor(0.023, 1.673, 0.257)), {
      turn: [-2.47, -0.39, -1.21],
      start: 1.086,
      duration: 1.46,
      fadeIn: 0.31,
      fadeOut: 0.55,
    }),
    grip("left", 0.084, { spread: 0.38 }),
    gaze(fit(actor(arc([0, 0], [0.39, -1.13], [0.72, 0.44], [1, 0]), 1.45, 1.42))),
    ...lightning.tracks,
  ],
};

const surge = accents(
  [
    [1.1, 1.12],
    [2, 1.44],
  ],
  3.48,
  fit(world(0, 1.245, 0.524)),
  1,
);
const field: MotionRequest = {
  version: 1,
  duration: 3.48,
  seed: 557,
  events: surge.events,
  props: [
    {
      ...prop("field", "box", [1.09, 1.87, 0.024], paint.sea, fit(world(0, 1, 0.554))),
      opacity: arc([0, 0.11], [0.54, 0.46], [0.78, 0.024], [1, 0]),
    },
    ...surge.props,
  ],
  tracks: [
    ...stagger(0.156, 0.241),
    travel([
      flow([0, 0], [0.34, 0.083], [0.59, -0.069], [0.89, 0]),
      flow([0, -0.09], [0.33, -0.125], [0.55, -0.091], [0.67, -0.42], [1, -0.128]),
      flow([0, -0.08], [0.31, 0.13], [0.41, 0.032], [0.575, 0.122], [0.716, -0.16], [1, -0.038]),
    ]),
    carriage({
      spine: [
        flow([0, 0.12], [0.32, 0.31], [0.55, 0.17], [0.68, -0.24], [0.85, 0.34], [1, 0.08]),
        0,
        0,
      ],
    }),
    ...(["left", "right"] as const).flatMap((side, i) => {
      const s = 1 - 2 * i;
      return [
        reach(
          side + "Pad",
          side + "Hand",
          fit(
            world(
              flow(
                [0, s * 0.23],
                [0.4, s * 0.19],
                [0.63, s * 0.426],
                [0.83, s * 0.39],
                [1, s * 0.187],
              ),
              flow(
                [0, 1.17],
                [0.3, 1.31 + s * 0.114],
                [0.56, 1.26 + s * 0.069],
                [0.67, 1.31],
                [1, 1.028],
              ),
              flow([0, 0.237], [0.25 + i * 0.05, 0.52], [0.575, 0.52], [0.68, 0.131], [1, 0.255]),
            ),
          ),
          { turn: [-2.94, s * 1.57, 0], pole: [s, -1, -0.45] },
        ),
        grip(side, arc([0, 0.39], [0.29, 0.02], [0.63, 0.04], [1, 0.52])),
      ];
    }),
    ...surge.tracks,
  ],
};

// In a flash crowd the same source is placed once. Partner B reacts
// later through its own event clock, with a different independent shape.
const scare = accents([[0.97, 1.38]], 3.52, fit(world(-0.428, 1.635, 0.815)), 1);
const late = accents([[1.21, 1]], 3.52, world(0, 0, 0), -1);
const crowd: MotionRequest = {
  version: 1,
  duration: 3.52,
  seed: 785,
  events: [...scare.events, { id: "echo", time: 1.21 }],
  props: [
    ...scare.props,
    {
      ...prop("witness", "actor", [1, 1, 1], paint.sea, fit(world(0.97, 0, -0.35)), [0, -0.39, 0]),
      actor: {
        version: 1,
        duration: 3.52,
        seed: 108,
        events: late.events,
        tracks: [
          ...stagger(0.154, -0.17),
          travel([0, flow([0, -0.05], [0.34, -0.055], [0.503, -0.331], [1, -0.06]), 0]),
          carriage({
            spine: [flow([0, 0.11], [0.36, 0.14], [0.54, 0.44], [1, 0.05]), -0.19, 0.11],
            rightUpperArm: [arc([0, -0.2], [0.35, -0.19], [0.47, -1.24], [1, -0.18]), 0, -0.44],
            rightForearm: [arc([0, -0.32], [0.375, -0.38], [0.48, -1.56], [1, -0.52]), 0, 0],
          }),
          ...late.tracks,
        ],
      },
    },
  ],
  tracks: [
    ...stagger(0.19, 0.124),
    travel([
      flow([0, 0], [0.28, 0.02], [0.45, 0.139], [1, 0.013]),
      flow([0, -0.068], [0.28, -0.073], [0.46, -0.29], [1, -0.056]),
      0,
    ]),
    carriage({
      spine: [flow([0, 0.02], [0.28, 0.08], [0.395, -0.21], [0.54, 0.27], [1, 0.067]), 0, -0.122],
      leftUpperArm: [-0.45, 0, arc([0, 0.22], [0.26, 0.24], [0.44, 1.2], [1, 0.17])],
      leftForearm: [-0.56, 0, 0],
    }),
    gaze(fit(world(flow([0, 0], [0.35, -0.64], [0.72, 1.57], [1, 1.39]), 1.41, 1.064))),
    face({ browInnerUp: 0.56 }),
    ...scare.tracks,
  ],
};

/** The titles and visual witnesses are editorial metadata. */
export const impacts = group("Light and impact", [
  {
    id: "flash-pistol",
    name: "Pistol flash on cue",
    description:
      "A compact blue stage prop lights up. A quick wrist bounce travels through the shoulders, then settles.",
    expected: ["One flash precedes the wrist peak."],
    ...compact,
  },
  {
    id: "flash-shotgun",
    name: "Shotgun flash on cue",
    description:
      "A broad teal silhouette and a brighter flash accompany a two-handed recoil and a deep recovery.",
    expected: ["The second hand follows without slipping."],
    ...broad,
  },
  {
    id: "flash-echo",
    name: "Back-to-back echoes",
    description:
      "A three-beat exchange of lights passes between two back-to-back stunt performers.",
    expected: ["The blue performer responds only on the middle beat."],
    ...alternating,
  },
  {
    id: "flash-lantern",
    name: "The lantern flares",
    description:
      "Lift a lamp while carrying a satchel, flinch at its glow and duck before calling out.",
    expected: ["Light moves with the lamp while the bag follows the opposite arm."],
    ...lantern,
  },
  {
    id: "flash-dash",
    name: "Caught in the storm",
    description:
      "A runner slows under two flashes, shades the eyes with one arm and picks up speed again.",
    expected: ["The shade lifts between two cues."],
    ...shield,
  },
  {
    id: "flash-field",
    name: "The barrier gives way",
    description:
      "Two palms meet a light screen. It pulses twice and fades as the performer springs back into a crouch.",
    expected: ["Both hands stay at the barrier through the first flash."],
    ...field,
  },
  {
    id: "flash-crowd",
    name: "A delayed startle",
    description:
      "Two witnesses recoil in sequence. One turns to check on the other while the second is still ducking.",
    expected: ["The second performer starts later."],
    ...crowd,
  },
]);
