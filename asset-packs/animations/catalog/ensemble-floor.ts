import type { MotionProp, MotionTrack } from "@scenurgy/asset-sdk";
import {
  actor,
  arc,
  face,
  fit,
  forward,
  grip,
  group,
  paint,
  prop,
  reach,
  world,
} from "./authoring";
import { accent, carriage, palm, stagger, travel } from "./duet-staging";
import { curve, fan, jump, performer } from "./ensemble-staging";
import { sides } from "./stunt-tracks";

// Relative X is mirrored about the line between runners. A 340 mm baton
// permits two grips 160 mm apart and a little clearance at both ends.
const batonX = arc([0.17, 0.218], [0.4, 0.42], [0.6, 0.42], [0.84, 0.622]);
const batonY = arc([0.14, 1.06], [0.4, 1.32], [0.51, 1.27], [0.6, 1.35], [0.86, 1.08]);

/** @param s - +1 for the giver, −1 for the adjacent receiver.
 * @returns A runner on the common route. Only the inside hand leaves the
 * gait. During the exchange both palms lag the cylinder axis by 46 mm. */
function runner(s: 1 | -1): MotionTrack[] {
  const side = s === 1 ? "left" : "right";
  const hold =
    s === 1 ? arc([0.5, 0.77], [0.6, 0.084], [1, 0.44]) : arc([0, 0.41], [0.4, 0.07], [0.5, 0.79]);
  return [
    {
      kind: "gait",
      id: "sprint",
      speed: arc([0, 1.12], [0.38, 2.03], [0.66, 1.92], [1, 1.36]),
      cadence: 3.06,
      stance: 0.46,
      lift: 0.14,
      swing: 0.59,
    },
    carriage({
      chest: [0.089, accent(0.13, 0.48, 0.86, 0, 0.28 * s), 0],
      neck: [0, accent(0.04, 0.37, 0.75, 0, 0.53 * s), 0],
    }),
    reach(
      "exchange",
      side + "Hand",
      fit(
        actor(
          s === 1
            ? arc([0.17, 0.256], [0.4, 0.458], [0.6, 0.458], [0.84, 0.21])
            : arc([0.17, -0.21], [0.4, -0.458], [0.6, -0.458], [0.84, -0.256]),
          s === 1
            ? arc([0.14, 0.98], [0.4, 1.24], [0.51, 1.19], [0.6, 1.27], [0.86, 1.03])
            : arc([0.14, 1.02], [0.4, 1.4], [0.51, 1.35], [0.6, 1.43], [0.86, 1.16]),
          0.204,
        ),
      ),
      { turn: forward },
    ),
    grip(side, hold, { fingers: { Thumb: 0.25 } }),
    face({ jawOpen: 0.23, browDownLeft: 0.46 }),
  ];
}

// A bowed rope revolves about the Z line between two turners. One turn
// starts overhead. The middle drops to 60 mm, underneath the tucked feet.
// Sixteen equal depth intervals preserve the silhouette around the bend.
const wave = (t: number) => Math.sin(2 * Math.PI * t);
const lift = (t: number) => Math.cos(2 * Math.PI * t);
/** @param u - Distance fraction between the turning hands.
 * @returns A point on the rotating parabolic bow, including handle motion.
 * The cross section at each depth follows a circle about the same axis. */
function strand(u: number) {
  const radius = 0.17 + 0.93 * 4 * u * (1 - u);
  return fit(
    world(
      curve((t) => 0.21 + radius * wave(t)),
      curve((t) => 1.16 + radius * lift(t)),
      0.42 + 2.76 * u,
    ),
  );
}
const rope: MotionProp[] = Array.from({ length: 16 }, (_, i) => ({
  ...prop("cord" + String(i), "cylinder", [0.028, 1, 0.028], paint.coral, strand(i / 16)),
  end: strand((i + 1) / 16),
}));

/** @param s - Sign of the near or far end in performer coordinates.
 * @returns A turning arm, rocking torso and free balancing arm. Both hands
 * on the cord point forward, with the centre of the palm 55 mm ahead. */
function turner(s: 1 | -1): MotionTrack[] {
  const side = s === 1 ? "left" : "right";
  return [
    ...stagger(0.18, 0.112 * s),
    travel([curve((t) => 0.091 * s * wave(t)), accent(0.17, 0.5, 0.86, -0.065, -0.22), 0]),
    carriage({
      spine: [accent(0.14, 0.5, 0.88, 0.09, 0.24), curve((t) => 0.22 * s * wave(t)), 0],
      [s === 1 ? "rightUpperArm" : "leftUpperArm"]: [
        -0.25,
        0,
        accent(0.22, 0.54, 0.89, -0.33 * s, -1.15 * s),
      ],
      [s === 1 ? "rightForearm" : "leftForearm"]: [-0.73, 0, 0],
    }),
    reach(
      "turn",
      side + "Hand",
      fit(
        world(
          curve((t) => s * (0.21 + 0.17 * wave(t))),
          curve((t) => 1.16 + 0.17 * lift(t)),
          0.365,
        ),
      ),
      { turn: forward },
    ),
    grip(side, 0.73),
    face({ mouthSmileRight: 0.51 }),
  ];
}

/** @param sign - Selects opposite diagonals along the line.
 * @param at - Phase at the top of this performer's jump.
 * @returns An independent spring with a slight delay between head and arms. */
function dancer(sign: number, at: number): MotionTrack[] {
  return [
    ...jump(3.6, at, 0.59, 0.26, 0.213),
    fan(at, sign),
    carriage({
      spine: [
        accent(at - 0.18, at - 0.12, at + 0.04, 0.02, 0.34),
        0,
        accent(at - 0.1, at, at + 0.1, 0, 0.181 * sign),
      ],
      head: [-0.093, accent(at - 0.21, at - 0.12, at + 0.07, 0, -0.52), 0],
    }),
    grip("left", accent(at - 0.1, at, at + 0.16, 0.48, 0.06), { spread: 0.64 }),
    face({ mouthSmileLeft: 0.71 }),
  ];
}

/** @param sign - Reverse foot stagger for the opposite dancer.
 * @returns Hands that lift together to leave room for a running bow.
 * The four palm pads meet 20 mm ahead of each wrist pivot. */
function arch(sign: number): MotionTrack[] {
  return [
    ...stagger(0.164, 0.081 * sign),
    travel([0, arc([0, -0.21], [0.32, -0.048], [0.7, -0.048], [0.94, -0.24]), 0.068]),
    carriage({
      spine: [arc([0, 0.26], [0.29, 0.14], [0.74, 0.14], [1, 0.34]), 0, 0],
      neck: [-0.07, arc([0.26, -0.48 * sign], [0.74, 0.48 * sign]), 0],
    }),
    ...sides.flatMap(([side, s]) =>
      palm(
        side,
        [
          0.225 * s,
          arc([0, 0.994], [0.3, 1.69], [0.72, 1.69], [1, 0.98]),
          arc([0, 0.32], [0.25, 0.5], [0.77, 0.5], [1, 0.29]),
        ],
        0.08,
      ),
    ),
    face({ mouthSmileRight: 0.68 }),
  ];
}

export const floorStudies = group("Ensemble", [
  {
    id: "ensemble-relay",
    name: "Baton on the run",
    description:
      "Two runners match pace. One grips the upper half before the other lets go of the lower half.",
    duration: 2.8,
    seed: 4171,
    events: [
      { id: "overlap", time: 1.12 },
      { id: "free", time: 1.68 },
    ],
    expected: [
      "The baton travels between lanes.",
      "Both runners keep striding throughout the exchange.",
    ],
    tracks: runner(1),
    props: [
      prop(
        "baton",
        "cylinder",
        [0.031, 0.34, 0.031],
        paint.amber,
        fit(actor(batonX, batonY, 0.25)),
      ),
      performer("receiver", 2.8, [0.84, 0, 0], runner(-1)),
    ],
  },
  {
    id: "ensemble-rope",
    name: "Between the rope turners",
    description:
      "Two turners swing a long rope. The performer in the middle folds both legs and lands on the same mark.",
    duration: 2.4,
    seed: 4172,
    events: [
      { id: "pass", time: 1.2 },
      { id: "landing", time: 1.49 },
    ],
    expected: [
      "The cord travels through both sides of the stage.",
      "The middle of the bow clears both feet during flight.",
    ],
    tracks: turner(1),
    props: [
      ...rope,
      performer("turner", 2.4, [0, 3.6, Math.PI], turner(-1)),
      performer(
        "jumper",
        2.4,
        [0.21, 1.8, 0],
        [...jump(2.4, 0.5, 0.58, 0.28), fan(0.5, -1), face({ jawOpen: 0.37 })],
      ),
    ],
  },
  {
    id: "ensemble-canon",
    name: "Four jumps in canon",
    description:
      "Four dancers pass a spring down the line. Each answers the previous diagonal with the other arm.",
    duration: 3.6,
    seed: 4173,
    events: [0.265, 0.42, 0.575, 0.73].map((phase, i) => ({
      id: "crest" + String(i),
      time: 3.6 * phase,
    })),
    expected: [
      "The wave moves left to right across four sets of ankles.",
      "All four settle back on their original marks.",
    ],
    tracks: dancer(1, 0.265),
    props: [
      performer("second", 3.6, [1.4, 0.24, 0], dancer(-1, 0.42)),
      performer("third", 3.6, [2.8, 0, 0], dancer(1, 0.575)),
      performer("fourth", 3.6, [4.2, 0.24, 0], dancer(-1, 0.73)),
    ],
  },
  {
    id: "ensemble-bridge",
    name: "Through the rising arch",
    description:
      "A runner bows into the opening between two dancers. Their hands come down together as the runner leaves.",
    duration: 3,
    seed: 4174,
    events: [
      { id: "open", time: 0.9 },
      { id: "under", time: 1.5 },
      { id: "close", time: 2.16 },
    ],
    expected: [
      "Opposite palms stay together above the runner.",
      "The bowed head crosses below the arms and rises outside.",
    ],
    tracks: arch(1),
    props: [
      performer("far", 3, [0, 1.04, Math.PI], arch(-1)),
      performer(
        "runner",
        3,
        [-2.1, 0.52, Math.PI / 2],
        [
          {
            kind: "gait",
            id: "passage",
            speed: 1.4,
            cadence: 2.83,
            lift: 0.113,
            swing: 0.18,
            load: accent(0.19, 0.5, 0.81, 0, 1),
          },
          carriage({
            spine: [arc([0.15, 0.03], [0.33, 0.75], [0.63, 0.75], [0.85, 0.03]), 0, 0],
            neck: [-0.169, 0, 0],
            leftUpperArm: [0.32, 0, 0.09],
            rightUpperArm: [0.33, 0, -0.09],
            leftForearm: [-1.42, 0, 0],
            rightForearm: [-1.48, 0, 0],
          }),
          grip("left", 0.55),
          grip("right", 0.55),
        ],
      ),
    ],
  },
]);
