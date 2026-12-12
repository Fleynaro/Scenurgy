import type { MotionPath, MotionSide, MotionTrack, MotionVec } from "@scenurgy/asset-sdk";
import { arc, fit, flow, grip, group, local, paint, prop, reach, world } from "./authoring";
import { accent } from "./duet-staging";
import { body, plants, pose, sides } from "./stunt-tracks";
import { arms, deck, effort, legs } from "./freerun-tracks";

/** @param side - Moving ankle.
 * @param seconds - Take duration.
 * @param start - First moving phase, 0 to 1.
 * @param end - End of the swing as a fraction of the take.
 * @param a - Lift-off point in reference metres.
 * @param b - Touchdown point.
 * @param via - Intermediate guide for clearance. Reversal of a channel
 * stops its velocity independently of the other two coordinates.
 * @returns Two fixed holds and one unpinned swing with the same pole.
 * At a shared endpoint the targets coincide exactly, avoiding an IK pop. */
function transfer(
  side: MotionSide,
  seconds: number,
  start: number,
  end: number,
  a: MotionVec,
  b: MotionVec,
  via: MotionVec,
): MotionTrack[] {
  const id = side + "Foot";
  const channel = (k: 0 | 1 | 2) => flow([0, a[k]], [0.5, via[k]], [1, b[k]]);
  return [
    reach(side + "Push", id, fit(world(...a)), { contact: true, duration: seconds * start }),
    reach(side + "Swing", id, fit(world(channel(0), channel(1), channel(2))), {
      start: seconds * start,
      duration: seconds * (end - start),
    }),
    reach(side + "Settle", id, fit(world(...b)), { contact: true, start: seconds * end }),
  ];
}

/** @param id - Name of the passing obstacle.
 * @param x - Lateral axis in reference metres.
 * @param phase - Normalized instant it crosses the actor's plane.
 * @returns A padded vertical marker passing from front to back. Its centre
 * crosses zero between equal approach and exit distances in 30% of a take. */
function pad(id: string, x: number, phase: number) {
  return prop(
    id,
    "box",
    [0.56, 0.88, 0.16],
    paint.coral,
    fit(world(x, 1.46, arc([phase - 0.15, 1.3], [phase + 0.15, -1.3]))),
  );
}

// During the slide both heels advance on the stage. They are not world pins.
// Each ankle is lifted slightly as its toes tip up onto the trailing heel.
const glide: MotionPath = [
  0,
  flow(
    [0, -0.06],
    [0.13, -0.29],
    [0.31, -0.65],
    [0.61, -0.65],
    [0.75, -0.44],
    [0.88, -0.22],
    [1, -0.06],
  ),
  flow([0, 0], [0.13, -0.05], [0.31, 0.46], [0.61, 2.21], [0.75, 2.8], [0.88, 3.05], [1, 3.14]),
];
const skid = flow(
  [0, 0],
  [0.13, 0],
  [0.31, 1.1],
  [0.46, 1.92],
  [0.61, 2.85],
  [0.75, 3.14],
  [1, 3.14],
);
const recline = arc([0, 0.04], [0.11, 0.27], [0.33, -1.08], [0.61, -1.08], [0.82, 0.19], [1, 0]);

export const balance = group("Freerunning", [
  {
    id: "free-slide",
    name: "Feet first under a falling shutter",
    description:
      "Sink onto the heels, slide underneath the descending shutter and rock forward into a standing finish.",
    expected: [
      "Both feet enter first.",
      "The head passes under the moving edge before the back straightens.",
    ],
    duration: 3.3,
    seed: 3818,
    events: [
      { id: "under", time: 1.65 },
      { id: "recover", time: 2.574 },
    ],
    props: [
      prop(
        "shutter",
        "box",
        [1.44, 0.76, 0.12],
        paint.amber,
        fit(world(0, flow([0, 2.17], [0.32, 1.43], [0.63, 1.33], [0.89, 0.42]), 1.31)),
      ),
      ...sides.map(([side, s]) =>
        prop(
          side + "Post",
          "box",
          [0.065, 2.23, 0.1],
          paint.ink,
          fit(world(s * 0.75, 1.115, 1.31)),
        ),
      ),
    ],
    tracks: [
      body(glide, [recline, 0, 0]),
      ...sides.map(([side, s]) =>
        reach(
          side + "Heel",
          side + "Foot",
          fit(
            world(s * 0.16, arc([0.15, 0.076], [0.31, 0.107], [0.64, 0.107], [0.79, 0.076]), skid),
          ),
          {
            hard: true,
            pole: [s * 0.28, 0, 1],
            turn: [arc([0.14, 0], [0.32, -0.82], [0.62, -0.82], [0.79, 0]), s * 0.12, 0],
          },
        ),
      ),
      pose({
        ...arms(
          flow([0, -0.32], [0.15, 0.23], [0.34, -0.08], [0.6, -0.07], [0.78, -1.59], [1, -0.15]),
          0.37,
          -0.62,
        ),
        neck: [accent(0.16, 0.48, 0.85, -0.07, 0.51), 0, 0],
        spine: [accent(0.58, 0.74, 1, 0, 0.42), 0, 0],
      }),
      ...effort(0.53),
    ],
  },
  {
    id: "free-weave",
    name: "Weave through three moving gates",
    description:
      "Slip left and right between two travelling pads, then fold beneath the final crosspiece without moving either foot.",
    expected: [
      "The head switches sides as the pads pass.",
      "The last bar clears the lowered head while both feet stay planted.",
    ],
    duration: 3.55,
    seed: 3819,
    events: [
      { id: "left", time: 0.781 },
      { id: "right", time: 1.704 },
      { id: "duck", time: 2.698 },
    ],
    props: [
      pad("first", -0.21, 0.22),
      pad("second", 0.21, 0.48),
      prop(
        "low",
        "box",
        [1.6, 0.12, 0.14],
        paint.amber,
        fit(world(0, 1.24, arc([0.61, 1.46], [0.91, -1.46]))),
      ),
    ],
    tracks: [
      body([
        arc([0, 0], [0.22, 0.24], [0.48, -0.24], [0.72, 0], [1, 0]),
        flow(
          [0, -0.13],
          [0.2, -0.3],
          [0.35, -0.17],
          [0.48, -0.3],
          [0.62, -0.17],
          [0.75, -0.49],
          [0.81, -0.49],
          [1, -0.12],
        ),
        0,
      ]),
      ...plants("hold", {}, 0, 0, 0, 0.39),
      pose({
        spine: [
          accent(0.58, 0.755, 0.95, 0.11, 0.83),
          arc([0, 0], [0.22, -0.34], [0.48, 0.33], [0.7, 0]),
          arc([0, 0], [0.22, -0.46], [0.48, 0.46], [0.69, 0]),
        ],
        neck: [-0.17, 0, 0],
        chest: [accent(0.62, 0.76, 0.92, 0, 0.31), 0, 0],
        // Trail the outside arm down and behind the hips while each pad
        // passes. A high guard here catches the leading edge with the fingers.
        leftUpperArm: [accent(0.31, 0.48, 0.64, -0.31, 0.72), 0, 0.16],
        rightUpperArm: [accent(0.05, 0.22, 0.38, -0.31, 0.72), 0, -0.16],
        leftForearm: [accent(0.27, 0.49, 0.68, -0.86, -0.21), 0, 0],
        rightForearm: [accent(0.07, 0.23, 0.41, -0.87, -0.24), 0, 0],
      }),
      ...effort(0.77),
    ],
  },
  {
    id: "free-beam",
    name: "Catch a stumble on the balance beam",
    description:
      "Step heel to toe, throw a free leg and both arms out to catch a wobble, then set the foot down in front.",
    expected: [
      "One foot stays fixed on the narrow beam during the wobble.",
      "The raised leg sweeps sideways before it steps ahead.",
    ],
    duration: 3.8,
    seed: 3820,
    events: [
      { id: "balance", time: 2.204 },
      { id: "save", time: 3.268 },
    ],
    props: [
      deck("beam", [0, 0.24, 0.52], [0.235, 0.14, 2.01], paint.wood),
      ...[-0.19, 1.21].map((z, i) =>
        deck("base" + String(i), [0, 0.1, z], [0.59, 0.1, 0.28], paint.ink),
      ),
    ],
    tracks: [
      body([
        flow(
          [0, 0],
          [0.13, 0.052],
          [0.34, -0.041],
          [0.49, -0.07],
          [0.58, -0.16],
          [0.71, 0.01],
          [1, 0],
        ),
        flow(
          [0, 0.16],
          [0.15, 0.19],
          [0.32, 0.13],
          [0.48, 0.18],
          [0.6, 0.1],
          [0.78, 0.17],
          [1, 0.15],
        ),
        flow([0, 0], [0.16, 0.15], [0.33, 0.4], [0.49, 0.62], [0.66, 0.67], [0.87, 0.87], [1, 0.9]),
      ]),
      ...transfer(
        "right",
        3.8,
        0.065,
        0.34,
        [-0.044, 0.316, -0.18],
        [-0.044, 0.316, 0.62],
        [-0.1, 0.49, 0.26],
      ),
      ...transfer(
        "left",
        3.8,
        0.38,
        0.86,
        [0.044, 0.316, 0.19],
        [0.044, 0.316, 1.06],
        [0.61, 0.79, 0.74],
      ),
      pose({
        spine: [0.19, 0, arc([0.29, 0], [0.57, 0.42], [0.71, -0.24], [1, 0])],
        head: [0.24, 0, 0],
        leftUpperArm: [
          -0.24,
          0,
          flow([0, 0.63], [0.28, 1.1], [0.54, 2.38], [0.69, 1.13], [1, 0.29]),
        ],
        rightUpperArm: [
          -0.19,
          0,
          flow([0, -0.61], [0.35, -1.39], [0.56, -0.63], [0.74, -1.88], [1, -0.26]),
        ],
      }),
      ...effort(0.61),
    ],
  },
  {
    id: "free-rails",
    name: "Swing to an L-sit on parallel bars",
    description:
      "Dip between the rails, kick the heels behind the hips, tuck through and press into a straight-legged hold.",
    expected: [
      "Both hands bear down on the rails through the dip.",
      "The ankles swing past the wrists and pause at hip height.",
    ],
    duration: 3.65,
    seed: 3821,
    events: [
      { id: "dip", time: 0.73 },
      { id: "swingBack", time: 1.46 },
      { id: "sit", time: 2.92 },
    ],
    props: sides.flatMap(([side, s]) => [
      prop(side + "Rail", "box", [0.043, 0.045, 1.86], paint.amber, fit(world(s * 0.306, 1.14, 0))),
      ...[-0.72, 0.72].map((z, i) =>
        deck(side + "Leg" + String(i), [s * 0.306, 1.12, z], [0.05, 1.12, 0.065], paint.steel),
      ),
    ]),
    tracks: [
      body([
        0,
        flow(
          [0, 0.24],
          [0.2, -0.015],
          [0.39, 0.23],
          [0.53, 0.15],
          [0.73, 0.28],
          [0.87, 0.28],
          [1, 0.22],
        ),
        flow(
          [0, -0.07],
          [0.22, -0.09],
          [0.39, -0.27],
          [0.57, -0.08],
          [0.77, 0.09],
          [0.9, 0.09],
          [1, -0.045],
        ),
      ]),
      pose({
        ...legs(
          flow(
            [0, -0.19],
            [0.23, -0.31],
            [0.4, 0.61],
            [0.61, -1.34],
            [0.74, -1.57],
            [0.87, -1.57],
            [1, -0.4],
          ),
          flow(
            [0, 0.52],
            [0.24, 1.49],
            [0.41, 0.62],
            [0.57, 1.14],
            [0.73, 0.07],
            [0.88, 0.07],
            [1, 0.77],
          ),
          0.02,
        ),
        spine: [
          flow(
            [0, 0.11],
            [0.21, 0.35],
            [0.39, 0.55],
            [0.59, 0.26],
            [0.76, -0.24],
            [0.89, -0.24],
            [1, 0.04],
          ),
          0,
          0,
        ],
        head: [0.16, 0, 0],
      }),
      ...sides.flatMap(([side, s]) => [
        reach(side + "Press", side + "Hand", fit(local(side + "Rail", 0, 0.059, -0.037)), {
          contact: true,
          hard: true,
          pole: [s * 0.4, 0, -1],
          turn: [-Math.PI / 2, 0, (s * Math.PI) / 2],
        }),
        grip(side, 0.62),
      ]),
    ],
  },
]);
