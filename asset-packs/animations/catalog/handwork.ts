import {
  actor,
  arc,
  face,
  fit,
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
  world,
} from "./authoring";

// Reference work surface at 0.98 m. Tool contact samples are placed above
// that plane. Resting wrists trail the tool along −Z by about a palm length.
const bench = [
  prop("top", "box", [0.97, 0.04, 0.43], paint.wood, world(0, 0.96, 0.467)),
  ...[-0.416, 0.416].map((x, i) =>
    prop("trestle" + String(i), "box", [0.056, 0.94, 0.374], paint.ink, world(x, 0.47, 0.467)),
  ),
];
const incline = {
  kind: "pose",
  id: "incline",
  rotations: { spine: [0.215, 0, 0], chest: [0.079, 0, 0] },
} as const;
const bite = arc(
  [0, 0],
  [0.31, 0],
  [0.41, 0.56],
  [0.5, 0.26],
  [0.59, 0.05],
  [0.69, 0.26],
  [0.76, 0.05],
  [0.84, 0.21],
  [0.9, 0],
  [1, 0],
);
const tap = arc([0, 0.11], [0.38, 0.44], [0.79, 0.11], [1, 0.11]);
const stir = line(0, 4 * Math.PI);
const counterTurn = line(0, -4 * Math.PI);

export const handwork = group("Handwork", [
  {
    id: "sip",
    name: "The first sip",
    description:
      "Lift a mug by its handle, tip the rim as the lips part, swallow and return to the starting height.",
    expected: [
      "Rim rises to the mouth while the lips purse.",
      "The jaw closes before the mug reaches its low point.",
    ],
    duration: 4,
    seed: 329,
    events: [
      { id: "rim", time: 1.52 },
      { id: "swallow", time: 2.42 },
    ],
    props: [
      {
        // Drive the lip-side point of the rim in head space. The terminal
        // offset includes the 3 mm rim bead. While the head tips back the
        // ceramic rotates about this contact, not about the cup's centre.
        ...prop(
          "mug",
          "cup",
          [0.101, 0.115, 0.101],
          paint.teal,
          fit(
            joint(
              "head",
              arc([0, -0.134], [0.38, 0], [0.62, 0], [1, -0.134]),
              arc([0, -0.38], [0.38, -0.018], [0.61, -0.018], [1, -0.38]),
              arc([0, 0.36], [0.25, 0.214], [0.38, 0.118], [0.61, 0.118], [1, 0.36]),
            ),
          ),
          // A small yaw opens the elbow on shorter arms without shifting the rim.
          [arc([0, -0.21], [0.37, -0.04], [0.58, -0.39], [0.74, -0.08], [1, -0.21]), 0.16, 0],
        ),
        pivot: [0, 0.0575, -0.0505],
      },
    ],
    tracks: [
      // Fitted against the deformed palm and five digit surfaces. The
      // handle is a curved 10.1 mm tube, narrower than a straight rail.
      reach("handle", "rightHand", local("mug", -0.1076, -0.0082, -0.0556), {
        turn: [-1.482, 0.033, 0.049],
        contact: true,
        hard: true,
      }),
      grip("right", 0.88, { fingers: { Thumb: 0.392, Middle: 0.939, Ring: 0.855, Little: 0.7 } }),
      { kind: "breath", id: "pause", depth: arc([0, 0.48], [0.36, 0.08], [0.63, 0.08], [1, 0.64]) },
      gaze(fit(actor(0, arc([0, 1.05], [0.39, 1.54], [0.64, 1.69], [1, 1.1]), 1)), { head: 0.43 }),
      face({
        jawOpen: arc([0, 0], [0.26, 0], [0.38, 0.24], [0.58, 0.13], [0.65, 0], [1, 0]),
        mouthPucker: arc([0, 0], [0.39, 0.64], [0.59, 0.61], [0.72, 0], [1, 0]),
      }),
      {
        kind: "pose",
        id: "tilt",
        rotations: { neck: [-0.145, 0, 0] },
        additive: true,
        sync: "rim",
        duration: 1.26,
        fadeIn: 0.68,
        fadeOut: 0.56,
      },
      {
        kind: "impulse",
        id: "nod",
        joint: "head",
        sync: "swallow",
        duration: 0.76,
        amplitude: [0.084, 0, 0],
        frequency: 2,
        damping: 6,
      },
    ],
  },
  {
    id: "apple",
    name: "A tart apple",
    description: "Bring fruit in from the left, take a bite, chew twice and wince at the taste.",
    expected: [
      "The open jaw coincides with the fruit approaching the lips.",
      "The squint peaks during chewing, after the hand retreats.",
    ],
    duration: 3.7,
    seed: 631,
    events: [{ id: "taste", time: 2.1 }],
    props: [
      prop(
        "fruit",
        "sphere",
        [0.083, 0.087, 0.085],
        paint.coral,
        fit(
          actor(
            arc([0, 0.23], [0.43, 0.018], [0.52, 0.022], [0.73, 0.17], [1, 0.24]),
            arc([0, 1.16], [0.42, 1.56], [0.51, 1.565], [1, 1.11]),
            arc([0, 0.32], [0.43, 0.128], [0.5, 0.132], [0.71, 0.315], [1, 0.27]),
          ),
        ),
      ),
      prop(
        "stem",
        "cylinder",
        [0.008, 0.034, 0.008],
        paint.wood,
        local("fruit", 0, 0.048, 0),
        [0.22, 0, 0.2],
      ),
    ],
    tracks: [
      // Seat the 83 mm fruit in the curved palm. The longer index and middle
      // fingers close further around its upper arc than the smaller digits.
      reach("cup", "leftHand", local("fruit", 0.0275, -0.0838, 0.0163), {
        contact: true,
        turn: [-2.41, -0.77, -0.59],
      }),
      grip("left", 0.49, {
        spread: 0.5,
        fingers: { Thumb: 0.19, Index: 0.55, Ring: 0.42, Little: 0.39 },
      }),
      face({
        jawOpen: bite,
        jawLeft: arc([0, 0], [0.54, 0], [0.66, 0.28], [0.78, 0], [0.85, 0.18], [1, 0]),
      }),
      face(
        { noseSneerLeft: 0.61, eyeSquintRight: 0.89, browDownLeft: 0.57 },
        { id: "sour", sync: "taste", duration: 1.33, fadeIn: 0.27, fadeOut: 0.56 },
      ),
      {
        kind: "pose",
        id: "withdraw",
        rotations: { neck: [-0.108, 0.155, -0.125] },
        start: 1.99,
        duration: 1.42,
        fadeIn: 0.35,
        fadeOut: 0.59,
      },
    ],
  },
  {
    id: "pour",
    name: "Fill the cup",
    description:
      "Keep a second cup steady in the left hand and rotate the pitcher over it with the right.",
    expected: [
      "At maximum tilt the pitcher rim sits above the receiving cup.",
      "The receiving wrist stays fixed throughout the pour.",
    ],
    duration: 4.4,
    seed: 701,
    props: [
      prop("receiver", "cup", [0.112, 0.114, 0.112], paint.ceramic, world(0.098, 1.087, 0.346), [
        0,
        Math.PI,
        0,
      ]),
      prop(
        "pitcher",
        "cup",
        [0.145, 0.186, 0.145],
        paint.sea,
        world(
          arc([0, -0.19], [0.48, -0.018], [0.64, -0.018], [1, -0.19]),
          arc([0, 1.13], [0.38, 1.368], [0.66, 1.36], [1, 1.13]),
          0.338,
        ),
        [0, 0, arc([0, 0], [0.26, -0.17], [0.49, -1.17], [0.64, -1.17], [0.93, 0], [1, 0])],
      ),
    ],
    tracks: [
      reach("steady", "leftHand", local("receiver", -0.12, -0.02, 0.055), {
        turn: [-1.74, -2.68, 0],
        contact: true,
      }),
      reach("tilt", "rightHand", local("pitcher", -0.122, -0.034, -0.053), {
        turn: [-1.82, 0.55, 0],
        contact: true,
      }),
      grip("right", 0.63),
      grip("left", 0.68),
      gaze(world(0.09, 1.154, 0.366), { head: 0.67 }),
      face({ mouthPressLeft: 0.31, mouthPressRight: 0.33, browDownLeft: 0.22 }),
    ],
  },
  {
    id: "wipe",
    name: "Polish the counter",
    description:
      "Brace the left hand and sweep a cloth in alternating overlapping strokes across the wood.",
    expected: [
      "Cloth stays on the worktop.",
      "Right wrist crosses the centre line while the support hand stays planted.",
    ],
    duration: 3.6,
    seed: 830,
    props: [
      ...bench,
      prop(
        "cloth",
        "box",
        [0.167, 0.016, 0.132],
        paint.mint,
        world(
          line(-0.302, 0.063, -0.252, 0.09, -0.299),
          0.988,
          line(0.358, 0.407, 0.471, 0.397, 0.38),
        ),
      ),
    ],
    tracks: [
      incline,
      reach("brace", "leftHand", world(0.309, 1.027, 0.306), {
        turn: [-1.34, 0, -1.47],
        contact: true,
      }),
      reach("scrub", "rightHand", local("cloth", -0.032, 0.048, -0.066), {
        turn: [-1.22, 0.14, 1.34],
        contact: true,
      }),
      grip("right", 0.24),
      gaze(local("cloth", 0, 0, 0), { head: 0.62 }),
      {
        kind: "cycle",
        id: "shift",
        joint: "chest",
        amplitude: [0.04, 0.111, 0],
        frequency: 0.56,
        phase: 0.7,
      },
    ],
  },
  {
    id: "notes",
    name: "Sign the receipt",
    description:
      "Keep the page flat with two fingers. Trace a looping signature and lift the pen cleanly.",
    expected: [
      "The point moves across the page without changing its contact height.",
      "The pen lifts on the exit stroke.",
    ],
    duration: 3.1,
    seed: 975,
    props: [
      ...bench,
      prop("page", "box", [0.331, 0.003, 0.213], paint.ceramic, world(-0.024, 0.982, 0.391)),
      prop(
        "pen",
        "cylinder",
        [0.014, 0.148, 0.014],
        paint.ink,
        world(
          line(-0.162, -0.137, -0.147, -0.115, -0.093, -0.07, -0.061, -0.03, -0.001, 0.034, 0.081),
          arc([0, 1.122], [0.13, 1.053], [0.87, 1.053], [1, 1.14]),
          line(0.391, 0.428, 0.371, 0.352, 0.422, 0.385, 0.376, 0.421, 0.371, 0.398, 0.445),
        ),
        [-0.33, 0, 0.24],
      ),
    ],
    tracks: [
      incline,
      reach("write", "rightHand", local("pen", -0.071, 0.001, -0.041), {
        turn: [-1.59, 0.8, 0.38],
        contact: true,
      }),
      grip("right", 0.61, { fingers: { Thumb: 0.43, Index: 0.49, Middle: 0.54 } }),
      reach("corner", "leftHand", world(0.158, 1.042, 0.301), {
        turn: [-1.26, -0.5, -1.46],
        contact: true,
      }),
      grip("left", 0.44, { fingers: { Index: 0.08, Middle: 0.09 } }),
      gaze(local("pen", 0, -0.062, 0), { head: 0.64 }),
    ],
  },
  {
    id: "type",
    name: "A line of code",
    description:
      "Alternate index and middle fingers, hesitate over a key and look up at the display.",
    expected: [
      "The right and left finger rhythms differ.",
      "The gaze shifts from keys to display during the last second.",
    ],
    duration: 3.5,
    seed: 37,
    props: [
      ...bench,
      prop("keyboard", "box", [0.421, 0.026, 0.157], paint.ink, world(0, 0.994, 0.388)),
      ...[0, 1, 2].map((i) =>
        prop(
          "keys" + String(i),
          "box",
          [0.367, 0.006, 0.025],
          paint.steel,
          local("keyboard", 0, 0.015, 0.039 * (i - 1)),
        ),
      ),
      prop("display", "box", [0.454, 0.279, 0.02], paint.sea, world(0, 1.169, 0.594), [0.22, 0, 0]),
    ],
    tracks: [
      incline,
      reach("leftKeys", "leftHand", world(line(0.115, 0.067, 0.112), 1.077, 0.28), {
        turn: [-1.23, -0.16, -1.42],
        repeat: 3,
      }),
      reach("rightKeys", "rightHand", world(line(-0.081, -0.127, -0.09), 1.083, 0.282), {
        turn: [-1.2, 0.16, 1.46],
        repeat: 4,
      }),
      grip("left", 0.23, {
        fingers: { Index: tap, Middle: line(0.4, 0.07, 0.4) },
        repeat: 7,
        duration: 2.83,
        hold: true,
      }),
      grip("right", 0.206, {
        fingers: { Middle: tap, Index: line(0.44, 0.1, 0.44) },
        repeat: 9,
        duration: 2.74,
        hold: true,
      }),
      gaze(world(0, arc([0, 1], [0.69, 1], [0.86, 1.42], [1, 1.42]), 0.54), { head: 0.63 }),
      face({ browInnerUp: arc([0, 0.14], [0.81, 0.19], [0.93, 0.66], [1, 0.55]) }),
    ],
  },
  {
    id: "paint",
    name: "Paint a broad stripe",
    description: "Draw two vertical strokes while balancing a small palette in the other hand.",
    expected: [
      "The brush follows a vertical plane.",
      "The palette stays horizontal throughout the strokes.",
    ],
    duration: 4,
    seed: 233,
    props: [
      prop("panel", "box", [0.47, 0.704, 0.034], paint.ceramic, world(-0.355, 1.328, 0.56)),
      prop("palette", "box", [0.233, 0.022, 0.145], paint.wood, world(0.18, 1.11, 0.309)),
      prop("pigment", "sphere", [0.099, 0.014, 0.071], paint.teal, local("palette", 0, 0.015, 0)),
      prop(
        "brush",
        "cylinder",
        [0.021, 0.24, 0.021],
        paint.wood,
        world(
          line(-0.31, -0.36, -0.23, -0.26),
          arc([0, 1.144], [0.31, 1.54], [0.57, 1.119], [0.84, 1.53], [1, 1.338]),
          0.394,
        ),
        [Math.PI / 2, 0, 0],
      ),
      prop("tip", "box", [0.075, 0.054, 0.032], paint.teal, local("brush", 0, 0.122, 0)),
    ],
    tracks: [
      reach("stroke", "rightHand", local("brush", -0.026, -0.103, 0.024), {
        turn: [-Math.PI, 0.2, 0],
        pole: [-0.75, -1, -0.25],
        contact: true,
      }),
      grip("right", 0.67),
      reach("balance", "leftHand", local("palette", 0.041, -0.044, -0.074), {
        turn: forward,
        contact: true,
      }),
      grip("left", 0.23),
      gaze(local("tip", 0, 0, 0)),
      { kind: "pose", id: "yaw", rotations: { spine: [0.11, -0.16, 0] } },
    ],
  },
  {
    id: "stir",
    name: "Stir the batter",
    description: "Keep one hand on the bowl and trace two even circles with a wooden spoon.",
    expected: [
      "The spoon traces a circle about the bowl centre.",
      "The right wrist translates with the spoon without winding up.",
    ],
    duration: 3.7,
    seed: 959,
    props: [
      ...bench,
      prop("bowl", "cylinder", [0.303, 0.111, 0.303], paint.teal, world(0, 1.036, 0.417)),
      prop("mixture", "cylinder", [0.278, 0.008, 0.278], paint.ceramic, world(0, 1.091, 0.417), [
        0,
        stir,
        0,
      ]),
      prop(
        "spoon",
        "cylinder",
        [0.023, 0.253, 0.023],
        paint.wood,
        local("mixture", 0.086, 0.106, 0),
        [0, counterTurn, 0],
      ),
    ],
    tracks: [
      incline,
      reach("mix", "rightHand", local("spoon", -0.054, 0.062, -0.048), {
        turn: [-1.69, 0.58, 0],
        contact: true,
      }),
      reach("steady", "leftHand", local("bowl", 0.166, 0.024, -0.078), {
        turn: forward,
        contact: true,
      }),
      grip("right", 0.74),
      grip("left", 0.39),
      gaze(world(0, 1.14, 0.417), { head: 0.58 }),
      {
        kind: "cycle",
        id: "shoulder",
        joint: "rightShoulder",
        amplitude: [0.045, 0.07, 0.044],
        frequency: 0.54,
      },
    ],
  },
]);
