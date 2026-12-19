import {
  actor,
  arc,
  face,
  flow,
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
  stance,
  voice,
  sleeves,
  world,
  wrap,
} from "./authoring";

// Descent starts behind the heels. The pelvis finishes 10 cm above the
// cushion, keeping the seated landmark separate from the surface itself.
const lower = arc([0, 0], [0.13, -0.025], [0.52, -0.384], [0.6, -0.371], [1, -0.371]);
const tilt = arc([0, 0], [0.27, 0.459], [0.53, 0.12], [0.74, -0.043], [1, 0.066]);
const close = arc([0, 1], [0.31, 1], [0.46, 0.39], [0.56, 0.88], [0.72, 0.03], [1, 0.03]);
const recoil = arc([0, 0.03], [0.224, 0.018], [0.266, 0.99], [0.375, 0.89], [0.5, 0.16], [1, 0]);
const dip = arc([0, -0.048], [0.21, -0.254], [0.36, -0.254], [0.7, -0.087], [1, -0.051]);

export const recovery = group("Effort and recovery", [
  {
    id: "seat",
    name: "Take a seat",
    description: "Reach the hips back, absorb the seat, glance to the side and ask a question.",
    expected: [
      "The pelvis settles above the cushion while the feet stay on the floor.",
      "Speech begins after contact.",
    ],
    duration: 4.8,
    seed: 571,
    events: [{ id: "seated", time: 2.5 }],
    props: [
      prop("cushion", "box", [0.549, 0.102, 0.419], paint.teal, world(0, 0.395, -0.354)),
      // Invisible, non-solid observation fallback. Only the native
      // Models seat contact host may measure and override this target.
      {...prop("seat-left-thigh-surface", "sphere", [.001,.001,.001], "#000000",
        world(0.18,0.772,-0.068)),solid:false,opacity:0},
      prop("back", "box", [0.527, 0.65, 0.052], paint.wood, world(0, 0.727, -0.563)),
      ...[-0.217, 0.217].map((x, i) =>
        prop("leg" + String(i), "box", [0.048, 0.354, 0.35], paint.wood, world(x, 0.177, -0.352)),
      ),
    ],
    tracks: [
      ...stance(0.061, 0.239),
      {
        kind: "root",
        id: "lower",
        hard: true,
        move: [0, lower, arc([0, 0], [0.49, -0.321], [1, -0.324])],
      },
      { kind: "pose", id: "pitch", rotations: { spine: [tilt, 0, 0], neck: [-0.092, 0, 0] } },
      reach("rest", "leftHand", local("seat-left-thigh-surface",0,0,0), {
        turn: [-1.27, 0, -1.208],
        start: 1.37,
        duration: 3.43,
        fadeIn: 1.29,
      }),
      gaze(world(arc([0, 0], [0.46, 0], [0.67, -1.12], [1, -1.12]), 1.36, 0.659), { head: 0.72 }),
      voice(
        [
          [0.48, "OO"],
          [0.74, "TH"],
          [0.9, "EE"],
          [1.12, "L"],
          [1.31, "AA"],
          [1.54, "S"],
          [1.89, "rest"],
        ],
        { sync: "seated", side: "right", gesture: 0.48 },
      ),
      face({ browInnerUp: 0.46 }, { sync: "seated", duration: 2.25, fadeIn: 0.87, fadeOut: 0.36 }),
    ],
  },
  {
    id: "wake",
    name: "A slow awakening",
    description:
      "Rest on a pillow, open sleepy eyes twice and roll the head toward the light as one arm stretches.",
    expected: [
      "The head stays near the pillow.",
      "The eyelids reopen after a second drowsy blink.",
    ],
    duration: 5.4,
    seed: 893,
    props: [
      prop("mat", "box", [0.988, 0.064, 2.08], paint.teal, world(0, 0.032, 0)),
      prop("pillow", "sphere", [0.501, 0.071, 0.415], paint.ceramic, world(0, 0.084, -0.699)),
    ],
    tracks: [
      { kind: "root", id: "supine", move: [0, -0.73, 0], turn: [-Math.PI / 2, 0, 0] },
      {
        kind: "pose",
        id: "stretch",
        rotations: {
          head: [0.09, arc([0, 0.197], [0.45, 0.147], [0.77, -0.403], [1, -0.331]), 0],
          rightUpperArm: [arc([0, -0.128], [0.42, -0.096], [0.81, -1.94], [1, -1.743]), 0, -0.29],
          rightForearm: [arc([0, -0.181], [0.58, -0.475], [1, -0.789]), 0, 0],
          leftUpperArm: [-0.105, 0, 0.277],
          leftForearm: [-0.243, 0, 0],
          leftThigh: [-0.282, 0, 0.108],
          leftShin: [0.51, 0, 0],
          leftFoot: [0.37, 0, 0],
          rightFoot: [0.28, 0, 0],
        },
      },
      face(
        {
          eyeBlinkLeft: close,
          eyeBlinkRight: close,
          jawOpen: arc([0, 0.06], [0.47, 0.06], [0.77, 0.63], [1, 0.047]),
          browInnerUp: 0.2,
        },
        { priority: 3 },
      ),
      grip("right", arc([0, 0.277], [0.5, 0.231], [0.83, 0.035], [1, 0.183]), { spread: 0.22 }),
      { kind: "breath", id: "sleep", rate: 10, depth: 0.67, blink: 0 },
    ],
  },
  {
    id: "jolt",
    name: "A bump on the platform",
    description:
      "A passing parcel brushes the shoulder. Blink, recoil sideways and turn to see where it went.",
    expected: [
      "The blink and shoulder recoil overlap.",
      "The upper body settles after the parcel passes.",
    ],
    duration: 3.2,
    seed: 845,
    events: [{ id: "bump", time: 0.763 }],
    props: [
      prop(
        "parcel",
        "box",
        [0.314, 0.264, 0.364],
        paint.amber,
        world(0.406, 1.383, line(-0.606, 0.014, 0.574, 1.13, 1.678)),
        [0, 0.093, 0],
      ),
    ],
    tracks: [
      ...stance(0, 0.316),
      {
        kind: "root",
        id: "give",
        move: [arc([0, 0], [0.231, 0], [0.365, -0.117], [0.68, 0.028], [1, 0]), -0.058, 0],
      },
      {
        kind: "impulse",
        id: "shoulder",
        joint: "leftShoulder",
        sync: "bump",
        duration: 1.31,
        frequency: 2.4,
        damping: 5,
        amplitude: [0.24, 0.34, 0.37],
      },
      {
        kind: "impulse",
        id: "shock",
        joint: "spine",
        sync: "bump",
        start: 0.057,
        duration: 1.93,
        frequency: 1.47,
        damping: 3.35,
        amplitude: [-0.163, -0.247, 0.296],
      },
      {
        kind: "pose",
        id: "recover",
        rotations: { rightUpperArm: [-0.424, 0, -0.781], rightForearm: [-0.67, 0, 0] },
        sync: "bump",
        duration: 1.72,
        fadeIn: 0.341,
        fadeOut: 0.89,
      },
      face({ eyeBlinkLeft: recoil, eyeBlinkRight: recoil, browInnerUp: 0.49, jawOpen: recoil }),
      gaze(world(0.62, 1.48, 1.137), {
        sync: "bump",
        start: 0.365,
        duration: 1.96,
        fadeIn: 0.43,
        fadeOut: 0.68,
      }),
    ],
  },
  {
    id: "fall",
    name: "Fall onto a gym mat",
    description:
      "Lose balance backwards, tuck the chin, let the hips meet the mat and settle into a reclined pose.",
    expected: [
      "The pelvis falls before the shoulders.",
      "The head finishes behind the pelvis and the knees remain bent.",
    ],
    duration: 3.3,
    seed: 691,
    events: [{ id: "landing", time: 1.58 }],
    props: [prop("mat", "box", [1.71, 0.08, 2.19], paint.sea, world(0, -0.04, -0.69))],
    tracks: [
      {
        kind: "root",
        id: "sink",
        hard: true,
        // Keep a standing beat, then let the pelvis accelerate into
        // contact. The short return is smaller than the subsequent roll
        // of the shoulders. Both the mat clearance and foot pins use
        // body-relative distances so shorter actors stay above the mat.
        relative: true,
        move: fractions([
          flow([0, 0], [0.21, -0.015], [0.37, 0.034], [0.48, 0.014], [0.64, 0], [1, 0]),
          flow(
            [0, -0.032],
            [0.15, -0.023],
            [0.265, -0.079],
            [0.35, -0.187],
            [0.405, -0.357],
            [0.452, -0.625],
            [0.479, -0.818],
            [0.508, -0.792],
            [0.55, -0.802],
            [0.62, -0.805],
            [1, -0.805],
          ),
          flow(
            [0, 0],
            [0.16, 0.013],
            [0.28, -0.085],
            [0.4, -0.321],
            [0.48, -0.495],
            [0.57, -0.542],
            [0.67, -0.553],
            [1, -0.553],
          ),
        ]),
        turn: [
          flow(
            [0, 0],
            [0.14, 0.017],
            [0.29, -0.209],
            [0.42, -0.52],
            [0.48, -0.736],
            [0.545, -1.167],
            [0.615, -1.584],
            [0.67, -1.534],
            [0.81, -1.585],
            [1, -1.59],
          ),
          0,
          0,
        ],
      },
      ...stance(0.057, 0.33),
      {
        kind: "pose",
        id: "brace",
        // The elbows react at different times. Release the chin tuck
        // only once the back and hips have taken the weight.
        rotations: {
          neck: [
            flow([0, 0], [0.24, 0.05], [0.44, 0.368], [0.602, 0.257], [0.79, 0.068], [1, -0.018]),
            0,
            0,
          ],
          spine: [
            flow([0, 0], [0.28, 0.097], [0.439, 0.314], [0.61, 0.023], [0.78, 0], [1, 0]),
            0,
            0,
          ],
          leftUpperArm: [
            flow(
              [0, 0],
              [0.177, 0.088],
              [0.367, -1.136],
              [0.47, -0.95],
              [0.622, 0.133],
              [0.72, 0.144],
              [1, 0.166],
            ),
            0,
            flow([0, 0], [0.25, 0.18], [0.423, 0.84], [0.635, 0.752], [1, 0.728]),
          ],
          rightUpperArm: [
            flow(
              [0, 0],
              [0.165, 0.024],
              [0.33, -1.362],
              [0.45, -1.126],
              [0.643, 0.154],
              [1, 0.177],
            ),
            0,
            flow([0, 0], [0.21, -0.224], [0.39, -0.798], [0.62, -0.674], [1, -0.651]),
          ],
          leftForearm: [
            flow(
              [0, -0.123],
              [0.26, -0.319],
              [0.461, -0.112],
              [0.584, -0.356],
              [0.73, -0.048],
              [1, -0.018],
            ),
            0,
            0,
          ],
          rightForearm: [
            flow(
              [0, -0.109],
              [0.243, -0.29],
              [0.44, -0.08],
              [0.603, -0.281],
              [0.77, -0.069],
              [1, -0.031],
            ),
            0,
            0,
          ],
          leftHand: [flow([0, 0], [0.39, -0.18], [0.56, 0.08], [0.73, 0.181], [1, 0.205]), 0, 0],
          rightHand: [flow([0, 0], [0.33, -0.141], [0.54, 0.03], [0.717, 0.145], [1, 0.184]), 0, 0],
        },
      },
      grip("left", arc([0, 0.22], [0.39, 0.04], [0.62, 0.05], [1, 0.21]), { spread: 0.4 }),
      grip("right", arc([0, 0.17], [0.35, 0.01], [0.67, 0.05], [1, 0.18]), { spread: 0.33 }),
      face(
        { eyeBlinkLeft: 0.89, eyeBlinkRight: 0.91, jawOpen: 0.49 },
        { sync: "landing", start: -0.43, duration: 1.39, fadeIn: 0.316, fadeOut: 0.65 },
      ),
      {
        kind: "impulse",
        id: "matReturn",
        joint: "chest",
        amplitude: [0.158, 0.044, 0],
        sync: "landing",
        duration: 0.85,
        frequency: 2.46,
        damping: 4.5,
      },
    ],
  },
  {
    id: "trip",
    name: "Catch a stumble",
    description:
      "Catch a toe, pitch forward, plant the opposite foot beyond the edging and pull the trunk back over it.",
    expected: [
      "The right foot clears the edging first.",
      "The torso recovers after the leading foot plants.",
    ],
    duration: 2.9,
    seed: 152,
    props: [prop("edging", "box", [0.7, 0.082, 0.079], paint.amber, world(0, 0.041, 0.294))],
    tracks: [
      {
        kind: "root",
        id: "lurch",
        move: [
          arc([0, 0], [0.27, 0.073], [0.46, -0.134], [1, 0]),
          arc([0, -0.03], [0.39, -0.193], [0.54, -0.14], [1, -0.036]),
          arc([0, 0], [0.19, 0.087], [0.45, 0.361], [0.89, 0.589], [1, 0.571]),
        ],
      },
      reach(
        "catch",
        "rightFoot",
        world(
          -0.166,
          arc([0, 0.076], [0.2, 0.076], [0.324, 0.274], [0.472, 0.076], [1, 0.076]),
          arc([0, -0.055], [0.17, -0.055], [0.461, 0.655], [1, 0.655]),
        ),
      ),
      reach(
        "trail",
        "leftFoot",
        world(
          0.129,
          arc([0, 0.076], [0.46, 0.076], [0.606, 0.28], [0.74, 0.076], [1, 0.076]),
          arc([0, 0.071], [0.46, 0.071], [0.74, 0.55], [1, 0.55]),
        ),
      ),
      {
        kind: "pose",
        id: "flail",
        rotations: {
          spine: [0.57, -0.214, 0],
          neck: [-0.213, 0, 0],
          leftUpperArm: [-1.494, 0, 0.712],
          rightUpperArm: [0.716, 0, -0.849],
        },
        start: 0.247,
        duration: 2.15,
        fadeIn: 0.557,
        fadeOut: 1.09,
      },
      face(
        { eyeWideLeft: 0.85, eyeWideRight: 0.71, jawOpen: 0.45 },
        { duration: 1.612, start: 0.309, fadeIn: 0.27, fadeOut: 0.66 },
      ),
    ],
  },
  {
    id: "stretch",
    name: "A stiff shoulder",
    description:
      "Rub the opposite shoulder in a small arc, wince, then roll the shoulder back and exhale.",
    expected: [
      "The right wrist crosses the body while the left shoulder rolls.",
      "The grimace fades as the arm lowers.",
    ],
    duration: 4.2,
    seed: 177,
    tracks: [
      reach("rub", "rightHand", joint("leftUpperArm", -0.066, 0.017, 0.11), {
        turn: [-2.44, 1.01, 0],
        fadeIn: 0.81,
        fadeOut: 0.91,
        pole: [-0.26, -1, 0.55],
      }),
      {
        kind: "cycle",
        id: "roll",
        joint: "leftShoulder",
        amplitude: [0.114, 0.271, 0.239],
        frequency: 0.81,
        phase: 0.087,
        fadeIn: 0.63,
        fadeOut: 0.84,
      },
      {
        kind: "pose",
        id: "lean",
        rotations: { neck: [0.131, 0.33, -0.197], spine: [0.119, 0.118, -0.08] },
        fadeIn: 0.819,
        fadeOut: 0.85,
      },
      grip("right", 0.28, { spread: 0.24 }),
      face(
        { eyeSquintLeft: 0.73, eyeSquintRight: 0.42, mouthFrownLeft: 0.53, noseSneerLeft: 0.42 },
        { duration: 3.55, fadeIn: 1.21, fadeOut: 1.43 },
      ),
      { kind: "breath", id: "exhale", depth: 0.69, rate: 15 },
    ],
  },
  {
    id: "hoist",
    name: "Lift from a low stand",
    description:
      "Hinge at the hips, take both handles, rise with the load and pull it closer to the chest.",
    expected: [
      "The box leaves the stand only once the hands close.",
      "Both handles stay level during the lift.",
    ],
    duration: 4,
    seed: 291,
    events: [
      { id: "take", time: 1.24 },
      { id: "lift", time: 1.44 },
    ],
    props: [
      prop("stand", "box", [0.558, 0.615, 0.41], paint.steel, world(0, 0.3075, 0.427)),
      prop(
        "load",
        "box",
        [0.409, 0.282, 0.286],
        paint.wood,
        world(
          0,
          arc([0, 0.756], [0.36, 0.756], [0.73, 1.154], [1, 1.206]),
          arc([0, 0.412], [0.39, 0.412], [0.73, 0.346], [1, 0.319]),
        ),
      ),
      ...[-0.218, 0.218].map((x, i) =>
        prop(
          "handle" + String(i),
          "box",
          [0.034, 0.04, 0.14],
          paint.amber,
          local("load", x, 0.033, 0),
        ),
      ),
    ],
    tracks: [
      ...stance(0.071, 0.343),
      {
        kind: "root",
        id: "rise",
        move: [0, dip, arc([0, 0], [0.246, -0.101], [0.45, -0.078], [1, -0.058])],
      },
      {
        kind: "pose",
        id: "hinge",
        rotations: {
          spine: [arc([0, 0.076], [0.24, 0.57], [0.37, 0.59], [0.72, 0.13], [1, 0.049]), 0, 0],
          neck: [-0.115, 0, 0],
        },
      },
      ...(["left", "right"] as const).flatMap((s, i) => [
        reach(s + "Grip", s + "Hand", local("load", 0.256 - 0.512 * i, 0.048, -0.072), {
          contact: true,
          turn: forward,
          fadeIn: 1.13,
        }),
        grip(s, arc([0, 0.139], [0.257, 0.084], [0.336, 0.669], [1, 0.638])),
      ]),
      gaze(world(0, arc([0, 0.789], [0.41, 0.721], [0.84, 1.571], [1, 1.618]), 0.638), {
        head: 0.62,
      }),
      face(
        { mouthPressLeft: 0.56, mouthPressRight: 0.64, browDownRight: 0.51 },
        { sync: "take", duration: 2.26, fadeIn: 0.49, fadeOut: 0.74 },
      ),
    ],
  },
  {
    id: "cart",
    name: "A loaded trolley",
    description:
      "Lean forward into a two-handed push, keeping both palms on the moving bar while checking the aisle.",
    expected: [
      "The cart travels 2.4 m with the walker.",
      "Both hands stay on the bar through every step.",
    ],
    duration: 4,
    seed: 587,
    props: [
      prop("tray", "box", [0.574, 0.119, 0.602], paint.teal, actor(0, 0.334, 0.781)),
      prop("cargo", "box", [0.424, 0.374, 0.514], paint.wood, local("tray", 0, 0.249, 0.018)),
      prop("bar", "box", [0.464, 0.019, 0.019], paint.steel, local("tray", 0, 0.726, -0.355)),
      ...sleeves("bar", 0.184, paint.ink),
      ...[-1, 1].flatMap((s, i) => [
        prop(
          "upright" + String(i),
          "box",
          [0.034, 0.748, 0.035],
          paint.steel,
          local("tray", 0.218 * s, 0.37, -0.303),
          [-0.145, 0, 0],
        ),
        ...[-0.189, 0.189].map((z, j) =>
          prop(
            "wheel" + String(i) + String(j),
            "ring",
            [0.276, 0.276, 0.056],
            paint.ink,
            local("tray", s * 0.244, -0.196, z),
            [0, Math.PI / 2, 0],
          ),
        ),
      ]),
    ],
    tracks: [
      { kind: "gait", id: "push", speed: 0.6, cadence: 1.661, lift: 0.091, load: 0.742 },
      { kind: "pose", id: "lean", rotations: { chest: [0.084, 0, 0] }, additive: true },
      ...(["left", "right"] as const).flatMap((side) => wrap(side, side + "Push", side + "Rail")),
      gaze(actor(arc([0, 0], [0.44, 0.981], [0.79, 0.147], [1, 0]), 1.445, 1.34)),
      { kind: "breath", id: "pace", rate: 22, depth: 0.562 },
    ],
  },
]);
