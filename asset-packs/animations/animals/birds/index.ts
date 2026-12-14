import { grounded } from "../balance";
import type { MotionTrack, MotionVec as V } from "@scenurgy/asset-sdk";
import { add, clamp, inverse, multiply, sub } from "../../kinematics/geometry";
import { solveLinks } from "../../kinematics/links";
import { integral } from "../../synthesis/signals";
import { example, scan, wink, type Locomotion, type Stride } from "../score";
/** @param amplitude - Radians at the shoulder. @param repeats - Wing beats
 * in the take. Mirror about X; distal primaries lag the wrist in the upstroke.
 * A quarter-radian phase lag at each station prevents a cardboard hinge. */
export function wingBeat(amplitude: number, repeats: number): MotionTrack[] {
  return ([-1, 1] as const).flatMap((s) => {
    const side = s === 1 ? "left" : "right";
    const wave = (id: string, angle: number, phase: number, sweep: number): MotionTrack => ({
      kind: "cycle",
      joint: side + id,
      id: side + id,
      repeat: repeats,
      phase,
      amplitude: [0, sweep * s, s * angle * amplitude],
    });
    return [
      wave("Wing", 1, 0, 0.12),
      wave("Wrist", 0.43, -0.61, 0.17),
      wave("Fan", 0.37, -1.19, 0.11),
    ];
  });
}
const fold: MotionTrack = {
  kind: "pose",
  id: "fold",
  rotations: {
    leftWing: [0, 1.11, -0.27],
    leftWrist: [0, 0.43, 0],
    rightWing: [0, -1.11, 0.27],
    rightWrist: [0, -0.43, 0],
  },
};
const glide: MotionTrack = {
  kind: "pose",
  id: "tuck",
  rotations: {
    leftLeg: [1.14, 0, 0],
    rightLeg: [1.14, 0, 0],
    leftFoot: [0.61, 0, 0],
    rightFoot: [0.61, 0, 0],
    head: [0.15, 0, 0],
  },
};
/** Alternate supporting feet. Positive Z defines walking direction. Bend
 * the visible ankle backward, never treat it as a forward human knee. */
const wade: Stride = (rig, t, a, period) => {
  const rate = a.scalar("cadence", t.cadence, 1 / period),
    cycles = integral(rate, period),
    speed = a.scalar("speed", t.speed, 0.48),
    lift = a.scalar("lift", t.lift, 0.17),
    stance = a.scalar("stance", t.stance, 0.6);
  if (t.swing !== undefined) throw Error("Avian gait uses alternating steps");
  function at(name: string) {
    const j = rig.joints.find((j) => j.id === name);
    if (!j) throw Error("Missing bird joint " + name);
    return j.at;
  }
  const legs = ["left", "right"].map((side, i) => {
    const a = at(side + "Leg"),
      b = at(side + "Hock"),
      c = at(side + "Foot");
    return { side, i, a, c, links: { upper: sub(b, a), lower: sub(c, b), flex: 2.62 } };
  });
  return (pose, u, w) => {
    for (const { side, i, a, c, links } of legs) {
      const f = (cycles(u) + i * 0.5) % 1,
        duty = stance(u),
        v = clamp((f - duty) / (1 - duty));
      const path: V = [
        0,
        a[1] * lift(u) * Math.sin(Math.PI * v) ** 2,
        ((a[1] * speed(u)) / rate(u)) *
          (duty / 2 - f + v - Math.sin(2 * Math.PI * v) / (2 * Math.PI)),
      ];
      const { rotation, hinge, residual } = solveLinks(links, add(sub(c, a), path), [0, 0, -1]);
      pose.turn(side + "Leg", rotation, w, false);
      pose.turn(side + "Hock", hinge, w, false);
      pose.turn(side + "Foot", inverse(multiply(rotation, hinge)), w, false);
      if (f <= duty) pose.support.set(side + "Foot", [0, -c[1], 0]);
      if (residual > 0.001)
        pose.diagnostics.push({
          code: "strideLimit",
          message: side + " leg at limit",
          error: residual,
          track: t.id,
        });
    }
  };
};
const air: MotionTrack = { kind: "root", id: "air", move: [0, 0.78, 0], relative: true };
export const birdFlight: Locomotion = {
  id: "animations:avian",
  name: "Wings & talons",
  required: ["leftWing", "rightWing", "leftFan", "rightFan", "leftLeg", "rightFoot", "head"],
  stride: grounded(false),
  registeredStride: wade,
  presets: [
    example(
      "flap",
      "Powered flight",
      1.6,
      "Paired downstrokes, trailing primaries, feet tucked.",
      air,
      glide,
      ...wingBeat(0.82, 3),
    ),
    example(
      "glide",
      "Banking glide",
      2.8,
      "Roll, hold and recover while watching the horizon.",
      air,
      glide,
      { kind: "cycle", id: "bank", joint: "root", amplitude: [0.05, 0, 0.42] },
      scan,
      ...wingBeat(0.071, 1),
    ),
    example(
      "walk",
      "Wade",
      2,
      "Fold wings, shift weight, alternate feet.",
      fold,
      { kind: "gait", id: "walk", cadence: 1 },
      { kind: "cycle", id: "nod", joint: "neck", repeat: 4, amplitude: [0.18, 0, 0] },
      wink,
    ),
    example(
      "takeoff",
      "Launch",
      2.1,
      "Unfold, gain height and retract talons.",
      { ...fold, duration: 0.53, fadeOut: 0.42 },
      { ...glide, start: 0.31, duration: 1.79, fadeIn: 0.59 },
      {
        kind: "root",
        id: "rise",
        move: [
          0,
          {
            keys: [
              [0, 0],
              [0.14, 0],
              [1, 1.48],
            ],
          },
          {
            keys: [
              [0, 0],
              [1, 0.88],
            ],
          },
        ],
        relative: true,
      },
      ...wingBeat(0.86, 4).map((t) => ({ ...t, fadeIn: 0.52 })),
    ),
    example(
      "peck",
      "Peck & look",
      1.6,
      "Fold, dip the neck, open the bill and recover.",
      fold,
      {
        kind: "pose",
        id: "peck",
        start: 0.1,
        duration: 0.94,
        fadeIn: 0.35,
        fadeOut: 0.55,
        rotations: { neck: [1.18, 0, 0], head: [0.36, 0, 0] },
      },
      {
        kind: "face",
        id: "bill",
        start: 0.28,
        duration: 0.46,
        fadeIn: 0.2,
        fadeOut: 0.2,
        channels: { jawOpen: 0.86, tongueOut: 0.33 },
      },
      wink,
    ),
  ],
};
