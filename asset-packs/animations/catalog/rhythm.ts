import {
  actor,
  arc,
  face,
  fit,
  fractions,
  gaze,
  grip,
  group,
  line,
  local,
  paint,
  prop,
  reach,
  stance,
  world,
} from "./authoring";

// The ball is an independently keyed stage object. Sample the same frame up
// to release, then end the reach instead of dragging the arm through its arc.
// The two late intervals are shorter in height than in depth near the apex.
const throwPoint = fit(
  world(
    arc([0, -0.33], [0.3, -0.479], [7 / 12, -0.19], [1, 0.02]),
    line(1.19, 1.29, 1.45, 1.67, 1.74, 1.72, 1.63, 1.69, 1.895, 1.98, 1.946, 1.79, 1.514),
    line(0.246, 0.12, 0, -0.086, -0.112, -0.086, 0.15, 0.563, 0.927, 1.29, 1.653, 2.016, 2.379),
  ),
);
const guard = arc([0, 1.08], [0.29, 1.56], [0.62, 1.58], [1, 1.07]);
const clap = arc([0, 0.308], [0.37, 0.042], [0.53, 0.05], [1, 0.308]);

export const rhythm = group("Sport and rhythm", [
  {
    id: "pitch",
    name: "Overhand throw",
    description:
      "Wind the throwing shoulder back, step into a throw and let the ball travel free after release.",
    expected: [
      "The hand opens just before the free arc.",
      "The ball passes two metres while the feet remain on stage.",
    ],
    duration: 1.92,
    seed: 751,
    events: [{ id: "release", time: 1.12 }],
    props: [prop("ball", "sphere", [0.101, 0.101, 0.101], paint.coral, throwPoint)],
    tracks: [
      {
        kind: "root",
        id: "transfer",
        move: fractions([
          arc([0, -0.101], [0.48, -0.105], [0.71, 0.04], [1, 0.009]),
          -0.106,
          arc([0, -0.042], [0.35, -0.09], [0.48, -0.037], [0.67, 0.129], [1, 0.09]),
        ]),
        relative: true,
      },
      reach(
        "front",
        "leftFoot",
        fit(
          world(
            0.165,
            arc([0, 0.076], [0.5625, 0.193], [1, 0.076]),
            arc([0, 0.055], [0.9375, 0.302], [1, 0.302]),
          ),
        ),
        { duration: 0.9216 },
      ),
      reach("land", "leftFoot", fit(world(0.165, 0.076, 0.302)), { sync: "front", contact: true }),
      reach("back", "rightFoot", fit(world(-0.148, 0.076, -0.119)), { contact: true }),
      reach("wind", "rightHand", fit(local("ball", -0.037, -0.076, -0.045)), {
        duration: 1.12,
        turn: [-2.21, 0.44, 0.25],
        pole: [-0.88, -0.2, -1],
      }),
      grip("right", arc([0, 0.61], [0.52, 0.68], [0.578, 0.06], [1, 0.2]), { spread: 0.19 }),
      {
        kind: "pose",
        id: "drive",
        rotations: {
          chest: [
            arc([0, 0], [0.29, -0.104], [0.66, 0.239], [1, 0.141]),
            arc([0, 0], [0.32, -0.49], [0.64, 0.5], [1, 0.162]),
            0,
          ],
          leftUpperArm: [-0.81, 0, 0.44],
        },
        fadeOut: 0.54,
      },
      reach(
        "follow",
        "rightHand",
        fit(
          world(
            arc([0, -0.227], [0.34, -0.059], [1, -0.209]),
            arc([0, 1.614], [0.43, 1.117], [1, 0.904]),
            arc([0, 0.518], [0.45, 0.466], [1, 0.136]),
          ),
        ),
        {
          sync: "release",
          duration: 0.8,
          fadeOut: 0.36,
          turn: [-2.21, 0.44, 0.25],
          pole: [-0.88, -0.2, -1],
        },
      ),
      gaze(fit(world(0, 1.76, 3.51))),
    ],
  },
  {
    id: "catch",
    name: "Catch and cushion",
    description:
      "Track an incoming ball, close both hands and give with the impact before standing up.",
    expected: [
      "The ball is between both wrists on impact.",
      "Hands and hips yield together before rising.",
    ],
    duration: 2.8,
    seed: 357,
    events: [{ id: "impact", time: 0.98 }],
    props: [
      prop(
        "ball",
        "sphere",
        [0.219, 0.219, 0.219],
        paint.amber,
        world(
          0,
          arc([0, 1.65], [0.35, 1.31], [0.52, 1.051], [1, 1.29]),
          arc([0, 2.54], [0.35, 0.516], [0.54, 0.297], [1, 0.321]),
        ),
      ),
    ],
    tracks: [
      ...stance(-0.006, 0.294),
      {
        kind: "root",
        id: "yield",
        move: [0, arc([0, -0.035], [0.33, -0.081], [0.52, -0.213], [1, -0.035]), 0],
      },
      ...(["left", "right"] as const).flatMap((s, i) => [
        reach(
          s + "Palm",
          s + "Hand",
          world(
            0.133 - i * 0.266,
            arc([0, 1.067], [0.35, 1.25], [0.52, 0.991], [1, 1.23]),
            arc([0, 0.183], [0.35, 0.449], [0.54, 0.23], [1, 0.254]),
          ),
          { turn: [-1.991, -0.431 + i * 0.862, 0] },
        ),
        grip(s, arc([0, 0.04], [0.34, 0.065], [0.43, 0.54], [1, 0.46]), { spread: 0.49 }),
      ]),
      {
        kind: "impulse",
        id: "compress",
        joint: "chest",
        sync: "impact",
        duration: 1,
        frequency: 2.7,
        damping: 5,
        amplitude: [-0.183, 0.036, 0],
      },
      gaze(local("ball", 0, 0, 0), { head: 0.66 }),
    ],
  },
  {
    id: "shadow",
    name: "Shadowboxing rehearsal",
    description:
      "Alternate two quick sports gestures in open air and settle back into the starting stance.",
    expected: [
      "Left and right extension peaks occur at different times.",
      "Both fists return to the chin.",
    ],
    duration: 2.7,
    seed: 498,
    tracks: [
      ...stance(-0.006, 0.366),
      {
        kind: "root",
        id: "bend",
        move: fractions([arc([0, 0], [0.29, -0.05], [0.65, 0.075], [1, 0]), -0.101, 0.023]),
        relative: true,
      },
      reach(
        "leftArc",
        "leftHand",
        fit(
          world(
            0.139,
            1.431,
            arc([0, 0.183], [0.18, 0.194], [0.3, 0.524], [0.43, 0.224], [1, 0.21]),
          ),
        ),
        { turn: [-1.993, -0.38, 0] },
      ),
      reach(
        "rightArc",
        "rightHand",
        fit(
          world(
            -0.123,
            1.416,
            arc([0, 0.202], [0.44, 0.201], [0.62, 0.523], [0.76, 0.229], [1, 0.202]),
          ),
        ),
        { turn: [-1.951, 0.31, 0] },
      ),
      grip("left", 0.89),
      grip("right", 0.93),
      {
        kind: "pose",
        id: "twist",
        rotations: {
          spine: [0.148, arc([0, 0], [0.28, -0.35], [0.43, 0], [0.61, 0.41], [1, 0]), 0],
        },
      },
      face({
        mouthPressLeft: 0.49,
        mouthPressRight: 0.46,
        browDownRight: 0.64,
        browDownLeft: 0.72,
      }),
    ],
  },
  {
    id: "cover",
    name: "Duck and cover",
    description:
      "Drop under a moving practice pad, bring both forearms up, then straighten and peer over the hands.",
    expected: [
      "The head drops beneath the pad as it passes.",
      "Both wrists rise beside the face, then lower.",
    ],
    duration: 2.65,
    seed: 514,
    props: [
      prop(
        "pad",
        "box",
        [0.25, 0.16, 0.27],
        paint.coral,
        fit(world(line(-1.36, 1.36), 1.624, 0.324)),
      ),
    ],
    tracks: [
      ...stance(0.023, 0.321),
      {
        kind: "root",
        id: "drop",
        move: fractions([
          0,
          arc([0, -0.036], [0.22, -0.066], [0.42, -0.36], [0.59, -0.36], [1, -0.036]),
          arc([0, 0], [0.45, -0.127], [1, 0]),
        ]),
        relative: true,
      },
      {
        kind: "pose",
        id: "hunch",
        rotations: { spine: [0.38, 0.14, 0.101], neck: [0.129, 0, 0] },
        fadeIn: 0.85,
        fadeOut: 0.91,
      },
      reach("screenL", "leftHand", fit(actor(0.191, guard, 0.319)), { turn: [-2.62, -0.19, 0] }),
      reach("screenR", "rightHand", fit(actor(-0.211, guard, 0.344)), { turn: [-2.58, 0.19, 0] }),
      grip("left", 0.61),
      grip("right", 0.52),
      face(
        { eyeSquintLeft: 0.88, eyeSquintRight: 0.79 },
        { duration: 1.57, start: 0.46, fadeIn: 0.47, fadeOut: 0.54 },
      ),
    ],
  },
  {
    id: "glide",
    name: "Skating stride",
    description:
      "Glide forward in a low stance. Push one skate to the side as the opposite arm sweeps ahead.",
    expected: [
      "The pelvis oscillates across the path centre.",
      "Each foot lifts in a different half of the stride.",
    ],
    duration: 3.6,
    seed: 42,
    tracks: [
      {
        kind: "root",
        id: "glide",
        move: fractions([
          arc([0, 0.091], [0.25, -0.091], [0.5, 0.091], [0.75, -0.091], [1, 0.091]),
          -0.174,
          line(0, 2.44),
        ]),
        relative: true,
      },
      { kind: "pose", id: "crouch", rotations: { spine: [0.471, 0, 0], neck: [-0.267, 0, 0] } },
      {
        kind: "cycle",
        id: "leftSwing",
        joint: "leftUpperArm",
        frequency: 2 / 3.6,
        phase: 0.25,
        amplitude: [0.885, 0, 0.13],
      },
      {
        kind: "cycle",
        id: "rightSwing",
        joint: "rightUpperArm",
        frequency: 2 / 3.6,
        phase: 0.75,
        amplitude: [0.872, 0, 0.13],
      },
      {
        kind: "cycle",
        id: "tilt",
        joint: "chest",
        frequency: 2 / 3.6,
        amplitude: [0.05, 0.225, 0.216],
      },
      reach(
        "leftBlade",
        "leftFoot",
        fit(
          actor(
            arc([0, 0.074], [0.29, 0.49], [0.58, 0.117], [1, 0.074]),
            arc([0, 0.25], [0.31, 0.25], [0.45, 0.372], [0.58, 0.25], [1, 0.25]),
            arc([0, 0.091], [0.29, -0.26], [0.58, 0.12], [1, 0.091]),
          ),
        ),
        { repeat: 2, turn: [0, 0.21, 0] },
      ),
      reach(
        "rightBlade",
        "rightFoot",
        fit(
          actor(
            arc([0, -0.14], [0.5, -0.074], [0.79, -0.49], [1, -0.14]),
            arc([0, 0.335], [0.08, 0.25], [0.81, 0.25], [0.95, 0.372], [1, 0.335]),
            arc([0, 0.02], [0.5, 0.091], [0.79, -0.26], [1, 0.02]),
          ),
        ),
        { repeat: 2, turn: [0, -0.21, 0] },
      ),
    ],
  },
  {
    id: "turn",
    name: "A dancer’s turn",
    description:
      "Rise onto one support, draw the arms inward through a full turn and reopen on the finish.",
    expected: [
      "The left foot remains over the pivot as the body turns.",
      "The free knee rises and lowers while the arms open.",
    ],
    duration: 3.3,
    seed: 612,
    props: [
      prop("mark", "ring", [0.882, 0.882, 0.018], paint.amber, fit(world(0.09, 0.009, 0)), [
        Math.PI / 2,
        0,
        0,
      ]),
    ],
    tracks: [
      {
        kind: "root",
        id: "spin",
        move: fractions([arc([0, 0], [0.28, 0.088], [0.79, 0.088], [1, 0]), -0.025, 0]),
        relative: true,
        turn: [0, arc([0, 0], [0.18, 0.12], [0.85, 2 * Math.PI], [1, 2 * Math.PI]), 0],
      },
      reach("pivot", "leftFoot", fit(world(0.088, 0.076, 0)), {
        turn: [0, arc([0, 0], [0.18, 0.12], [0.85, 2 * Math.PI], [1, 2 * Math.PI]), 0],
        contact: true,
      }),
      reach(
        "lift",
        "rightFoot",
        fit(actor(-0.086, arc([0, 0.101], [0.27, 0.416], [0.77, 0.416], [1, 0.101]), 0.11)),
      ),
      reach(
        "leftArm",
        "leftHand",
        fit(actor(arc([0, 0.648], [0.38, 0.125], [0.7, 0.125], [1, 0.647]), 1.41, 0.212)),
      ),
      reach(
        "rightArm",
        "rightHand",
        fit(actor(arc([0, -0.589], [0.4, -0.093], [0.74, -0.093], [1, -0.579]), 1.333, 0.254)),
      ),
      grip("left", 0.19),
      grip("right", 0.15),
    ],
  },
  {
    id: "stamp",
    name: "Clap on the offbeat",
    description:
      "Mark two downbeats with a heel, clap above the chest between them and tilt the head to the rhythm.",
    expected: ["The palms approach twice.", "The right foot lifts while the left stays grounded."],
    duration: 3.2,
    seed: 263,
    tracks: [
      { kind: "root", id: "base", move: fractions([0.06, -0.048, 0]), relative: true },
      reach("support", "leftFoot", fit(world(0.126, 0.076, 0.003)), { contact: true }),
      reach(
        "stamp",
        "rightFoot",
        fit(
          world(
            -0.134,
            arc([0, 0.076], [0.44, 0.076], [0.72, 0.245], [0.87, 0.076], [1, 0.076]),
            0.16,
          ),
        ),
        { repeat: 2 },
      ),
      reach("up", "leftHand", fit(actor(clap, 1.483, 0.346)), {
        turn: [-2.24, -0.12, 0],
        repeat: 2,
      }),
      reach(
        "down",
        "rightHand",
        fit(actor(arc([0, -0.457], [0.38, -0.042], [0.52, -0.05], [1, -0.457]), 1.512, 0.32)),
        { turn: [-2.17, 0.12, 0], repeat: 2 },
      ),
      { kind: "cycle", id: "rock", joint: "neck", frequency: 1.25, amplitude: [0.111, 0, 0.13] },
      face({ mouthSmileLeft: 0.67, mouthSmileRight: 0.72, cheekSquintRight: 0.38 }),
    ],
  },
  {
    id: "tree",
    name: "One foot on the mat",
    description:
      "Shift onto one leg, draw the free foot up and reach overhead while breathing out.",
    expected: [
      "The right ankle stays planted throughout.",
      "The hands rise only after the weight moves to the right.",
    ],
    duration: 5,
    seed: 624,
    props: [prop("mat", "box", [0.86, 0.018, 1.38], paint.mint, fit(world(0, -0.009, 0)))],
    tracks: [
      {
        kind: "root",
        id: "shift",
        move: fractions([arc([0, 0], [0.28, -0.098], [0.81, -0.098], [1, 0]), -0.024, 0]),
        relative: true,
      },
      reach("anchor", "rightFoot", fit(world(-0.101, 0.076, 0)), { contact: true, hard: true }),
      reach(
        "fold",
        "leftFoot",
        fit(
          world(
            0.03,
            arc([0, 0.076], [0.18, 0.076], [0.46, 0.47], [0.78, 0.47], [1, 0.076]),
            0.079,
          ),
        ),
        { pole: [0.93, 0, 0.54], turn: [0.39, 0.79, 0.306] },
      ),
      ...(["left", "right"] as const).map((s, i) =>
        reach(
          s + "Rise",
          s + "Hand",
          fit(
            actor(
              0.188 - 0.376 * i,
              arc([0, 1.021], [0.26, 1.145], [0.59, 1.859], [0.79, 1.859], [1, 1.021]),
              0.183,
            ),
          ),
          { turn: [-2.82, 0, 0] },
        ),
      ),
      { kind: "breath", id: "exhale", rate: 9, depth: 0.77, blink: 0.43 },
      face(
        { eyeBlinkLeft: 0.75, eyeBlinkRight: 0.75 },
        { start: 2.6, duration: 1.34, fadeIn: 0.39, fadeOut: 0.4 },
      ),
    ],
  },
]);
