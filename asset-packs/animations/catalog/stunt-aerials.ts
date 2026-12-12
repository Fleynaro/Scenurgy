import type { MotionPath, MotionTrack } from "@scenurgy/asset-sdk";
import { arc, face, fit, fractions, grip, group, paint, prop, reach, world } from "./authoring";
import { body, flight, plants, pose, sides } from "./stunt-tracks";

/** @param duration - Score length in seconds.
 * @param start - Takeoff phase in [0,1].
 * @param end - Touchdown phase in [0,1].
 * @param depth - Forward distance in reference metres.
 * @param turn - Body rotation in radians about the pelvis.
 * @param ledge - Starting platform elevation in reference metres.
 * @returns A two-foot release, free flight and independent landing pins.
 * The extra root layers only replace the path outside flight. Fade over
 * the last 58 ms of extension and the first 58 ms of landing to blend
 * contact IK with the airborne FK pose without pinning a foot in mid-air. */
export function jump(
  duration: number,
  start: number,
  end: number,
  depth: number,
  turn?: MotionPath,
  ledge = 0,
): MotionTrack[] {
  const launch = duration * start,
    land = duration * end;
  const z = arc([start - 0.1, 0], [start, depth * 0.055], [end, depth * 0.945], [end + 0.1, depth]);
  const height = flight(land - launch, start, end, ledge, 0);
  return [
    body([0, height, z], turn),
    {
      kind: "root",
      id: "coil",
      hard: true,
      priority: 1,
      duration: launch,
      relative: true,
      move: fractions([
        0,
        arc([0, ledge - 0.026], [0.72, ledge - 0.215], [1, ledge]),
        arc([0, 0], [0.72, -0.072], [1, depth * 0.055]),
      ]),
    },
    {
      kind: "root",
      id: "absorb",
      hard: true,
      priority: 1,
      start: land,
      relative: true,
      move: fractions([
        0,
        arc([0, 0], [0.26, -0.247], [1, -0.035]),
        arc([0, depth * 0.945], [0.29, depth + 0.053], [1, depth]),
      ]),
    },
    ...plants("load", { duration: launch, fadeOut: 0.058 }, 0, ledge),
    ...plants("land", { start: land, fadeIn: 0.058 }, 0, 0, depth),
  ];
}

// A neutral ankle near both sides of the flight window keeps the blend
// with a newly planted foot short. Knee and hip curves diverge in between.
const fold = arc([0.3, -0.15], [0.46, -1.91], [0.486, -1.87], [0.67, -0.15]);
const tuck = arc([0.3, 0.3], [0.46, 2.36], [0.49, 2.26], [0.67, 0.3]);
const gather = arc([0, 0.17], [0.22, 0.78], [0.34, 0.06], [0.52, 0.6], [0.71, 0.08], [1, 0.28]);
const overhead = arc(
  [0, -0.09],
  [0.155, 0.53],
  [0.423, -2.42],
  [0.56, -2.31],
  [0.74, -0.91],
  [1, -0.08],
);
const open = arc([0, 0.16], [0.31, 0.42], [0.53, 1.42], [0.8, 0.92], [1, 0.15]);
const wheel = arc([0.12, 0], [0.88, -2 * Math.PI]);
const splits = arc([0.17, 0.09], [0.37, 0.86], [0.495, 1.33], [0.58, 1.37], [0.83, 0.08]);
const cartArm = arc([0, 0.3], [0.25, 2.87], [0.73, 2.88], [1, 0.19]);
const spin = arc([0.28, 0], [0.68, 2 * Math.PI]);
const pike = arc([0.31, -0.17], [0.47, -1.64], [0.53, -1.67], [0.65, -0.17]);
const chest = arc(
  [0, 0.04],
  [0.21, 0.45],
  [0.33, 0.06],
  [0.5, 0.68],
  [0.63, 0.03],
  [0.73, 0.38],
  [1, 0.04],
);
const out = arc([0, -0.09], [0.19, 0.64], [0.42, -1.91], [0.54, -1.63], [0.74, -0.86], [1, -0.15]);

/** @param x - Centre of the landing row.
 * @returns Inlaid alignment stripes on a lateral tumbling lane. */
function stripe(x: number) {
  return prop("line" + String(x), "box", [0.038, 0.004, 0.88], paint.teal, fit(world(x, 0, 0)));
}

export const aerials = group("Aerial acrobatics", [
  {
    id: "stunt-front-tuck",
    name: "Forward somersault",
    description:
      "Drive out of a squat, fold the knees under the chest and open the legs to catch the landing.",
    expected: [
      "The head drops below the pelvis at inversion.",
      "Both feet settle beyond the launch mark.",
    ],
    duration: 2.25,
    seed: 2431,
    events: [
      { id: "invert", time: 1.08 },
      { id: "touch", time: 1.4625 },
    ],
    props: [prop("lane", "box", [0.98, 0.06, 2.28], paint.teal, fit(world(0, -0.03, 0.51)))],
    tracks: [
      ...jump(2.25, 0.31, 0.65, 0.94, [arc([0.265, 0], [0.695, 2 * Math.PI]), 0, 0]),
      pose({
        leftThigh: [fold, 0, 0.12],
        rightThigh: [fold, 0, -0.13],
        leftShin: [tuck, 0, 0],
        rightShin: [tuck, 0, 0],
        leftFoot: [-0.14, 0, 0],
        rightFoot: [-0.14, 0, 0],
        spine: [gather, 0, 0],
        neck: [0.18, 0, 0],
        leftUpperArm: [
          arc([0, 0.1], [0.21, 0.56], [0.34, -1.56], [0.49, -0.38], [0.69, -1.38], [1, -0.11]),
          0,
          0.27,
        ],
        rightUpperArm: [
          arc([0, 0.07], [0.21, 0.58], [0.33, -1.41], [0.49, -0.33], [0.68, -1.46], [1, -0.08]),
          0,
          -0.26,
        ],
        leftForearm: [-0.54, 0, 0],
        rightForearm: [-0.62, 0, 0],
      }),
      grip("left", gather),
      grip("right", gather),
      face({ browDownLeft: 0.56, browDownRight: 0.61, jawOpen: gather }),
    ],
  },
  {
    id: "stunt-cartwheel",
    name: "Cartwheel across the lane",
    description:
      "Roll over the left hand, split the legs wide, transfer onto the right palm and rise on the far stripe.",
    expected: [
      "The wrists take successive fixed supports.",
      "At inversion the ankles are above the head on opposite sides.",
    ],
    duration: 3.2,
    seed: 2432,
    events: [
      { id: "leftPalm", time: 1.49 },
      { id: "split", time: 1.6 },
      { id: "rightPalm", time: 1.71 },
    ],
    props: [stripe(0), stripe(2.1)],
    tracks: [
      body(
        [
          arc([0.12, 0], [0.88, 2.1]),
          arc([0, -0.04], [0.22, -0.14], [0.45, 0.106], [0.55, 0.106], [0.78, -0.14], [1, -0.03]),
          0,
        ],
        [0, 0, wheel],
      ),
      pose({
        leftHand: [-1.15, 0, 0],
        rightHand: [-1.15, 0, 0],
        leftUpperArm: [0, 0, cartArm],
        rightUpperArm: [0, 0, arc([0, 0.24], [0.27, -2.88], [0.75, -2.9], [1, -0.26])],
        leftThigh: [-0.09, 0, splits],
        rightThigh: [
          -0.09,
          0,
          arc([0.16, -0.07], [0.4, -1.38], [0.505, -1.33], [0.63, -0.86], [0.84, -0.1]),
        ],
        leftShin: [0.17, 0, 0],
        rightShin: [0.17, 0, 0],
        leftFoot: [0.05, 0, 0],
        rightFoot: [0.05, 0, 0],
        neck: [-0.13, 0, 0],
      }),
      {
        kind: "pose",
        id: "brace",
        hard: true,
        rotations: { leftShoulder: [0, 0, 0.09], rightShoulder: [0, 0, -0.09] },
      },
      ...sides.flatMap(([side, sign]) => [
        reach(side + "Drive", side + "Foot", fit(world(sign * 0.174, 0.0755, -0.006)), {
          duration: 1.025 + sign * 0.156,
          fadeOut: 0.154,
          contact: true,
        }),
        reach(side + "Finish", side + "Foot", fit(world(2.1 + sign * 0.174, 0.0755, -0.006)), {
          start: 2.175 + sign * 0.156,
          fadeIn: 0.154,
          contact: true,
        }),
      ]),
      ...sides.flatMap(([side, sign]) => [
        reach(side + "Support", side + "Hand", fit(world(1.05 - sign * 0.22, 0.058, 0.04)), {
          start: 1.31 - sign * 0.112,
          duration: 0.58,
          fadeIn: 0.18,
          fadeOut: 0.18,
          pole: [sign * 0.64, 0, -1],
          turn: [-Math.PI / 2, 0, (sign * Math.PI) / 2],
          contact: true,
          hard: true,
        }),
        grip(side, 0.06, { spread: 0.53 }),
      ]),
    ],
  },
  {
    id: "stunt-spin",
    name: "A full turn in the air",
    description:
      "Wind the shoulders against the hips, gather both arms to spin and open them to brake over the mark.",
    expected: ["The face points back at half a turn.", "The arms widen again beyond the landing."],
    duration: 2,
    seed: 2433,
    events: [
      { id: "reverse", time: 0.96 },
      { id: "check", time: 1.52 },
    ],
    props: [prop("mark", "box", [0.61, 0.008, 0.61], paint.plum, world(0, -0.004, 0))],
    tracks: [
      ...jump(2, 0.31, 0.65, 0, [0, spin, 0]),
      pose({
        spine: [
          arc([0, 0], [0.22, 0.34], [0.35, 0], [0.74, 0.26], [1, 0]),
          arc([0, 0], [0.21, -0.56], [0.36, 0.36], [0.62, 0.15], [0.76, -0.34], [1, 0]),
          0,
        ],
        head: [0, arc([0, 0], [0.19, -0.32], [0.34, 0.55], [0.58, -0.37], [0.72, 0.06], [1, 0]), 0],
        leftFoot: [-0.17, 0, 0],
        rightFoot: [-0.17, 0, 0],
        leftThigh: [-0.18, 0, 0.03],
        leftShin: [0.37, 0, 0],
        rightThigh: [arc([0.3, -0.18], [0.47, -0.78], [0.66, -0.18]), 0, -0.1],
        rightShin: [arc([0.3, 0.36], [0.49, 1.62], [0.66, 0.36]), 0, 0],
        leftUpperArm: [
          -0.34,
          0,
          arc([0, 0.2], [0.21, 1.36], [0.39, 0.06], [0.58, 0.05], [0.77, 1.56], [1, 0.15]),
        ],
        rightUpperArm: [
          -0.24,
          0,
          arc([0, -0.26], [0.24, -1.31], [0.4, -0.04], [0.58, -0.06], [0.74, -1.43], [1, -0.19]),
        ],
        leftForearm: [-1.13, -0.63, 0],
        rightForearm: [-1.31, 0.69, 0],
      }),
      grip("left", gather),
      grip("right", gather),
    ],
  },
  {
    id: "stunt-hurdle",
    name: "Scissor over the hurdle",
    description:
      "Extend the lead leg, fold the trailing knee to the side and check the forward lean on landing.",
    expected: [
      "The left ankle crosses first.",
      "Both feet clear the crosspiece before reaching the ground.",
    ],
    duration: 2,
    seed: 2434,
    events: [{ id: "straddle", time: 0.96 }],
    props: [
      prop("beam", "box", [1.47, 0.052, 0.07], paint.amber, fit(world(0, 0.373, 0.73))),
      ...sides.map(([side, sign]) =>
        prop(
          side + "Post",
          "box",
          [0.04, 0.37, 0.047],
          paint.ink,
          fit(world(sign * 0.69, 0.185, 0.73)),
        ),
      ),
    ],
    tracks: [
      ...jump(2, 0.31, 0.65, 1.46),
      pose({
        spine: [chest, -0.14, 0.12],
        neck: [-0.19, 0, 0],
        leftFoot: [-0.17, 0, 0],
        rightFoot: [-0.17, 0, 0],
        leftThigh: [arc([0.3, -0.14], [0.44, -1.18], [0.52, -1.11], [0.65, -0.16]), 0, 0.11],
        leftShin: [0.31, 0, 0],
        rightThigh: [
          arc([0.3, -0.13], [0.46, -0.37], [0.57, -0.81], [0.65, -0.18]),
          -0.32,
          arc([0.3, -0.06], [0.47, -0.91], [0.65, -0.09]),
        ],
        rightShin: [arc([0.3, 0.31], [0.46, 1.74], [0.65, 0.35]), 0, 0],
        leftUpperArm: [0.42, 0, open],
        rightUpperArm: [out, 0, -0.28],
        leftForearm: [-0.61, 0, 0],
        rightForearm: [-0.53, 0, 0],
      }),
      grip("left", 0.26, { spread: 0.42 }),
      grip("right", 0.37),
    ],
  },
  {
    id: "stunt-pike",
    name: "Jackknife above the mat",
    description:
      "Lift two straight legs together, sweep the arms toward the toes and unfold in time for a soft landing.",
    expected: [
      "Both ankles come up to hip level.",
      "The fingertips reach well beyond the knees at the fold.",
    ],
    duration: 2.08,
    seed: 2435,
    events: [{ id: "reachToes", time: 1.04 }],
    props: [prop("mat", "box", [0.92, 0.042, 1.73], paint.sea, fit(world(0, -0.021, 0.39)))],
    tracks: [
      ...jump(2.08, 0.31, 0.65, 0.17),
      pose({
        spine: [chest, 0, 0],
        chest: [0.13, 0, 0],
        leftThigh: [pike, 0, 0.02],
        rightThigh: [pike, 0, -0.02],
        leftShin: [0.14, 0, 0],
        rightShin: [0.14, 0, 0],
        leftFoot: [-0.08, 0, 0],
        rightFoot: [-0.08, 0, 0],
        leftUpperArm: [overhead, 0, 0.12],
        rightUpperArm: [overhead, 0, -0.12],
      }),
      ...sides.map(([side]) => grip(side, 0.04, { spread: 0.27 })),
      face({ jawOpen: arc([0, 0.12], [0.48, 0.41], [0.8, 0.09]) }),
    ],
  },
  {
    id: "stunt-drop",
    name: "Drop from the loading dock",
    description:
      "Hop off the edge, flare both arms, compress on the lower floor and steady a wobbling shoulder.",
    expected: [
      "Both ankles begin on the dock.",
      "The hips dip beneath the final standing height before the shoulders settle.",
    ],
    duration: 2.1,
    seed: 2436,
    events: [{ id: "impact", time: 1.218 }],
    props: [
      prop("dock", "box", [0.95, 0.09, 0.67], paint.steel, fit(world(0, 0.455, -0.09))),
      ...sides.map(([side, sign]) =>
        prop(
          side + "Beam",
          "box",
          [0.076, 0.46, 0.58],
          paint.ink,
          fit(world(sign * 0.38, 0.23, -0.1)),
        ),
      ),
    ],
    tracks: [
      ...jump(2.1, 0.32, 0.58, 0.92, undefined, 0.5),
      pose({
        spine: [arc([0, 0.14], [0.2, 0.41], [0.4, 0.09], [0.71, 0.6], [1, 0.05]), 0, 0],
        leftThigh: [-0.29, 0, 0.1],
        rightThigh: [-0.26, 0, -0.14],
        leftShin: [0.52, 0, 0],
        rightShin: [0.58, 0, 0],
        leftUpperArm: [-0.58, 0, open],
        rightUpperArm: [-0.19, 0, arc([0, -0.12], [0.44, -1.57], [0.73, -0.92], [1, -0.21])],
        neck: [-0.08, 0.18, 0],
      }),
      {
        kind: "impulse",
        id: "wobble",
        joint: "chest",
        sync: "impact",
        duration: 0.86,
        amplitude: [0.2, 0.08, -0.33],
        frequency: 2.7,
        damping: 4.4,
      },
      ...sides.map(([side]) => grip(side, 0.13, { spread: 0.44 })),
    ],
  },
  {
    id: "stunt-vault",
    name: "Straddle vault over a vaulting horse",
    description:
      "Press down on the padded top, fan the legs outside its ends and draw the feet together beyond the horse.",
    expected: [
      "Both palms stay put as the hips pass the front edge.",
      "The ankles pass outside opposite ends of the horse.",
    ],
    duration: 2.42,
    seed: 2437,
    events: [
      { id: "press", time: 1.0164 },
      { id: "clear", time: 1.21 },
    ],
    props: [
      prop("pad", "box", [0.705, 0.113, 0.308], paint.coral, fit(world(0, 0.834, 0.821))),
      ...sides.map(([side, sign]) =>
        prop(
          side + "Trestle",
          "box",
          [0.075, 0.79, 0.24],
          paint.ink,
          fit(world(sign * 0.275, 0.393, 0.821)),
        ),
      ),
    ],
    tracks: [
      body([
        0,
        arc(
          [0, -0.081],
          [0.19, -0.238],
          [0.299, 0],
          [0.484, 0.188],
          [0.677, 0],
          [0.764, -0.28],
          [1, -0.03],
        ),
        arc([0, 0], [0.18, -0.045], [0.29, 0.08], [0.69, 1.495], [0.78, 1.62], [1, 1.585]),
      ]),
      ...plants("load", { duration: 0.72, fadeOut: 0.061 }),
      ...plants("land", { start: 1.635, fadeIn: 0.065 }, 0, 0, 1.585),
      pose({
        spine: [
          arc(
            [0, 0.1],
            [0.22, 0.54],
            [0.41, 0.81],
            [0.49, 0.72],
            [0.64, 0.09],
            [0.78, 0.38],
            [1, 0.05],
          ),
          0,
          0,
        ],
        chest: [0.135, 0, 0],
        neck: [-0.31, 0, 0],
        leftThigh: [-0.21, 0, arc([0.293, 0.08], [0.452, 1.13], [0.54, 1.21], [0.68, 0.09])],
        rightThigh: [-0.22, 0, arc([0.293, -0.08], [0.45, -1.22], [0.54, -1.19], [0.68, -0.09])],
        leftShin: [0.43, 0, 0],
        rightShin: [0.45, 0, 0],
        leftFoot: [-0.18, 0, 0],
        rightFoot: [-0.19, 0, 0],
        leftUpperArm: [out, 0, 0.34],
        rightUpperArm: [out, 0, -0.28],
        leftHand: [-0.57, 0, 0],
        rightHand: [-0.53, 0, 0],
      }),
      {
        kind: "pose",
        id: "shoulders",
        hard: true,
        rotations: { leftShoulder: [0, -0.08, 0], rightShoulder: [0, 0.08, 0] },
      },
      ...sides.flatMap(([side, sign]) => [
        reach(side + "Post", side + "Hand", fit(world(sign * 0.208, 0.932, 0.813)), {
          start: 0.605,
          duration: 0.77,
          fadeIn: 0.267,
          fadeOut: 0.268,
          turn: [-Math.PI / 2, 0, (sign * Math.PI) / 2],
          pole: [sign * 0.68, 0, -1],
          contact: true,
          hard: true,
        }),
        grip(side, 0.036, { spread: 0.42 }),
      ]),
    ],
  },
  {
    id: "stunt-rebound",
    name: "Double rebound across the pads",
    description:
      "Bound sideways, absorb the first landing in a low bank and spring back farther in the opposite direction.",
    expected: [
      "Both feet pause on the outside pad.",
      "The second jump reverses travel and finishes beyond the starting pad.",
    ],
    duration: 2.82,
    seed: 2438,
    events: [
      { id: "bank", time: 1.3254 },
      { id: "return", time: 1.8612 },
    ],
    props: [0, -0.92, 0.61].map((x, i) =>
      prop(
        "pad" + String(i),
        "box",
        [0.52, 0.068, 0.48],
        i === 1 ? paint.amber : paint.teal,
        fit(world(x, -0.034, 0.014)),
      ),
    ),
    tracks: [
      body([
        arc(
          [0, 0],
          [0.14, 0.05],
          [0.23, -0.08],
          [0.42, -0.88],
          [0.47, -0.98],
          [0.536, -0.838],
          [0.75, 0.535],
          [0.83, 0.68],
          [1, 0.61],
        ),
        arc(
          [0, -0.04],
          [0.14, -0.204],
          [0.226, 0.012],
          [0.32, 0.254],
          [0.415, 0.013],
          [0.47, -0.222],
          [0.536, 0.013],
          [0.64, 0.348],
          [0.75, 0.012],
          [0.83, -0.218],
          [1, -0.05],
        ),
        0,
      ]),
      ...plants("start", { duration: 0.635, fadeOut: 0.058 }),
      ...plants("banked", { start: 1.17, duration: 0.339, fadeIn: 0.06, fadeOut: 0.06 }, -0.92),
      ...plants("finish", { start: 2.115, fadeIn: 0.058 }, 0.61),
      pose({
        spine: [
          0.19,
          0,
          arc([0, 0], [0.2, 0.38], [0.46, -0.42], [0.58, -0.27], [0.81, 0.22], [1, 0]),
        ],
        head: [0, arc([0, -0.5], [0.33, -0.39], [0.48, 0.71], [0.72, 0.5], [1, 0]), 0],
        leftThigh: [-0.35, 0, 0.09],
        rightThigh: [-0.37, 0, -0.11],
        leftShin: [0.73, 0, 0],
        rightShin: [0.75, 0, 0],
        leftFoot: [-0.33, 0, 0],
        rightFoot: [-0.37, 0, 0],
        leftUpperArm: [
          -0.42,
          0,
          arc([0, 0.34], [0.19, 1.29], [0.37, 0.13], [0.63, 1.71], [0.82, 0.5], [1, 0.18]),
        ],
        rightUpperArm: [
          -0.35,
          0,
          arc([0, -0.31], [0.16, -0.26], [0.33, -1.52], [0.51, -0.48], [0.73, -1.41], [1, -0.25]),
        ],
        leftForearm: [-0.48, 0, 0],
        rightForearm: [-0.35, 0, 0],
      }),
      grip("left", gather),
      grip("right", 0.14, { spread: 0.51 }),
    ],
  },
]);
