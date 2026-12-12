import {
  actor,
  arc,
  face,
  fit,
  fractions,
  forward,
  gaze,
  grip,
  group,
  joint,
  line,
  local,
  paint,
  prop,
  reach,
  voice,
  world,
} from "./authoring";

// At 1.5 steps/s each 350 mm run gives a travel speed of 0.525 m/s.
// The shoe projects ~194 mm ahead of the ankle and 67 mm behind it.
// Reserve extra toe room before the next riser, including during swing.
const run = 0.35,
  rise = 0.12,
  treadOffset = 0.078;

// The load follows the route. A centimetre of vertical give and a delayed
// shift across the body keep a rigid pair of handles from gliding on rails.
// Choose six step beats and three weight transfers over the four seconds.
const lift = arc(
  [0, 1.125],
  [0.08, 1.115],
  [0.18, 1.138],
  [0.25, 1.119],
  [0.34, 1.135],
  [0.42, 1.118],
  [0.51, 1.137],
  [0.58, 1.116],
  [0.68, 1.136],
  [0.75, 1.118],
  [0.84, 1.138],
  [0.92, 1.117],
  [1, 1.128],
);
const sway = arc(
  [0, 0.012],
  [0.18, -0.011],
  [0.34, 0.015],
  [0.53, -0.013],
  [0.69, 0.012],
  [0.86, -0.012],
  [1, 0.009],
);
const lateral = arc([0, 0], [0.1, 0.04], [0.4, -0.32], [0.72, -0.58], [1, -0.54]);
const compression = arc(
  [0, 0],
  [0.21, -0.19],
  [0.34, -0.04],
  [0.49, 0.22],
  [0.64, -0.05],
  [0.74, -0.23],
  [1, 0],
);
const travel = arc(
  [0, 0],
  [0.21, -0.09],
  [0.34, 0.08],
  [0.49, 0.36],
  [0.64, 0.64],
  [0.74, 0.68],
  [1, 0.72],
);

export const traversal = group("Traversal", [
  {
    id: "promenade",
    name: "A story on the way home",
    description: "Keep walking, turn toward a companion, then smile through the punchline.",
    expected: [
      "Travel 3.6 m along the path.",
      "Smile after the pause while the right hand accents speech.",
    ],
    duration: 4,
    seed: 126,
    events: [{ id: "punchline", time: 2.15 }],
    tracks: [
      { kind: "gait", id: "walk", speed: 0.9, cadence: 1.85, swing: 0.31, width: 0.17 },
      {
        kind: "style",
        id: "delivery",
        energy: { range: [0.64, 0.77] },
        confidence: 0.73,
        asymmetry: -0.29,
        expressiveness: arc([0, 0.43], [0.48, 0.4], [0.62, 0.91], [1, 0.5]),
        variation: 0.55,
      },
      gaze(actor(arc([0, 0.1], [0.3, 1], [0.76, 1], [1, 0]), 1.62, 1.05)),
      voice(
        [
          [0.13, "MBP"],
          [0.28, "AA"],
          [0.48, "L"],
          [0.74, "OH"],
          [1, "S"],
          [1.17, "EE"],
          [1.47, "rest"],
          [2.15, "FV"],
          [2.36, "AA"],
          [2.68, "TH"],
          [2.9, "EE"],
          [3.32, "rest"],
        ],
        { side: "right", gesture: 0.65 },
      ),
      face(
        { mouthSmileLeft: 0.78, mouthSmileRight: 0.64, cheekSquintLeft: 0.39 },
        { sync: "punchline", duration: 1.65, fadeIn: 0.34, fadeOut: 0.44 },
      ),
      { kind: "breath", id: "breathing", rate: 18, depth: 0.35, blink: 0.75 },
    ],
  },
  {
    id: "sprint",
    name: "Through the finish",
    description:
      "Drive both elbows, push through the last strides and throw the chest forward at the stripe.",
    expected: [
      "A flight interval separates the foot plants.",
      "Pass the painted stripe before easing the chest back.",
    ],
    duration: 2.2,
    seed: 223,
    events: [{ id: "stripe", time: 1.8 }],
    props: [prop("finish", "box", [1.3, 0.006, 0.09], paint.amber, world(0, 0.003, 3.96))],
    tracks: [
      {
        kind: "gait",
        id: "run",
        speed: 2.2,
        cadence: 3.35,
        lift: 0.23,
        stance: 0.37,
        swing: 0.64,
        width: 0.14,
      },
      {
        kind: "pose",
        id: "lean",
        rotations: { chest: [arc([0, 0.03], [0.68, 0.06], [0.82, 0.34], [1, 0.09]), 0, 0] },
        additive: true,
      },
      grip("left", 0.62),
      grip("right", 0.7),
      face({ browDownLeft: 0.62, browDownRight: 0.58, jawOpen: 0.37, mouthStretchLeft: 0.45 }),
    ],
  },
  {
    id: "grade",
    name: "The uphill delivery",
    description:
      "Shorten one step on a sloping boardwalk, keep the bag low and look up at the crest.",
    expected: [
      "Gain height throughout the walk.",
      "The wrist and the bag handle travel together through the limp.",
    ],
    duration: 4,
    seed: 819,
    props: [
      prop("boardwalk", "box", [1.3, 0.06, 4.3], paint.wood, world(0, 0.147, 1.48), [
        -Math.atan(0.12),
        0,
        0,
      ]),
      prop(
        "handle",
        "cylinder",
        [0.026, 0.15, 0.026],
        paint.ink,
        joint("leftHand", -0.04, -0.074, 0),
        [Math.PI / 2, 0, 0],
      ),
      prop("parcel", "box", [0.17, 0.27, 0.31], paint.coral, local("handle", 0, 0, 0.17), [
        -Math.PI / 2,
        0,
        0,
      ]),
    ],
    tracks: [
      {
        kind: "gait",
        id: "ascent",
        slope: 0.12,
        limp: 0.55,
        speed: 0.7,
        cadence: 1.74,
        lift: 0.105,
        load: 0.48,
      },
      {
        kind: "style",
        id: "effortProfile",
        fatigue: arc([0, 0.16], [0.79, 0.64], [1, 0.58]),
        tension: 0.42,
        confidence: 0.36,
        variation: { range: [0.14, 0.31] },
        energy: "auto",
      },
      reach("carry", "leftHand", actor(0.316, 1, 0.057), { turn: [0, 0, 0], priority: 5 }),
      grip("left", 0.81),
      gaze(actor(0, arc([0, 0.6], [0.42, 0.42], [0.83, 1.84], [1, 1.6]), 1.45)),
      { kind: "breath", id: "effort", depth: 0.8, rate: 27, blink: 0.58 },
    ],
  },
  {
    id: "staircase",
    name: "Upstairs with a crate",
    description:
      "Hold the side grips at a fixed separation over six rises, watching the next tread.",
    expected: [
      "Climb six equal rises in four seconds.",
      "Both wrists stay level in the crate frame.",
    ],
    duration: 4,
    seed: 312,
    props: [
      ...Array.from({ length: 7 }, (_, i) =>
        prop(
          "tread" + String(i),
          "box",
          [1, rise * (i + 1), run],
          i % 2 ? paint.steel : paint.ink,
          world(0, (rise * (i - 1)) / 2, i * run + treadOffset),
        ),
      ),
      prop("crate", "box", [0.31, 0.23, 0.24], paint.wood, fit(actor(sway, lift, 0.344))),
      // Leave the finger pads a 33 mm channel behind each vertical rail.
      // The two bridges overlap the wood and the ends of the rail.
      ...(["left", "right"] as const).flatMap((side, i) => [
        prop(
          side + "Rail",
          "cylinder",
          [0.031, 0.167, 0.031],
          paint.ink,
          local("crate", (1 - 2 * i) * 0.2035, 0, -0.0275),
        ),
        ...[-0.078, 0.078].map((y, j) =>
          prop(
            side + "Mount" + String(j),
            "box",
            [0.065, 0.017, 0.034],
            paint.steel,
            local(side + "Rail", (2 * i - 1) * 0.022, y, 0),
          ),
        ),
      ]),
      prop("band", "box", [0.086, 0.232, 0.242], paint.amber, local("crate", 0, 0, 0)),
    ],
    tracks: [
      {
        kind: "gait",
        id: "steps",
        stepDepth: run,
        stepHeight: rise,
        cadence: 1.5,
        speed: 0.525,
        lift: 0.15,
        load: 0.66,
      },
      ...(["left", "right"] as const).flatMap((side, i) => [
        // Wrist-to-handle reach scales with finger length while handle
        // geometry stays in metres. Keep the thumb opposed to the fingers.
        reach(
          side + "Grip",
          side + "Hand",
          fit(local(side + "Rail", (1 - 2 * i) * 0.0385, 0, -0.0455)),
          {
            contact: true,
            turn: forward,
            hard: true,
          },
        ),
        grip(side, 0.84, { fingers: { Thumb: 0.24, Index: 0.87, Ring: 0.77, Little: 0.71 } }),
      ]),
      { kind: "breath", id: "effort", rate: 21, depth: 0.42, blink: 0.53 },
      gaze(actor(0.19, 0.6, 1.16), { head: 0.42 }),
    ],
  },
  {
    id: "sidestep",
    name: "Around a puddle",
    description:
      "Load the left foot, plant the right wide and collect the trailing foot before relaxing the arms.",
    expected: [
      "The leading foot clears the puddle before the other foot leaves.",
      "Finish more than half a metre to the right.",
    ],
    duration: 2.8,
    seed: 818,
    events: [{ id: "wide", time: 1.26 }],
    props: [prop("water", "sphere", [0.24, 0.009, 0.46], paint.sea, world(-0.27, 0, 0.12))],
    tracks: [
      {
        kind: "root",
        id: "shift",
        move: [lateral, arc([0, -0.025], [0.37, -0.124], [0.61, -0.11], [1, -0.026]), 0],
      },
      reach(
        "lead",
        "rightFoot",
        world(
          arc([0, -0.09], [0.13, -0.09], [0.45, -0.64], [1, -0.64]),
          arc([0, 0.075], [0.13, 0.075], [0.29, 0.2], [0.45, 0.075], [1, 0.075]),
          0,
        ),
      ),
      reach(
        "close",
        "leftFoot",
        world(
          arc([0, 0.09], [0.46, 0.09], [0.82, -0.45], [1, -0.45]),
          arc([0, 0.075], [0.46, 0.075], [0.64, 0.18], [0.82, 0.075], [1, 0.075]),
          0,
        ),
      ),
      {
        kind: "pose",
        id: "balance",
        rotations: {
          leftUpperArm: [-0.41, 0, 0.91],
          rightUpperArm: [-0.13, 0, -0.67],
          spine: [0.1, 0, -0.09],
        },
        fadeIn: 0.63,
        fadeOut: 0.72,
      },
      gaze(world(-0.42, 0.14, 0.48), { head: 0.72, fadeOut: 0.86 }),
    ],
  },
  {
    id: "gap",
    name: "Across the gap",
    description: "Dip, swing both arms forward, tuck over the gap, absorb the landing and settle.",
    expected: [
      "Both ankles rise above 0.3 m in flight.",
      "Both feet stay on the far slab through compression.",
    ],
    duration: 1.82,
    seed: 501,
    events: [
      { id: "launch", time: 0.62 },
      { id: "touchdown", time: 1.17 },
    ],
    props: [
      prop("near", "box", [1, 0.12, 0.84], paint.steel, world(0, -0.06, -0.17)),
      prop("far", "box", [1, 0.12, 0.84], paint.teal, world(0, -0.06, 0.91)),
    ],
    tracks: [
      { kind: "root", id: "flight", move: [0, compression, travel] },
      ...(["left", "right"] as const).map((s, i) =>
        reach(
          s + "Sole",
          s + "Foot",
          world(
            0.092 - 0.184 * i,
            arc([0, 0.075], [0.34, 0.075], [0.49, 0.37 + 0.04 * i], [0.64, 0.075], [1, 0.075]),
            arc([0, 0], [0.34, 0], [0.49, 0.3 + 0.04 * i], [0.64, 0.72], [1, 0.72]),
          ),
        ),
      ),
      {
        kind: "pose",
        id: "windup",
        rotations: {
          spine: [arc([0, 0], [0.21, 0.38], [0.39, 0.05], [0.72, 0.42], [1, 0]), 0, 0],
          leftUpperArm: [arc([0, 0], [0.21, 0.55], [0.43, -1.98], [0.68, -1.23], [1, 0]), 0, 0.13],
          rightUpperArm: [arc([0, 0], [0.2, 0.61], [0.45, -1.86], [0.7, -1.32], [1, 0]), 0, -0.17],
        },
      },
      {
        kind: "impulse",
        id: "settle",
        joint: "neck",
        amplitude: [0.18, 0, 0],
        sync: "touchdown",
        duration: 0.65,
        frequency: 3,
        damping: 7,
      },
    ],
  },
  {
    id: "crawl",
    name: "Under the barrier",
    description:
      "Travel on hands and knees. Alternate hand plants and ease the head down beneath a crossbar.",
    expected: [
      "The head passes below the crossbar.",
      "The left wrist advances first and holds while the right catches up.",
    ],
    duration: 3.2,
    seed: 632,
    props: [
      prop("crossbar", "box", [1.26, 0.07, 0.08], paint.amber, world(0, 0.95, 1.02)),
      ...[-0.6, 0.6].map((x, i) =>
        prop("post" + String(i), "box", [0.06, 0.95, 0.06], paint.ink, world(x, 0.475, 1.02)),
      ),
    ],
    tracks: [
      {
        kind: "root",
        id: "low",
        move: fractions([0, -0.415, line(0, 0.54)]),
        relative: true,
        turn: [1.47, 0, 0],
      },
      {
        kind: "pose",
        id: "kneel",
        rotations: {
          leftThigh: [arc([0, -1.41], [0.5, -1.12], [1, -1.41]), 0, 0.05],
          rightThigh: [arc([0, -1.12], [0.5, -1.41], [1, -1.12]), 0, -0.05],
          leftShin: [1.716, 0, 0],
          rightShin: [1.716, 0, 0],
          leftFoot: [-0.92, 0, 0],
          rightFoot: [-0.92, 0, 0],
          neck: [arc([0, -0.48], [0.49, -0.08], [1, -0.42]), 0, 0],
        },
        repeat: 2,
      },
      reach(
        "leftPalm",
        "leftHand",
        fit(
          world(
            0.195,
            arc(
              [0, 0.073],
              [0.12, 0.147],
              [0.25, 0.073],
              [0.5, 0.073],
              [0.62, 0.147],
              [0.75, 0.073],
              [1, 0.073],
            ),
            arc([0, 0.46], [0.25, 0.73], [0.5, 0.73], [0.75, 1], [1, 1]),
          ),
        ),
        { pole: [0.6, -1, 0], turn: forward },
      ),
      reach(
        "rightPalm",
        "rightHand",
        fit(
          world(
            -0.195,
            arc(
              [0, 0.073],
              [0.25, 0.073],
              [0.37, 0.156],
              [0.5, 0.073],
              [0.75, 0.073],
              [0.87, 0.156],
              [1, 0.073],
            ),
            arc([0, 0.59], [0.25, 0.59], [0.5, 0.86], [0.75, 0.86], [1, 1.13]),
          ),
        ),
        { pole: [-0.6, -1, 0], turn: forward },
      ),
      {
        kind: "cycle",
        id: "transfer",
        joint: "chest",
        frequency: 0.625,
        amplitude: [0.015, 0.055, 0.024],
      },
    ],
  },
  {
    id: "holds",
    name: "Staggered handholds",
    description:
      "Move the right hand, step up on the left, then shift weight and take the higher hold.",
    expected: [
      "The moving wrist rises before the pelvis.",
      "The trailing foot settles on the second foothold.",
    ],
    duration: 4.2,
    seed: 951,
    events: [{ id: "weight", time: 1.7 }],
    props: [
      // An open frame leaves the changing hand placements visible from
      // the front. Every handle and foothold has a physical back edge.
      ...[-0.223, 0.223].map((x, i) =>
        prop(
          "upright" + String(i),
          "box",
          [0.043, 2.419, 0.041],
          paint.ink,
          world(x, 1.2095, 0.461),
        ),
      ),
      prop("cap", "box", [0.58, 0.047, 0.051], paint.steel, world(0, 2.42, 0.461)),
      // Height-adjustable holds on fixed posts. Relative offsets measured
      // from the bottom crosspiece keep tall and short reaches on the rail.
      prop("base", "box", [0.58, 0.042, 0.051], paint.steel, world(0, 0.021, 0.461)),
      ...(
        [
          [0.21, 1.68],
          [-0.24, 1.42],
          [-0.24, 1.83],
          [0.21, 1.99],
        ] as const
      ).map(([x, y], i) =>
        prop(
          "hold" + String(i),
          "sphere",
          [0.17, 0.09, 0.1],
          paint.coral,
          fit(local("base", x, y - 0.021, -0.041)),
        ),
      ),
      prop("shelf", "box", [0.32, 0.09, 0.324], paint.wood, world(0.13, 0.28, 0.287)),
      prop("step", "box", [0.32, 0.09, 0.324], paint.wood, world(-0.16, 0.21, 0.287)),
    ],
    tracks: [
      {
        kind: "root",
        id: "ascent",
        move: [
          arc([0, 0], [0.33, -0.05], [0.64, 0.08], [1, 0]),
          arc([0, -0.07], [0.38, -0.09], [0.68, 0.135], [1, 0.222]),
          0.067,
        ],
      },
      reach(
        "high",
        "rightHand",
        fit(local("base", -0.24, arc([0, 1.399], [0.19, 1.809], [1, 1.809]), -0.126)),
        {
          turn: forward,
        },
      ),
      reach(
        "higher",
        "leftHand",
        fit(local("base", 0.21, arc([0, 1.659], [0.63, 1.659], [0.88, 1.969], [1, 1.969]), -0.126)),
        { turn: forward },
      ),
      reach(
        "stepUp",
        "leftFoot",
        world(
          0.12,
          arc([0, 0.075], [0.15, 0.075], [0.38, 0.4], [1, 0.4]),
          arc([0, 0], [0.35, 0.18], [1, 0.18]),
        ),
      ),
      reach(
        "follow",
        "rightFoot",
        world(
          -0.15,
          arc([0, 0.075], [0.5, 0.075], [0.76, 0.33], [1, 0.33]),
          arc([0, 0], [0.73, 0.18], [1, 0.18]),
        ),
      ),
      grip("right", arc([0, 0.67], [0.09, 0.08], [0.2, 0.77], [1, 0.7])),
      grip("left", arc([0, 0.66], [0.63, 0.7], [0.73, 0.06], [0.88, 0.7], [1, 0.7])),
      gaze(world(arc([0, -0.24], [0.42, -0.24], [0.68, 0.21], [1, 0.21]), 2, 0.6)),
    ],
  },
]);
