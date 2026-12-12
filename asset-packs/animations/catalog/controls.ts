import type { MotionTarget } from "@scenurgy/asset-sdk";
import {
  actor,
  arc,
  face,
  fit,
  flow,
  fractions,
  forward,
  gaze,
  grip,
  group,
  line,
  local,
  paint,
  prop,
  reach,
  sleeves,
  voice,
  world,
  wrap,
} from "./authoring";

// Vertical hand-wheel and crank motions share the same local-point rule.
// The pedals counter-rotate by precisely the crank angle so a level ankle
// does not acquire a full revolution of twist at every cycle.
const wheel = arc([0, 0], [0.31, 0.6], [0.58, 0.32], [0.8, -0.44], [1, 0]);
const crank = line(0, 4 * Math.PI),
  level = line(0, -4 * Math.PI);
const stroke = arc([0, 1.16], [0.27, 0.94], [0.52, 1.16], [0.77, 0.94], [1, 1.16]);
const pull = arc([0, 0.493], [0.38, 0.231], [0.53, 0.207], [1, 0.493]);
const seat = [
  prop("cushion", "box", [0.51, 0.115, 0.438], paint.ink, world(0, 0.399, -0.085)),
  prop("back", "box", [0.49, 0.714, 0.112], paint.steel, world(0, 0.761, -0.356), [-0.13, 0, 0]),
  prop("base", "box", [0.294, 0.35, 0.301], paint.ink, world(0, 0.175, -0.103)),
];

/** @param id - Stable link label.
 * @param start - First attachment frame.
 * @param end - Opposite attachment, which can follow an adjustable support.
 * @param diameter - Tube diameter in metres.
 * @param color - Preview material colour, sRGB hex.
 * @returns A unit cylinder stretched to the two anchors by the viewer. */
function tube(id: string, start: MotionTarget, end: MotionTarget, diameter: number, color: string) {
  return { ...prop(id, "cylinder", [diameter, 1, diameter], color, start), end };
}

const rearAxle = local("wheel0", 0, 0, 0);
const hub = local("crank", 0, 0, 0);
const seatJoint = world(0, 0.54, -0.078);
const headset = world(0, 0.946, 0.59);

// Rotate the board's rear face normal onto the foot's local up axis.
// The ankle sits 75.5 mm above the sole. The board centre projects
// 64 mm forward of the ankle so both the heel and the toe are supported.
const shoePitch = -0.59;
const slide = arc([0, 0.046], [0.48, -0.178], [1, 0.046]);

export const controls = group("Controls", [
  {
    id: "slider",
    name: "Slide the partition",
    description:
      "Close the fingers around a moving pull, draw the panel across the track and let go.",
    expected: [
      "The handle remains fixed to the sliding panel.",
      "The right fingers open only after the panel stops.",
    ],
    duration: 3.6,
    seed: 149,
    events: [{ id: "release", time: 2.7 }],
    props: [
      prop("track", "box", [1.04, 0.047, 0.08], paint.steel, world(-0.417, 0.032, 0.529)),
      prop(
        "panel",
        "box",
        [0.468, 1.71, 0.051],
        paint.teal,
        world(arc([0, -0.246], [0.26, -0.246], [0.73, -0.664], [1, -0.664]), 0.908, 0.529),
      ),
      prop(
        "handle",
        "cylinder",
        [0.037, 0.172, 0.037],
        paint.amber,
        local("panel", 0.174, 0.297, -0.084),
      ),
    ],
    tracks: [
      reach("slide", "rightHand", local("handle", -0.015, -0.024, -0.078), {
        turn: forward,
        fadeIn: 0.73,
        fadeOut: 0.82,
        contact: true,
      }),
      grip(
        "right",
        arc([0, 0.13], [0.2, 0.13], [0.29, 0.81], [0.73, 0.81], [0.82, 0.12], [1, 0.2]),
      ),
      gaze(local("handle", 0, 0.23, 0), { fadeOut: 0.94 }),
      {
        kind: "pose",
        id: "escort",
        rotations: { spine: [0.161, -0.34, -0.09] },
        start: 0.72,
        duration: 2.82,
        fadeIn: 1.46,
        fadeOut: 0.9,
      },
    ],
  },
  {
    id: "lever",
    name: "Throw the lever",
    description:
      "Draw the grip through an arc around a low pivot, arrest the motion at a detent and relax.",
    expected: [
      "The knob stays one lever length from the pivot.",
      "The left wrist follows the knob into the stop.",
    ],
    duration: 3,
    seed: 870,
    events: [{ id: "stop", time: 1.93 }],
    props: [
      prop("pedestal", "box", [0.18, 0.882, 0.18], paint.steel, world(0.223, 0.441, 0.336)),
      prop("pivot", "sphere", [0.104, 0.104, 0.104], paint.ink, world(0.223, 0.91, 0.336), [
        arc([0, 0.45], [0.31, 0.45], [0.64, -0.48], [0.7, -0.43], [1, -0.43]),
        0,
        0,
      ]),
      prop("stem", "cylinder", [0.031, 0.279, 0.031], paint.wood, local("pivot", 0, 0.1395, 0)),
      prop("knob", "sphere", [0.094, 0.094, 0.094], paint.coral, local("pivot", 0, 0.279, 0)),
    ],
    tracks: [
      reach("pull", "leftHand", local("knob", 0.045, 0.045, -0.064), {
        turn: [-1.29, -0.42, 0],
        fadeIn: 0.62,
        fadeOut: 0.68,
        contact: true,
      }),
      grip(
        "left",
        arc([0, 0.07], [0.18, 0.07], [0.28, 0.68], [0.73, 0.68], [0.87, 0.11], [1, 0.21]),
      ),
      {
        kind: "pose",
        id: "load",
        rotations: { spine: [arc([0, 0], [0.3, 0.23], [0.65, -0.05], [1, 0]), 0.14, 0] },
        fadeIn: 0.48,
        fadeOut: 0.56,
      },
      {
        kind: "impulse",
        id: "check",
        joint: "leftShoulder",
        amplitude: [0.12, 0.04, 0.03],
        frequency: 3,
        damping: 6,
        sync: "stop",
        duration: 0.83,
      },
      gaze(local("knob", 0, 0.07, 0), { head: 0.72 }),
    ],
  },
  {
    id: "button",
    name: "Call the lift",
    description:
      "Pick out the illuminated button, press with one index finger, then glance above the panel.",
    expected: ["The cap depresses by 16 mm.", "The gaze rises as the arm withdraws."],
    duration: 3.2,
    seed: 823,
    props: [
      prop("plate", "box", [0.206, 0.398, 0.055], paint.ink, world(0.254, 1.245, 0.603)),
      prop(
        "cap",
        "cylinder",
        [0.078, 0.045, 0.078],
        paint.amber,
        world(
          0.254,
          1.205,
          arc([0, 0.559], [0.36, 0.559], [0.43, 0.575], [0.56, 0.575], [0.63, 0.559], [1, 0.559]),
        ),
        [Math.PI / 2, 0, 0],
      ),
      prop("lamp", "box", [0.109, 0.029, 0.017], paint.mint, world(0.254, 1.363, 0.57)),
    ],
    tracks: [
      reach("press", "leftHand", local("cap", 0.026, -0.192, 0), {
        turn: [-Math.PI, 0, 0],
        fadeIn: 1.15,
        fadeOut: 1.17,
      }),
      grip("left", 0.71, { fingers: { Index: 0.01, Thumb: 0.34 }, fadeIn: 0.57, fadeOut: 0.76 }),
      gaze(world(0.254, arc([0, 1.24], [0.51, 1.24], [0.78, 1.94], [1, 1.94]), 0.61)),
      face({ browOuterUpLeft: arc([0, 0.18], [0.62, 0.12], [0.86, 0.55], [1, 0.46]) }),
    ],
  },
  {
    id: "rail",
    name: "Along the handrail",
    description:
      "Trail the left palm on a fixed rail and point to the landing with the opposite hand.",
    expected: [
      "The support hand slides parallel to the rail at a constant height.",
      "The opposite arm gestures without detaching the left hand.",
    ],
    duration: 3.5,
    seed: 337,
    props: [
      prop("rail", "cylinder", [0.042, 3.04, 0.042], paint.amber, world(0.392, 1.024, 1.27), [
        Math.PI / 2,
        0,
        0,
      ]),
      ...[0.032, 1.24, 2.56].map((z, i) =>
        prop(
          "upright" + String(i),
          "cylinder",
          [0.036, 1.014, 0.036],
          paint.ink,
          world(0.392, 0.507, z),
        ),
      ),
    ],
    tracks: [
      { kind: "gait", id: "walk", speed: 0.72, cadence: 1.82, width: 0.182 },
      reach("support", "leftHand", local("rail", -0.02, line(-1.24, 1.28), -0.067), {
        turn: [-2.77, 0, -0.28],
        contact: true,
        hard: true,
        priority: 8,
      }),
      grip("left", 0.35),
      reach("point", "rightHand", actor(-0.394, 1.376, 0.408), {
        duration: 2.05,
        start: 0.78,
        fadeIn: 0.58,
        fadeOut: 0.62,
        turn: [-1.58, -0.23, 0],
      }),
      grip("right", 0.55, { fingers: { Index: 0.03 } }),
      gaze(actor(-0.76, 1.55, 1.33)),
    ],
  },
  {
    id: "steer",
    name: "Conversation at the wheel",
    description: "Steer through a bend, answer the passenger and return attention to the road.",
    expected: [
      "Both hands turn on opposite sides of the wheel.",
      "The eyes lead a brief glance toward the passenger during speech.",
    ],
    duration: 5,
    seed: 771,
    props: [
      ...seat,
      prop("wheel", "ring", [0.408, 0.408, 0.037], paint.ink, world(0, 0.99, 0.311), [0, 0, wheel]),
      prop("spoke", "box", [0.359, 0.024, 0.031], paint.steel, local("wheel", 0, 0, 0)),
      prop("boss", "cylinder", [0.094, 0.056, 0.094], paint.amber, local("wheel", 0, 0, 0), [
        Math.PI / 2,
        0,
        0,
      ]),
      prop("dash", "box", [0.748, 0.174, 0.144], paint.steel, world(0, 0.854, 0.542)),
      prop(
        "pedal",
        "box",
        [0.113, 0.05, 0.158],
        paint.ink,
        world(-0.142, 0.047, 0.554),
        [0.32, 0, 0],
      ),
    ],
    tracks: [
      { kind: "root", id: "seated", hard: true, move: [0, -0.377, -0.126] },
      reach("rest", "leftFoot", world(0.138, 0.077, 0.419), { contact: true }),
      reach("accelerate", "rightFoot", world(-0.142, 0.126, 0.469), { turn: [-0.23, 0, 0] }),
      reach("leftRim", "leftHand", local("wheel", 0.183, 0.042, -0.064), {
        turn: forward,
        contact: true,
        hard: true,
      }),
      reach("rightRim", "rightHand", local("wheel", -0.183, -0.042, -0.064), {
        turn: forward,
        contact: true,
        hard: true,
      }),
      grip("left", 0.68),
      grip("right", 0.71),
      gaze(
        world(
          arc([0, 0.084], [0.28, 0.12], [0.41, -1.29], [0.55, -1.29], [0.66, 0.06], [1, 0.13]),
          1.264,
          0.802,
        ),
        { head: 0.72 },
      ),
      voice(
        [
          [1.53, "TH"],
          [1.78, "AA"],
          [2.07, "S"],
          [2.42, "rest"],
          [2.81, "L"],
          [3.12, "EE"],
          [3.55, "FV"],
          [3.72, "AA"],
          [4.1, "rest"],
        ],
        { gesture: 0.31 },
      ),
      face({ mouthSmileLeft: 0.32, mouthSmileRight: 0.42 }),
    ],
  },
  {
    id: "pedal",
    name: "Out on the bike",
    description:
      "Lean into the bars and turn the cranks twice. Keep each foot level on its rotating pedal.",
    expected: [
      "The two feet remain on opposite crank phases.",
      "The grips stay fixed as the shoulders sway.",
    ],
    duration: 3,
    seed: 143,
    props: [
      ...[-0.394, 0.664].map((z, i) =>
        prop("wheel" + String(i), "ring", [0.608, 0.608, 0.044], paint.ink, world(0, 0.304, z), [
          0,
          Math.PI / 2,
          0,
        ]),
      ),
      // Each diameter bridges two points inside the tyre in its local
      // XY plane. Four diameters give eight spokes per stationary wheel.
      ...["wheel0", "wheel1"].flatMap((wheelId) =>
        Array.from({ length: 4 }, (_, i) => {
          const x = 0.28 * Math.cos((i * Math.PI) / 4),
            y = 0.28 * Math.sin((i * Math.PI) / 4);
          return tube(
            wheelId + "Spokes" + String(i),
            local(wheelId, x, y, 0),
            local(wheelId, -x, -y, 0),
            0.005,
            paint.steel,
          );
        }),
      ),
      // The post follows the adjustable saddle while both wheel hubs
      // remain stage-fixed. All frame members meet at shared endpoints.
      tube("chainstay", rearAxle, hub, 0.032, paint.teal),
      tube("seatstay", rearAxle, seatJoint, 0.03, paint.teal),
      tube("seatTube", hub, seatJoint, 0.045, paint.teal),
      prop("saddle", "box", [0.166, 0.043, 0.132], paint.wood, fit(world(0, 0.673, -0.123))),
      tube("post", seatJoint, local("saddle", 0, -0.01, 0.042), 0.027, paint.steel),
      tube("frame", hub, headset, 0.05, paint.teal),
      tube("fork", local("wheel1", 0, 0, 0), headset, 0.043, paint.teal),
      tube("stem", headset, local("bar", 0, 0, 0), 0.035, paint.steel),
      prop("bar", "box", [0.352, 0.023, 0.023], paint.steel, world(0, 1.033, 0.56)),
      ...sleeves("bar", 0.22, paint.ink),
      prop("crank", "box", [0.045, 0.304, 0.026], paint.coral, world(0, 0.322, 0.167), [
        crank,
        0,
        0,
      ]),
      ...(["left", "right"] as const).flatMap((s, i) => [
        // The spindle turns with the crank. The platform is free to
        // counter-rotate around it so the sole can remain level.
        prop(
          s + "Spindle",
          "cylinder",
          [0.019, 0.059, 0.019],
          paint.steel,
          local("crank", (1 - 2 * i) * 0.043, (1 - 2 * i) * 0.152, 0),
          [0, 0, Math.PI / 2],
        ),
        prop(
          s + "Pedal",
          "box",
          [0.122, 0.028, 0.102],
          paint.amber,
          local("crank", 0.117 - i * 0.234, 0.152 - i * 0.304, 0),
          [level, 0, 0],
        ),
      ]),
    ],
    tracks: [
      { kind: "root", id: "rider", move: fractions([0, -0.094, -0.037]), relative: true },
      {
        kind: "pose",
        id: "lean",
        rotations: {
          spine: [flow([0, 0.407], [0.43, 0.443], [0.82, 0.386], [1, 0.407]), 0, 0],
          chest: [0.132, 0, 0],
          neck: [-0.35, 0, 0],
        },
      },
      {
        kind: "cycle",
        id: "sway",
        joint: "chest",
        frequency: 2 / 3,
        amplitude: [0.03, 0.054, 0.056],
      },
      ...(["left", "right"] as const).flatMap((s) => [
        reach(s + "Sole", s + "Foot", fit(local(s + "Pedal", 0, 0.0895, -0.083)), {
          contact: true,
          hard: true,
          turn: [0, 0, 0],
        }),
        ...wrap(s, s + "Grip", s + "Rail"),
      ]),
      // Head steadies above the hands while the rider checks the road.
      gaze(
        fit(actor(flow([0, 0], [0.26, 0.06], [0.48, -0.48], [0.74, -0.34], [1, 0]), 1.35, 2.4)),
        { head: 0.53 },
      ),
      { kind: "breath", id: "cardio", rate: 27, depth: 0.75 },
    ],
  },
  {
    id: "row",
    name: "At the rowing machine",
    description:
      "Drive back from the footboard, draw the bar to the ribs and recover over the knees.",
    expected: [
      "The sliding seat and pelvis move together.",
      "The hands draw a level handle back toward the ribs.",
    ],
    duration: 3.2,
    seed: 414,
    props: [
      prop("runner", "box", [0.096, 0.128, 1.04], paint.ink, world(0, 0.12, 0.025)),
      ...[-0.39, 0.438].map((z, i) =>
        prop("stand" + String(i), "box", [0.45, 0.065, 0.083], paint.steel, world(0, 0.0325, z)),
      ),
      prop("carriage", "box", [0.133, 0.103, 0.174], paint.steel, world(0, 0.227, slide)),
      prop("seat", "box", [0.39, 0.11, 0.283], paint.wood, world(0, 0.319, slide)),
      prop(
        "bar",
        "box",
        [0.302, 0.023, 0.023],
        paint.teal,
        world(0, arc([0, 0.91], [0.5, 0.849], [0.77, 0.977], [1, 0.91]), pull),
      ),
      ...sleeves("bar", 0.2, paint.ink),
      prop("brace", "box", [0.445, 0.321, 0.046], paint.steel, world(0, 0.1287, 0.611), [
        Math.PI / 2 + shoePitch,
        0,
        0,
      ]),
    ],
    tracks: [
      {
        kind: "root",
        id: "slide",
        hard: true,
        move: [0, arc([0, -0.451], [0.48, -0.437], [1, -0.451]), slide],
      },
      {
        kind: "pose",
        id: "pivot",
        rotations: { spine: [arc([0, 0.37], [0.49, -0.203], [1, 0.37]), 0, 0] },
      },
      ...(["left", "right"] as const).flatMap((s, i) => [
        reach(s + "Heel", s + "Foot", world(0.12 - 0.24 * i, 0.175, 0.503), {
          turn: [shoePitch, 0, 0],
          contact: true,
        }),
        ...wrap(s, s + "End", s + "Rail"),
      ]),
      face({ jawOpen: arc([0, 0.04], [0.45, 0.32], [1, 0.04]), browDownRight: 0.49 }),
    ],
  },
  {
    id: "pump",
    name: "Two pump strokes",
    description:
      "Push a plunger down twice, flexing the knees and straightening both elbows under load.",
    expected: [
      "Pelvis and handle descend together.",
      "Both hands maintain their spacing on the crossbar.",
    ],
    duration: 3.4,
    seed: 645,
    props: [
      prop("base", "box", [0.319, 0.044, 0.175], paint.ink, world(0, 0.022, 0.311)),
      prop("barrel", "cylinder", [0.089, 0.726, 0.089], paint.sea, world(0, 0.404, 0.311)),
      prop("grip", "box", [0.22, 0.023, 0.023], paint.coral, world(0, stroke, 0.311)),
      ...sleeves("grip", 0.159, paint.ink),
      prop("rod", "cylinder", [0.034, 0.415, 0.034], paint.steel, local("grip", 0, -0.211, 0)),
    ],
    tracks: [
      {
        kind: "root",
        id: "compress",
        move: [
          0,
          arc([0, -0.04], [0.27, -0.184], [0.52, -0.04], [0.77, -0.184], [1, -0.04]),
          -0.041,
        ],
      },
      {
        kind: "pose",
        id: "lean",
        rotations: { spine: [arc([0, 0.14], [0.54, 0.42], [1, 0.14]), 0, 0] },
        repeat: 2,
      },
      ...(["left", "right"] as const).flatMap((s, i) => [
        reach(s + "Footing", s + "Foot", world(0.157 - 0.314 * i, 0.076, 0), { contact: true }),
        ...wrap(s, s + "Pressure", s + "Rail"),
      ]),
      gaze(world(0, 0.97, 0.45), { head: 0.61 }),
    ],
  },
]);
