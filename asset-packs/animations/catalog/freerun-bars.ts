import type {
  MotionPath,
  MotionTarget,
  MotionTrack,
  MotionValue,
  MotionWindow,
} from "@scenurgy/asset-sdk";
import { arc, face, fit, flow, grip, group, local, paint, prop, reach, world } from "./authoring";
import { accent } from "./duet-staging";
import { body, plants, pose, sides } from "./stunt-tracks";
import { arms, deck, legs } from "./freerun-tracks";

/** @param frame - World or parent coordinates of the horizontal bar axis.
 * @param width - Span in metres.
 * @returns A 32 mm grip. Keep +X across the bar so offsets stay editable
 * along the same axis even on a translating trolley. */
function bar(frame: MotionTarget, width = 0.93) {
  return prop("crossbar", "box", [width, 0.032, 0.032], paint.amber, fit(frame));
}

/** @param offsets - Mirrored distances to the two wrists in reference metres.
 * @param window - Timed release in seconds. Omit to maintain both grips.
 * @param curl - Closure of the four fingers from loose to fully folded.
 * @returns Two grips sharing the observed parent, with separate elbow poles.
 * The fingers start down in bind. Rotating almost half a turn lifts them
 * around the rail 55 mm above and 38 mm in front of each wrist. */
function hang(
  offsets: number,
  window: Partial<MotionWindow> = {},
  curl: MotionValue = 0.81,
): MotionTrack[] {
  return sides.flatMap(([side, s]) => [
    reach(side + "Hold", side + "Hand", fit(local("crossbar", s * offsets, -0.055, -0.038)), {
      ...window,
      hard: true,
      contact: true,
      turn: [-Math.PI, (s * Math.PI) / 2, 0],
      pole: [s * 0.54, -0.31, 1],
    }),
    grip(side, curl, { fingers: { Thumb: 0.31 } }),
  ]);
}

/** @param length - Take duration in seconds.
 * @param end - Normalized release phase.
 * @param impact - Normalized beginning of the landing.
 * @param z - Landing depth in reference metres.
 * @returns A grip release, opening fingers and two independent ankle locks.
 * Allow the arms 220 ms to unwind after release. Start ankle blending while
 * descending so the toes level before bearing weight on the stage. */
function drop(length: number, end: number, impact: number, z: number): MotionTrack[] {
  return [
    ...hang(
      0.255,
      { duration: length * end + 0.22, fadeOut: 0.22 },
      arc([end - 0.04, 0.81], [end + 0.08, 0.09], [1, 0.28]),
    ),
    ...plants("touch", { start: length * impact - 0.065, fadeIn: 0.105 }, 0, 0, z),
    face({
      jawOpen: accent(end - 0.08, impact, 1, 0.11, 0.54),
      browDownLeft: 0.44,
      browDownRight: 0.54,
    }),
  ];
}

// The free arms are already high when the bar lets go. Reach replaces them
// up to that point. The elbows soften during the check after touchdown.
const release = arms(flow([0.55, -2.69], [0.7, -1.22], [0.8, -0.83], [1, -0.14]), 0.34, -0.38);
const land = flow([0.55, 0], [0.75, 0.17], [0.82, 0.49], [1, 0.05]);
const travel = flow([0, 0], [0.11, 0.04], [0.42, 1.47], [0.61, 2.43], [0.78, 2.63], [1, 2.63]);

/** @param s - Anatomical side, +1 left. @param start - Clock-phase offset.
 * @param length - Take duration in seconds.
 * @returns A grip track that only travels between fixed holds, lifting
 * clear and opening the fingers in a shorter interval on each transfer.
 * Successive steps are 300 mm. Both grips begin 210 mm from centre. */
function traverse(s: number, start: number, length: number): MotionTrack[] {
  const side = s > 0 ? "left" : "right";
  const x = 0.21 * s - 0.3;
  const path: MotionPath = [
    arc([start, x], [start + 0.12, x + 0.3], [start + 0.45, x + 0.3], [start + 0.57, x + 0.6]),
    arc(
      ...[start, start + 0.45].flatMap(
        (t) =>
          [
            [t, -0.055],
            [t + 0.06, 0.026],
            [t + 0.12, -0.055],
          ] as const,
      ),
    ),
    arc(
      ...[start, start + 0.45].flatMap(
        (t) =>
          [
            [t, -0.038],
            [t + 0.06, -0.121],
            [t + 0.12, -0.038],
          ] as const,
      ),
    ),
  ];
  const curl = arc(
    ...[start, start + 0.45].flatMap(
      (t) =>
        [
          [t - 0.03, 0.81],
          [t + 0.04, 0.12],
          [t + 0.14, 0.81],
        ] as const,
    ),
  );
  // The free path is stationary outside each transfer. Overlay a contact
  // only for the three holds, preserving the same orientation and pole.
  const hold = (
    label: string,
    target: MotionTarget,
    window: Partial<MotionWindow>,
    contact: boolean,
  ) =>
    reach(side + label, side + "Hand", fit(target), {
      ...window,
      contact,
      hard: true,
      turn: [-Math.PI, (s * Math.PI) / 2, 0],
      pole: [s * 0.65, -0.2, 1],
    });
  return [
    hold("Transfer", local("crossbar", ...path), {}, false),
    grip(side, curl),
    ...(
      [
        [0, start],
        [start + 0.12, start + 0.45],
        [start + 0.57, 1],
      ] as const
    ).map(([a, b], index) =>
      hold(
        "Grip" + String(index),
        local("crossbar", x + index * 0.3, -0.055, -0.038),
        { start: length * a, duration: length * (b - a) },
        true,
      ),
    ),
  ];
}

export const suspended = group("Freerunning", [
  {
    id: "free-lache",
    name: "Swing and release to the far mark",
    description:
      "Pump the legs behind the bar, sweep the heels through, let go together and brake on the distant mat.",
    expected: [
      "Both wrists remain fixed as the heels pass underneath.",
      "The hands release before the ankles lock onto the mat.",
    ],
    duration: 3.25,
    seed: 3814,
    events: [
      { id: "backswing", time: 0.65 },
      { id: "release", time: 1.755 },
      { id: "landing", time: 2.405 },
    ],
    props: [bar(world(0, 2.34, 0)), deck("mat", [0, 0, 1.32], [0.86, 0.04, 0.76])],
    tracks: [
      body(
        [
          0,
          flow(
            [0, 0.4],
            [0.2, 0.53],
            [0.39, 0.34],
            [0.54, 0.48],
            [0.59, 0.52],
            [0.74, -0.02],
            [0.81, -0.24],
            [1, -0.04],
          ),
          flow(
            [0, -0.05],
            [0.2, -0.49],
            [0.39, -0.07],
            [0.54, 0.45],
            [0.74, 1.25],
            [0.82, 1.39],
            [1, 1.32],
          ),
        ],
        [flow([0, 0], [0.2, 0.42], [0.38, 0], [0.54, -0.43], [0.74, 0]), 0, 0],
      ),
      pose({
        ...release,
        ...legs(
          flow([0, -0.47], [0.2, 0.23], [0.37, -0.71], [0.53, -1.14], [0.73, -0.23]),
          flow([0, 0.79], [0.2, 1.18], [0.34, 0.76], [0.5, 0.19], [0.7, 0.46]),
        ),
        spine: [land, 0, 0],
        neck: [-0.12, 0, 0],
      }),
      ...drop(3.25, 0.54, 0.74, 1.32),
    ],
  },
  {
    id: "free-shimmy",
    name: "Hand traverse along a lintel",
    description:
      "Shift onto the trailing hand, reach wide and bring the other hand across twice while the legs counter-swing.",
    expected: [
      "The leading grip advances while its partner holds.",
      "The heel swing reverses on each transfer.",
    ],
    duration: 4,
    seed: 3815,
    events: [
      { id: "firstGrip", time: 0.88 },
      { id: "secondGrip", time: 2.68 },
    ],
    props: [bar(world(0, 2.24, 0), 1.36)],
    tracks: [
      body([
        flow(
          [0, -0.3],
          [0.095, -0.34],
          [0.23, -0.15],
          [0.36, 0.024],
          [0.5, 0],
          [0.68, 0.15],
          [0.81, 0.326],
          [1, 0.3],
        ),
        arc(
          [0, 0.35],
          [0.15, 0.43],
          [0.25, 0.37],
          [0.36, 0.43],
          [0.49, 0.34],
          [0.6, 0.43],
          [0.7, 0.37],
          [0.81, 0.43],
          [1, 0.35],
        ),
        -0.115,
      ]),
      ...traverse(1, 0.1, 4),
      ...traverse(-1, 0.31, 4),
      pose({ ...legs(-0.38, 1.32), rightShin: [1.04, 0, 0], head: [0, 0.47, 0] }),
      { kind: "cycle", id: "swing", joint: "hips", frequency: 1 / 1.8, amplitude: [0, 0, 0.115] },
      {
        kind: "cycle",
        id: "counter",
        joint: "spine",
        frequency: 1 / 1.8,
        amplitude: [0, 0, -0.18],
      },
      face({ jawOpen: 0.17, browDownRight: 0.51 }),
    ],
  },
  {
    id: "free-trolley",
    name: "Trolley ride over a barrier",
    description:
      "Gather the knees over the barrier while riding an overhead handle, then drop beyond the end of its track.",
    expected: [
      "Both wrists ride the moving frame.",
      "The ankles pass over the barrier before the handle stops.",
    ],
    duration: 3.4,
    seed: 3816,
    events: [
      { id: "clear", time: 1.36 },
      { id: "exit", time: 2.04 },
    ],
    props: [
      prop("guide", "box", [0.08, 0.055, 3.02], paint.steel, fit(world(0, 2.58, 1.32))),
      prop("truck", "box", [0.11, 0.25, 0.18], paint.ink, fit(world(0, 2.45, travel))),
      bar(local("truck", 0, -0.125, 0), 0.68),
      deck("barrier", [0, 0.54, 1.32], [1.01, 0.54, 0.22], paint.coral),
    ],
    tracks: [
      body([
        0,
        flow(
          [0, 0.38],
          [0.21, 0.35],
          [0.39, 0.43],
          [0.57, 0.36],
          [0.61, 0.37],
          [0.74, -0.02],
          [0.81, -0.24],
          [1, -0.04],
        ),
        flow(
          [0, -0.11],
          [0.11, -0.12],
          [0.42, 1.39],
          [0.61, 2.37],
          [0.74, 2.62],
          [0.8, 2.74],
          [1, 2.69],
        ),
      ]),
      pose({
        ...release,
        ...legs(
          arc([0, -0.54], [0.2, -0.75], [0.34, -1.97], [0.47, -1.98], [0.71, -0.24]),
          arc([0, 1.05], [0.35, 2.09], [0.45, 2.03], [0.72, 0.48]),
          0.14,
        ),
        spine: [land, 0, 0],
        head: [accent(0.12, 0.37, 0.56, 0, 0.43), 0, 0],
      }),
      ...drop(3.4, 0.6, 0.74, 2.69),
    ],
  },
  {
    id: "free-kip",
    name: "Kipping pull to the crossbar",
    description:
      "Load the swing, lift the knees, open the hips into a high pull and lower to a quiet hang.",
    expected: [
      "The knees rise before the chin.",
      "Both wrists stay put as the head rises above the bar and sinks again.",
    ],
    duration: 3.1,
    seed: 3817,
    events: [
      { id: "knees", time: 1.24 },
      { id: "chin", time: 1.798 },
    ],
    props: [bar(world(0, 2.36, 0))],
    tracks: [
      body([
        0,
        flow(
          [0, 0.35],
          [0.18, 0.4],
          [0.32, 0.35],
          [0.44, 0.51],
          [0.58, 0.85],
          [0.66, 0.83],
          [0.89, 0.36],
          [1, 0.35],
        ),
        flow(
          [0, -0.13],
          [0.18, -0.28],
          [0.34, -0.08],
          [0.5, -0.32],
          [0.61, -0.24],
          [0.91, -0.08],
          [1, -0.12],
        ),
      ]),
      ...hang(0.31),
      pose({
        ...legs(
          flow([0, -0.26], [0.18, 0.12], [0.39, -1.86], [0.6, -0.32], [0.85, -0.71], [1, -0.27]),
          flow([0, 0.62], [0.18, 1.21], [0.41, 2.07], [0.6, 0.51], [0.84, 1.24], [1, 0.63]),
        ),
        spine: [arc([0, 0], [0.18, 0.2], [0.37, -0.16], [0.56, 0.1], [1, 0]), 0, 0],
        head: [accent(0.23, 0.54, 0.8, -0.1, -0.47), 0, 0],
      }),
      face({
        jawOpen: accent(0.36, 0.63, 0.91, 0.15, 0.57),
        browDownRight: 0.65,
        browDownLeft: 0.64,
      }),
    ],
  },
]);
