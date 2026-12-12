import type { MotionProp, MotionRequest, MotionTrack, MotionVec } from "@scenurgy/asset-sdk";
import { face, fit, gaze, local, paint, prop, world, wrap } from "./authoring";
import { carriage, stagger, travel } from "./duet-staging";
import { flare, phrase, type Key } from "./phrases";

/** One local state for a performer. The ground mark faces +Z. */
interface Mark {
  /** Moving control centre in reference metres. */
  at: MotionVec;
  /** Radians about local X. The stage ribbon extends along local +Y. */
  pitch: number;
  /** Signed travel toward the other performer, in reference metres. */
  advance: number;
  /** Vertical compression in reference metres, positive down. */
  sink: number;
  /** Signed trunk twist about +Y, radians. */
  twist: number;
}

/** Independent right-handed marks, optionally sharing one world landmark. */
export type PairMark = readonly [Mark, Mark, ...([] | [meeting: MotionVec])];

/** @param at - Handle centre, XYZ reference metres.
 * @param pitch - Local X angle in radians.
 * @param advance - Transfer along stage +Z in metres.
 * @param sink - Knee compression in metres.
 * @param twist - Local torso yaw, radians.
 * @returns A reusable asymmetric pose, independent of the partner. */
export const pose = (
  at: MotionVec,
  pitch: number,
  advance: number,
  sink: number,
  twist: number,
): Mark => ({ at, pitch, advance, sink, twist });

/** Separation of two facing origins at 1.76 m. The half distance is the
 * common stage plane, not the location of either actor's moving pelvis. */
const depth = 1.72;

/** @param height - World meeting height in rehearsal metres.
 * @param offset - Signed depth relative to the midplane in metres.
 * @param a - First ribbon pitch, radians.
 * @param b - Second ribbon pitch, radians.
 * @param lead - Signed weight bias between the two actors.
 * @returns Two control points whose extended lines pass the meeting
 * point on opposite sides. Project a 0.54 m lever onto local YZ, then
 * subtract it from the common mark expressed in each actor's axes. The
 * 15 mm lateral offsets keep the coloured faces adjacent at the cross. */
export function meet(height: number, offset: number, a: number, b: number, lead: number): PairMark {
  const point = (angle: number, s: number) => {
    const y = height - 0.54 * Math.cos(angle);
    return pose(
      [-0.015, y, depth / 2 + s * offset - 0.54 * Math.sin(angle)],
      angle,
      0.076 + s * lead,
      0.09 + Math.max(0, 1.2 - y) * 0.53 - s * lead * 0.22,
      0.16 + s * lead,
    );
  };
  return [point(a, 1), point(b, -1), [0, height, depth / 2 + offset]];
}

/** @param marks - Independent, time-ordered controls in one performer's stage.
 * @param tint - Individual costume accent for the visual prop.
 * @returns Whole-body weight, reaction and orientation with a rigid proxy.
 * The handle drives the wrist. All child shapes ride that same solved
 * frame, so a delivery to a new position does not stretch the silhouette. */
function role(marks: readonly Key<Mark>[], tint: string) {
  const { value, path } = phrase(marks);
  const props: MotionProp[] = [
    prop("rail", "cylinder", [0.031, 0.205, 0.031], paint.ink, fit(world(...path((m) => m.at))), [
      value((m) => m.pitch),
      0,
      0,
    ]),
    prop("crosspiece", "box", [0.2, 0.027, 0.045], paint.amber, local("rail", 0, 0.104, 0)),
    prop("ribbon", "box", [0.03, 0.72, 0.041], tint, local("rail", 0, 0.475, 0)),
    prop("cap", "sphere", [0.053, 0.05, 0.053], paint.amber, local("rail", 0, -0.103, 0)),
  ];
  const tracks: MotionTrack[] = [
    ...stagger(0.166, -0.21),
    travel(path((m) => [m.twist * -0.16, -m.sink, m.advance])),
    carriage({
      spine: path((m) => [0.09 + m.advance * 0.68, m.twist, -m.twist * 0.32]),
      chest: path((m) => [m.sink * 0.23, m.twist * 0.38, 0]),
      leftUpperArm: path((m) => [m.advance * 2 - 0.22, -m.twist, 0.32 + 1.14 * m.sink]),
      leftForearm: [value((m) => -0.88 - 1.3 * m.twist), 0, 0],
    }),
    ...wrap("right", "follow", "rail"),
    gaze(
      fit(
        world(
          0,
          value((m) => 1.62 - 0.52 * m.sink),
          depth,
        ),
      ),
    ),
    face({
      browDownRight: value((m) => 0.46 + 0.95 * m.sink),
      jawOpen: value((m) => 0.075 + m.sink * 0.65),
      mouthPressLeft: 0.32,
    }),
    { id: "air", kind: "breath", rate: 25, depth: 0.52 },
  ];
  return { props, tracks };
}

/** @param duration - Shared take length in seconds.
 * @param seed - Draw seed, independent across the performers.
 * @param marks - One sequence in two frames, including optional crossings.
 * @returns Ordinary nested requests. Contacts are annotations in the
 * presentation layer. The score never dispatches simulation events. */
export function crossing(
  duration: number,
  seed: number,
  marks: readonly Key<PairMark>[],
): Omit<MotionRequest, "version"> {
  const first = role(
    marks.map(([u, [a]]) => [u, a]),
    paint.mint,
  );
  const second = role(
    marks.map(([u, [, b]]) => [u, b]),
    paint.coral,
  );
  const cues = marks.flatMap(([u, pair]) => (pair[2] ? [{ u, point: pair[2] }] : []));
  const events = cues.map(({ u }, i) => ({ id: "cross" + String(i), time: u * duration }));
  return {
    duration,
    seed,
    events,
    tracks: first.tracks,
    props: [
      ...first.props,
      ...cues.map(({ u, point }, i) =>
        flare("glint" + String(i), fit(world(...point)), u, duration, [0.085, 0.09, 0.09]),
      ),
      {
        ...prop("partner", "actor", [1, 1, 1], paint.sea, fit(world(0, 0, depth)), [0, Math.PI, 0]),
        actor: { version: 1, seed: seed + 1, duration, events, ...second },
      },
    ],
  };
}
