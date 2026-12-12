import type { MotionProp, MotionTarget, MotionTrack } from "@scenurgy/asset-sdk";
import {
  actor,
  arc,
  face,
  fit,
  forward,
  gaze,
  grip,
  group,
  local,
  paint,
  prop,
  reach,
  sleeves,
  world,
  wrap,
} from "./authoring";
import { accent, carriage, stagger, travel } from "./duet-staging";
import { curve, performer } from "./ensemble-staging";
import { body, sides } from "./stunt-tracks";

/** @param id - Stable preview name.
 * @param a - First endpoint in a named frame.
 * @param b - Other endpoint, independently transformed.
 * @param diameter - Tube diameter in metres.
 * @param color - Material swatch.
 * @returns A link stretched between the two moving centres by the viewer. */
function link(
  id: string,
  a: MotionTarget,
  b: MotionTarget,
  diameter: number,
  color: string,
): MotionProp {
  return { ...prop(id, "cylinder", [diameter, 1, diameter], color, a), end: b };
}

// The pivot is halfway between the players at Z=1.21. The two end
// stations lie 0.82 m from it and always have opposite vertical velocity.
const angle = (t: number) => 0.436 * Math.sin(4 * Math.PI * t);
const level = (t: number, s: number) => 1.16 + s * 0.82 * Math.sin(angle(t));
const station = (t: number) => 1.21 - 0.82 * Math.cos(angle(t));
/** @param s - Positive for the end closest to the lead.
 * @param x - Position along the crossbar in reference metres.
 * @returns A mark fixed to one end in the common stage frame. */
function crossbar(s: number, x: number) {
  return fit(
    world(
      x,
      curve((t) => level(t, s)),
      curve((t) => 1.21 + s * (station(t) - 1.21)),
    ),
  );
}

/** @param s - Sign of this end of the beam.
 * @returns A worker leaning into the downstroke, palms above the crossbar.
 * The wrist lies 38.5 mm above and 45.5 mm behind the axis, as in wrap. */
function pump(s: 1 | -1): MotionTrack[] {
  const pressure = (t: number) => (1 - s * Math.sin(4 * Math.PI * t)) / 2;
  return [
    ...stagger(0.18, 0.15 * s),
    travel([0, curve((t) => -0.068 - 0.245 * pressure(t)), curve((t) => 0.09 * pressure(t))]),
    carriage({ spine: [curve((t) => 0.058 + 0.215 * pressure(t)), 0, 0] }),
    ...sides.flatMap(([side, u]) => [
      reach(
        side + "Bar",
        side + "Hand",
        fit(
          world(
            0.197 * u,
            curve((t) => level(t, s) + 0.0385),
            curve((t) => station(t) - 0.0455),
          ),
        ),
        { turn: [-Math.PI / 2, 0, (u * Math.PI) / 2], contact: true },
      ),
      grip(side, 0.8, { fingers: { Thumb: 0.24 } }),
    ]),
    gaze(
      fit(
        world(
          0,
          curve((t) => level(t, s)),
          0.68,
        ),
      ),
    ),
    face({ jawOpen: curve((t) => 0.34 * pressure(t)), mouthPressLeft: 0.4 }),
  ];
}

// The inside wrists share one route with a 390 mm gap between rail axes.
// Both players' footfalls are independent of their carried frame.
const carryHeight = arc(
  [0, 0.891],
  [0.19, 1.088],
  [0.38, 1.031],
  [0.61, 1.086],
  [0.79, 1.03],
  [1, 0.887],
);
/** @param s - +1 for the left-hand grip, −1 for the right-hand grip.
 * @returns A loaded gait, stabilising outer arm and inside grip. */
function porter(s: 1 | -1): MotionTrack[] {
  const side = s === 1 ? "left" : "right";
  return [
    {
      kind: "gait",
      id: "haul",
      speed: arc([0, 0.13], [0.22, 1.29], [0.66, 1.48], [1, 0.1]),
      cadence: 2.42,
      lift: 0.121,
      load: arc([0, 1], [0.2, 0.48], [0.73, 0.53], [1, 1]),
      swing: 0.58,
    },
    carriage({
      spine: [0.124, 0.094 * s, -0.087 * s],
      neck: [0, accent(0.04, 0.17, 0.44, 0, 0.38 * s), 0],
    }),
    reach("carry", side + "Hand", fit(actor(0.4385 * s, carryHeight, 0.1395)), {
      turn: forward,
      contact: true,
    }),
    grip(side, 0.79, { fingers: { Thumb: 0.22 } }),
    face({ browDownLeft: 0.56, jawOpen: 0.31 }),
  ];
}

/** @param delay - Lag in fractions of one complete two-stroke cycle.
 * @returns A seated performance and local paddle. Mirrored blade offsets
 * track the rigid shaft. The driving phase moves the low end rearward,
 * then the opposite blade enters at the far reach. Equipment stays in
 * metres while wrist clearance and seated height follow body dimensions. */
function paddle(delay: number) {
  const cycle = (t: number) => 4 * Math.PI * t - 2 * Math.PI * delay;
  const tilt = curve((t) => 0.79 * Math.sin(cycle(t)));
  const depth = curve((t) => 0.379 + 0.088 * Math.sin(2 * cycle(t)));
  const props = [
    prop("seat", "box", [0.441, 0.269, 0.32], paint.ink, fit(world(0, 0.241, 0))),
    prop("shaft", "box", [1.58, 0.026, 0.026], paint.wood, fit(world(0, 1.028, depth)), [
      0,
      0,
      tilt,
    ]),
    ...sleeves("shaft", 0.225, paint.teal),
    ...sides.map(([side, s]) =>
      prop(
        side + "Blade",
        "box",
        [0.392, 0.129, 0.044],
        paint.amber,
        local("shaft", 0.947 * s, 0, 0),
      ),
    ),
  ];
  const tracks = [
    body([0, -0.448, 0]),
    ...sides.flatMap(([side, s]) => [
      reach(side + "Brace", side + "Foot", fit(world(0.114 * s, 0.167, 0.57)), {
        turn: [-0.69, 0, 0],
        contact: true,
      }),
      ...wrap(side, side + "Grip", side + "Rail"),
    ]),
    carriage({
      spine: [
        curve((t) => 0.11 - 0.09 * Math.sin(2 * cycle(t))),
        curve((t) => 0.294 * Math.cos(cycle(t))),
        curve((t) => 0.156 * Math.sin(cycle(t))),
      ],
      neck: [-0.062, curve((t) => -0.187 * Math.cos(cycle(t))), 0],
    }),
    face({ mouthPressLeft: 0.48, browDownRight: 0.39 }),
  ];
  return { props, tracks };
}
const bow = paddle(0),
  stern = paddle(0.067);

export const teamwork = group("Ensemble", [
  {
    id: "ensemble-pump",
    name: "Working the walking beam",
    description:
      "Two workers trade the downstroke of a long pivoting beam. Each drops into a squat as the other rises.",
    duration: 3.8,
    seed: 4181,
    events: [
      { id: "first", time: 0.475 },
      { id: "reverse", time: 1.425 },
    ],
    expected: [
      "The two ends rock around a fixed midpoint.",
      "Both sets of hands follow the crossbars on the return stroke.",
    ],
    tracks: pump(1),
    props: [
      link("beam", crossbar(1, 0), crossbar(-1, 0), 0.065, paint.wood),
      link("stand", fit(world(0, 0, 1.21)), fit(world(0, 1.16, 1.21)), 0.112, paint.steel),
      ...[1, -1].map((s, i) =>
        link("handle" + String(i), crossbar(s, -0.29), crossbar(s, 0.29), 0.031, paint.teal),
      ),
      performer("far", 3.8, [0, 2.42, Math.PI], pump(-1)),
    ],
  },
  {
    id: "ensemble-litter",
    name: "Lifeguards on the move",
    description:
      "Two carriers raise an empty rescue litter by its side grips, hurry forward and ease it back down together.",
    duration: 3.22,
    seed: 4182,
    events: [
      { id: "up", time: 0.6118 },
      { id: "lower", time: 2.5438 },
    ],
    expected: [
      "The litter stays between the carriers.",
      "The two grips lower together as the stride shortens.",
    ],
    tracks: porter(1),
    props: [
      prop(
        "canvas",
        "box",
        [0.367, 0.056, 1.41],
        paint.coral,
        fit(local("leftGrip", 0.195, -0.093, 0)),
      ),
      ...sides.map(([id, s]) =>
        prop(
          id + "Grip",
          "cylinder",
          [0.031, 0.19, 0.031],
          paint.teal,
          fit(actor(0.595 - 0.195 * s, carryHeight, 0.185)),
        ),
      ),
      ...sides.map(([id]) =>
        link(
          id + "Side",
          fit(local(id + "Grip", 0, -0.093, -0.87)),
          fit(local(id + "Grip", 0, -0.093, 0.87)),
          0.031,
          paint.ink,
        ),
      ),
      performer("porter", 3.22, [1.19, 0, 0], porter(-1)),
    ],
  },
  {
    id: "ensemble-kayak",
    name: "Tandem double blades",
    description:
      "The bow paddler sets the pace. The stern follows a fraction later as the blades change sides twice.",
    duration: 4,
    seed: 4183,
    events: [
      { id: "first", time: 0.5 },
      { id: "change", time: 1.5 },
      { id: "repeat", time: 2.5 },
    ],
    expected: [
      "The two shafts reverse tilt with a slight delay.",
      "Both paddlers stay braced as their shoulders twist.",
    ],
    tracks: bow.tracks,
    props: [
      ...bow.props,
      prop("hull", "box", [0.61, 0.117, 3.07], paint.teal, fit(world(0, 0.066, -0.44))),
      performer("stern", 4, [0, -1.41, 0], stern.tracks, stern.props),
    ],
  },
]);
