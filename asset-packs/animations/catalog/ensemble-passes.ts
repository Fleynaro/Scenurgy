import type { MotionSide, MotionTrack } from "@scenurgy/asset-sdk";
import {
  actor,
  arc,
  face,
  fit,
  forward,
  gaze,
  grip,
  group,
  paint,
  prop,
  reach,
  world,
} from "./authoring";
import { accent, carriage, stagger, travel } from "./duet-staging";
import { curve, ease, fan, jump, performer } from "./ensemble-staging";
import { sides } from "./stunt-tracks";

/** @param name - Preview and landmark ID.
 * @param duration - Seconds for a complete shot.
 * @param distance - Player separation, metres.
 * @param release - Phase of the last touch by the thrower.
 * @param catchAt - Phase of the first touch by the receiver.
 * @param level - Centre height at both contacts, metres.
 * @param lane - Signed X of the throw from the first player's viewpoint.
 * @param radius - Ball radius in reference metres.
 * @param color - Ball finish.
 * @param bounce - Optional phase when the centre comes within one radius of the floor.
 * @param reverse - Throw from the far mark, turning the preview path back towards the lead.
 * @returns Independent tracks and the one visible flight. Direction reversal
 * reflects both horizontal coordinates, since the catcher faces back down Z.
 * A moving player is free to keep the same wrist path and change their base. */
function pass(
  name: string,
  duration: number,
  distance: number,
  release: number,
  catchAt: number,
  level: number,
  lane: number,
  radius: number,
  color: string,
  bounce?: number,
  reverse = false,
) {
  const span = catchAt - release;
  const depth = 0.55;
  const velocity = (distance - 2 * depth) / span;
  // Outside flight use a short quadratic stroke with the same endpoint
  // speed as the ball. The two hands can then follow through independently.
  const stroke = 0.42 / velocity;
  const pull = (dt: number) => 0.21 * (1 - (1 - Math.min(1, dt / stroke)) ** 2);
  const z = (t: number) =>
    t < release
      ? depth - pull(release - t)
      : t > catchAt
        ? distance - depth + pull(t - catchAt)
        : depth + (t - release) * velocity;
  const y = (t: number) => {
    if (t < release) return level - 0.25 * (1 - ease(t, release - 0.16, release));
    if (t > catchAt)
      return level - 0.21 * ease(t, catchAt, catchAt + 0.11) + 0.09 * ease(t, catchAt + 0.11, 1);
    // A free segment rises gT²u(1-u)/2 above the secant between the pins.
    // Split only at an authored floor impact, with a shorter outbound arc.
    const start = bounce !== undefined && t > bounce ? bounce : release;
    const end = bounce !== undefined && t <= bounce ? bounce : catchAt;
    const phase = (t - start) / (end - start);
    return (
      (start === release ? level : radius) * (1 - phase) +
      (end === catchAt ? level : radius) * phase +
      4.905 * duration ** 2 * (t - start) * (end - t)
    );
  };
  /** @param side - Anatomical hand.
   * @param facing - +1 for the sender and −1 for the receiver.
   * @param offset - Lateral wrist clearance from ball centre in reference metres.
   * @returns A wrist that cradles the ball only before release or after impact.
   * The hand's local −Y points forward so its pad lies ahead of the pivot. */
  function hand(side: MotionSide, facing: 1 | -1, offset: number): MotionTrack[] {
    const s = side === "left" ? 1 : -1;
    const beat = facing === 1 ? release : catchAt;
    const free = (t: number) => ease(facing * (t - beat), 0, 0.17);
    const depthAt = (t: number) =>
      facing === 1 ? z(Math.min(t, release)) : distance - z(Math.max(t, catchAt));
    return [
      reach(
        side + "Catch",
        side + "Hand",
        fit(
          world(
            curve((t) => lane * facing + s * offset + s * 0.13 * free(t)),
            curve(
              (t) => y(facing === 1 ? Math.min(t, release) : Math.max(t, catchAt)) - 0.18 * free(t),
            ),
            curve((t) => depthAt(t) - 0.054 - 0.17 * free(t)),
          ),
        ),
        { turn: forward },
      ),
      grip(
        side,
        curve((t) => 0.31 - 0.26 * free(t)),
        { spread: 0.46 },
      ),
    ];
  }
  return {
    ball: prop(
      name,
      "sphere",
      [2 * radius, 2 * radius, 2 * radius],
      color,
      fit(
        world(
          reverse ? -lane : lane,
          curve(y),
          curve((t) => (reverse ? distance - z(t) : z(t))),
        ),
      ),
    ),
    hand,
    aim: (facing: 1 | -1) =>
      gaze(
        fit(
          world(
            lane * facing,
            curve(y),
            curve((t) => (facing === 1 ? z(t) : distance - z(t))),
          ),
        ),
      ),
  };
}

/** @param beat - Phase of maximum extension.
 * @param depth - Compression in reference metres.
 * @param facing - Sign of the stagger. Reverse for catching on the rear foot.
 * @returns Staggered lower body with weight shift, shoulder twist and exertion. */
function load(beat: number, depth: number, facing: number): MotionTrack[] {
  const low = beat - 0.115 * facing;
  return [
    ...stagger(0.167, 0.19 * facing),
    travel([
      accent(beat - 0.2, beat, beat + 0.2, 0, 0.045 * facing),
      arc([low - 0.13, -0.083], [low, -depth], [low + 0.125, -0.095]),
      accent(beat - 0.18, beat, beat + 0.18, -0.04, 0.085),
    ]),
    carriage({
      spine: [
        accent(low - 0.11, low, low + 0.14, 0.091, 0.31),
        accent(beat - 0.14, beat, beat + 0.17, 0, 0.16 * facing),
        0,
      ],
    }),
    face({ browDownRight: 0.57, jawOpen: accent(beat - 0.13, beat, beat + 0.17, 0.04, 0.39) }),
  ];
}

const low = pass("ball", 2.6, 3.6, 0.29, 0.69, 1.08, 0, 0.098, paint.coral, 0.5);
const high = pass("ball", 2.8, 4.1, 0.33, 0.67, 1.48, 0, 0.09, paint.amber);
const red = pass("red", 3, 3.4, 0.29, 0.57, 1.33, 0.19, 0.06, paint.coral);
const blue = pass("blue", 3, 3.4, 0.41, 0.65, 1.23, 0.19, 0.06, paint.sea, undefined, true);

export const passes = group("Ensemble", [
  {
    id: "ensemble-bounce",
    name: "One bounce to the low pocket",
    description:
      "A player drives the ball towards the floor. The receiver reaches out and sinks as the rebound arrives.",
    expected: [
      "The ball changes vertical direction at floor level.",
      "The second pair of hands keeps the rebound through the squat.",
    ],
    duration: 2.6,
    seed: 4153,
    events: [
      { id: "release", time: 0.754 },
      { id: "floor", time: 1.3 },
      { id: "receive", time: 1.794 },
    ],
    tracks: [
      ...load(0.29, 0.27, 1),
      ...sides.flatMap(([side]) => low.hand(side, 1, 0.118)),
      low.aim(1),
    ],
    props: [
      low.ball,
      performer(
        "receiver",
        2.6,
        [0, 3.6, Math.PI],
        [
          ...load(0.69, 0.345, -1),
          ...sides.flatMap(([side]) => low.hand(side, -1, 0.118)),
          low.aim(-1),
        ],
      ),
    ],
  },
  {
    id: "ensemble-lob",
    name: "Over the middle jumper",
    description:
      "The first player lifts a high pass. A third player springs up in the gap and just misses it.",
    expected: [
      "The ball clears the jumping player's outstretched hand.",
      "The far player gathers the descending ball.",
    ],
    duration: 2.8,
    seed: 4154,
    events: [
      { id: "release", time: 0.924 },
      { id: "clear", time: 1.4 },
      { id: "receive", time: 1.876 },
    ],
    tracks: [
      ...load(0.33, 0.183, 1),
      ...sides.flatMap(([side]) => high.hand(side, 1, 0.11)),
      high.aim(1),
    ],
    props: [
      high.ball,
      performer(
        "receiver",
        2.8,
        [0, 4.1, Math.PI],
        [
          ...load(0.67, 0.186, -1),
          ...sides.flatMap(([side]) => high.hand(side, -1, 0.11)),
          high.aim(-1),
        ],
      ),
      performer(
        "jumper",
        2.8,
        [-0.42, 2.05, 0],
        [
          ...jump(2.8, 0.5, 0.56, 0.17, 0.114),
          fan(0.53, 1),
          reach(
            "tip",
            "leftHand",
            fit(
              actor(
                accent(0.32, 0.5, 0.77, 0.34, 0.419),
                accent(0.32, 0.5, 0.77, 1.11, 1.904),
                accent(0.32, 0.5, 0.77, 0.316, 0.085),
              ),
            ),
            {
              turn: [accent(0.32, 0.5, 0.77, -1.083, -3.08), 0, 0],
              pole: [0.87, -1, -0.46],
            },
          ),
          carriage({ head: [accent(0.3, 0.5, 0.71, 0, -0.56), 0.44, 0] }),
          grip("left", 0.073, { spread: 0.71 }),
        ],
      ),
    ],
  },
  {
    id: "ensemble-exchange",
    name: "Two balls in opposite lanes",
    description:
      "The red throw draws a blue reply before either player catches. Both players finish with the other colour.",
    expected: [
      "The balls pass one another in the air.",
      "The players change from throwing with the left hand to catching with the right.",
    ],
    duration: 3,
    seed: 4155,
    events: [
      { id: "send", time: 0.87 },
      { id: "reply", time: 1.23 },
      { id: "gather", time: 1.95 },
    ],
    tracks: [
      ...load(0.29, 0.17, 1),
      ...red.hand("left", 1, 0.078),
      ...blue.hand("right", -1, 0.078),
      red.aim(1),
    ],
    props: [
      red.ball,
      blue.ball,
      performer(
        "receiver",
        3,
        [0, 3.4, Math.PI],
        [
          ...load(0.41, 0.161, 1),
          ...red.hand("right", -1, 0.078),
          ...blue.hand("left", 1, 0.078),
          blue.aim(1),
        ],
      ),
    ],
  },
]);
