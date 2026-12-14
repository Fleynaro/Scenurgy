import type {
  MotionProp,
  MotionRequest,
  MotionTarget,
  MotionTrack,
  MotionVec,
} from "@scenurgy/asset-sdk";
import {
  actor,
  arc,
  face,
  fit,
  flow,
  gaze,
  grip,
  local,
  paint,
  prop,
  reach,
  world,
  wrap,
} from "./authoring";
import { carriage, stagger, travel } from "./duet-staging";
import { flare, phrase, type Key } from "./phrases";

/** @param cues - [time in seconds, visible accent size], in ascending order.
 * @param duration - Local scene clock, seconds.
 * @param position - Stage, joint or prop frame for the light.
 * @param side - Signed lateral bias in [-1,1].
 * @returns Coordinated annotations, light, eyes and delayed torso response.
 * A glint can precede the first large movement by several frames. Emission
 * is a continuous value on a prop, never an event replayed on a seek. */
export function accents(
  cues: readonly Key<number>[],
  duration: number,
  position: MotionTarget,
  side: number,
) {
  const events = cues.map(([time], i) => ({ id: "cue" + String(i), time }));
  const props: MotionProp[] = [],
    tracks: MotionTrack[] = [];
  for (const [i, [time, scale]] of cues.entries()) {
    const sync = "cue" + String(i);
    // The axes share a brightness envelope but have different extents.
    // Two intersecting ellipsoids keep the pulse visible in profile.
    props.push(
      flare(sync + ".halo", position, time / duration, duration, [
        0.17 * scale,
        0.12 * scale,
        0.23 * scale,
      ]),
      flare(sync + ".ray", position, time / duration, duration, [
        0.05 * scale,
        0.27 * scale,
        0.055 * scale,
      ]),
    );
    // Eyelids close over about two film frames. The short impulse starts
    // in the chest, followed by a smaller opposing rotation at the neck.
    const blink = arc([0, 0], [0.32, 0.96], [0.5, 0.87], [1, 0]);
    tracks.push(
      face(
        {
          eyeBlinkLeft: blink,
          eyeBlinkRight: blink,
          jawOpen: arc([0, 0], [0.65, 0.24 * scale], [1, 0]),
        },
        {
          id: sync + ".flinch",
          sync,
          start: 0.024,
          duration: 0.245,
          fadeIn: 0.04,
          fadeOut: 0.047,
          priority: 3,
        },
      ),
      {
        id: sync + ".chest",
        kind: "impulse",
        sync,
        joint: "chest",
        start: 0.025,
        duration: 0.62,
        frequency: 2.35,
        damping: 6.2,
        amplitude: [-0.16 * scale, 0.064 * side * scale, 0.052 * side * scale],
      },
      {
        id: sync + ".neck",
        kind: "impulse",
        sync,
        joint: "neck",
        start: 0.085,
        duration: 0.57,
        frequency: 2.85,
        damping: 7.5,
        amplitude: [0.114 * scale, -0.045 * side * scale, 0],
      },
    );
  }
  return { events, props, tracks };
}

/** One arbitrary kinematic control mark before secondary accents. */
export interface CuePose {
  /** Origin of the shared frame relative to the moving actor, reference metres. */
  centre: MotionVec;
  /** XYZ orientation in radians. */
  turn: MotionVec;
  /** Weight transfer along the rehearsal floor, reference metres. */
  hips: MotionVec;
}

/** @param mark - Carry pose at a light cue.
 * @param gain - Artistic exaggeration, dimensionless.
 * @param seconds - Time of the cue in seconds.
 * @returns A sharp departure and smaller overshoot, followed by recovery.
 * Physical simulation is outside a score. The 95 ms peak and 300 ms
 * return stay independent of take length and display frame rate. */
export function bounce(mark: CuePose, gain: number, seconds: number): Key<CuePose>[] {
  const {
    centre: [x, y, z],
    turn: [a, b, c],
    hips: [l, h, d],
  } = mark;
  const offset = (k: number): CuePose => ({
    centre: [x, y + k * 0.056, z - k * 0.073],
    turn: [a - k * 0.31, b, c + k * 0.064],
    hips: [l, h - k * 0.031, d - k * 0.052],
  });
  return [
    [seconds, mark],
    [seconds + 0.095, offset(gain)],
    [seconds + 0.3, offset(-gain * 0.16)],
    [seconds + 0.47, mark],
  ];
}

/** @param duration - Seconds.
 * @param seed - Independent performance seed.
 * @param marks - Whole body and prop motion keyed in seconds.
 * @param cues - Ordered time/size pairs, in seconds.
 * @param object - Arbitrary proxy pieces, optional extra constraints and
 * a local light source. The first rail is always the same driver.
 * @returns An independently editable take. The same timing machinery can
 * animate a stage prop, a handheld lamp or a ceremonial procession. */
export function carry(
  duration: number,
  seed: number,
  marks: readonly Key<CuePose>[],
  cues: readonly Key<number>[],
  object: { props: readonly MotionProp[]; tracks: readonly MotionTrack[]; light: MotionTarget },
): MotionRequest {
  const { value, path } = phrase(marks.map(([t, m]) => [t / duration, m] as const));
  const fx = accents(cues, duration, object.light, -1);
  return {
    version: 1,
    duration,
    seed,
    events: fx.events,
    props: [
      prop(
        "rail",
        "cylinder",
        [0.031, 0.138, 0.031],
        paint.ink,
        fit(actor(...path((m) => m.centre))),
        path((m) => m.turn),
      ),
      ...object.props,
      ...fx.props,
    ],
    tracks: [
      ...stagger(0.168, 0.187),
      travel(path((m) => m.hips)),
      carriage({
        spine: path((m) => [0.08 + m.hips[2] * 0.68, 0.12 + m.turn[1] * 0.45, -m.hips[0] * 0.94]),
      }),
      ...wrap("right", "fixedGrip", "rail"),
      ...object.tracks,
      gaze(
        fit(
          world(
            value((m) => 2 * m.turn[1]),
            value((m) => 1.5 + m.hips[1]),
            2,
          ),
        ),
      ),
      face({ browDownLeft: 0.31, browDownRight: 0.51, mouthPressRight: 0.47 }),
      ...fx.tracks,
    ],
  };
}

/** Flat, bright rehearsal silhouettes. The only functional interfaces are
 * a moving frame and the luminous attachment. No simulation components. */
export const shortProp = {
  props: [prop("colour", "box", [0.065, 0.079, 0.242], paint.sea, local("rail", 0, 0.085, 0.071))],
  light: local("colour", 0, 0, 0.163),
  tracks: [
    reach(
      "free",
      "leftHand",
      fit(actor(0.318, flow([0, 1.045], [0.33, 1.27], [0.61, 1.11], [1, 0.94]), 0.245)),
      { turn: [-1.7, 0.82, 0.03] },
    ),
    grip("left", 0.42),
  ],
};

/** A second local anchor shares the first control's orientation and
 * movement. Rotating the parent changes both hands without a second path. */
export const longProp = {
  props: [
    prop("colour", "box", [0.086, 0.09, 0.605], paint.teal, local("rail", 0, 0.088, 0.158)),
    prop("support", "cylinder", [0.031, 0.14, 0.031], paint.ink, local("rail", 0, 0, 0.207)),
  ],
  light: local("colour", 0, 0, 0.367),
  tracks: wrap("left", "secondGrip", "support"),
};
