import { grounded } from "../balance";
import type { MotionTrack, MotionVec as V } from "@scenurgy/asset-sdk";
import { add, clamp, euler, inverse, multiply, scale, sub } from "../../kinematics/geometry";
import { solveLinks } from "../../kinematics/links";
import { integral } from "../../synthesis/signals";
import { type Locomotion, type Stride, example, scan, wink } from "../score";
/** Four stance clocks. A shoulder/hip, elbow/stifle, wrist/hock, and paw
 * or hoof form each chain. Solve the proximal links for the wrist and
 * cancel their net rotation there to keep the sole flat without stretching. */
export const fourFeet: Stride = (rig, t, a, period) => {
  const rate = a.scalar("cadence", t.cadence, 1 / period),
    phase = integral(rate, period);
  const speed = a.scalar("speed", t.speed, 0.59),
    stance = a.scalar("stance", t.stance, 0.61),
    lift = a.scalar("lift", t.lift, 0.12);
  // Phase between limbs on one side: 0 pace, 1/4 walk, 1/2 diagonal trot.
  const offset = a.scalar("swing", t.swing, 0.25);
  const legs = ["leftFore", "rightFore", "leftHind", "rightHind"].map((id) => {
    function at(suffix: string) {
      const j = rig.joints.find((j) => j.id === id + suffix);
      if (!j) throw Error("Missing limb " + id + suffix);
      return j.at;
    }
    const root = at(""),
      bend = at("Bend"),
      hock = at("Hock"),
      foot = at("Foot");
    const chain = { upper: sub(bend, root), lower: sub(hock, bend), flex: 2.74 };
    const pole = sub(bend, add(root, scale(sub(hock, root), 0.5)));
    return { id, root, hock, foot, chain, pole };
  });
  return (pose, u, w) => {
    const ratio = stance(u),
      pace = phase(u),
      speedRatio = speed(u);
    for (const { id, root, hock, foot, chain, pole } of legs) {
      const f =
        (pace + (id.endsWith("Fore") ? offset(u) : 0) + (id.startsWith("right") ? 0.5 : 0) + 4) % 1;
      const airborne = clamp((f - ratio) / (1 - ratio));
      // Constant stance belt velocity; integral of a raised cosine gives
      // continuous velocity at takeoff/landing. Sin² lifts with flat endpoints.
      const stride = (speedRatio * root[1]) / rate(u);
      const advance = airborne - Math.sin(2 * Math.PI * airborne) / (2 * Math.PI);
      const displacement: V = [
        0,
        lift(u) * root[1] * Math.sin(Math.PI * airborne) ** 2,
        stride * (ratio / 2 - f + advance),
      ];
      const { rotation, hinge, residual } = solveLinks(
        chain,
        add(sub(hock, root), displacement),
        pole,
      );
      pose.turn(id, rotation, w, false);
      pose.turn(id + "Bend", hinge, w, false);
      pose.turn(id + "Hock", inverse(multiply(rotation, hinge)), w, false);
      pose.turn(id + "Foot", euler([0.24 * Math.sin(2 * Math.PI * airborne), 0, 0]), w, false);
      if (f <= ratio) pose.support.set(id + "Foot", [0, -foot[1], 0]);
      if (residual > 0.001)
        pose.diagnostics.push({
          code: "strideLimit",
          message: id + " exceeded reach",
          error: residual,
          track: t.id,
        });
    }
  };
};
const wag: MotionTrack = { kind: "cycle", joint: "tail0", id: "wag", amplitude: [0.08, 0.28, 0] };
const pant: MotionTrack = {
  kind: "face",
  id: "pant",
  channels: { jawOpen: 0.82, tongueOut: 0.93 },
};
function gait(cadence: number, speed: number, swing: number, stance: number): MotionTrack {
  return { kind: "gait", id: "stride", cadence, speed, swing, stance, lift: 0.15 };
}
export const quadruped: Locomotion = {
  id: "animations:quadruped",
  name: "Paws & hooves",
  required: [
    "leftForeFoot",
    "leftHindFoot",
    "rightHindFoot",
    "rightForeFoot",
    "tail0",
    "neck",
    "head",
    "leftEar",
  ],
  stride: grounded(true),
  registeredStride: fourFeet,
  presets: [
    example(
      "walk",
      "Walk & watch",
      2,
      "Four-beat walk with head scan and tail sweep.",
      gait(1, 0.59, 0.25, 0.64),
      wag,
      scan,
      wink,
    ),
    example(
      "trot",
      "Diagonal trot",
      1.5,
      "Alternating diagonal contacts.",
      gait(2, 1.33, 0.5, 0.5),
      { ...wag, repeat: 3 },
    ),
    example(
      "run",
      "Running trot",
      1.2,
      "Two aerial intervals per stride.",
      gait(2.5, 2.1, 0.5, 0.37),
      { ...wag, repeat: 3 },
      pant,
    ),
    example(
      "listen",
      "Listen & pant",
      2.5,
      "Scan, blink, open the mouth and flick an ear.",
      scan,
      wink,
      pant,
      { kind: "cycle", id: "ear", joint: "leftEar", amplitude: [0, 0.42, 0.19], repeat: 2 },
      wag,
    ),
    example(
      "pounce",
      "Pounce & recover",
      1.3,
      "Launch, reach and settle.",
      {
        kind: "root",
        id: "spring",
        relative: true,
        move: [
          0,
          {
            keys: [
              [0, 0],
              [0.2, 0],
              [0.5, 0.31],
              [0.78, 0],
              [1, 0],
            ],
            ease: "flow",
          },
          {
            keys: [
              [0, 0],
              [0.2, -0.08],
              [0.78, 0.86],
              [1, 0.86],
            ],
            ease: "flow",
          },
        ],
      },
      {
        kind: "pose",
        id: "extend",
        start: 0.19,
        duration: 0.81,
        fadeIn: 0.29,
        fadeOut: 0.24,
        rotations: {
          leftFore: [-0.94, 0, 0],
          rightFore: [-0.82, 0, 0],
          leftHind: [0.42, 0, 0],
          rightHind: [0.5, 0, 0],
          neck: [0.28, 0, 0],
        },
      },
      { ...pant, start: 0.27, duration: 0.63, fadeIn: 0.16, fadeOut: 0.23 },
    ),
  ],
};
