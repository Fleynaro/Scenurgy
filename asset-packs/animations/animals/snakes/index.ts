import type { MotionTrack } from "@scenurgy/asset-sdk";
import { euler, sub } from "../../kinematics/geometry";
import { integral } from "../../synthesis/signals";
import { example, type Locomotion, type Stride } from "../score";
/** A finite travelling wave of HEADING, not displacement. Vertebral
 * length is a physical constraint: adding independent lateral offsets to
 * joints would pump the length of a snake twice per cycle. The neutral
 * silhouette may itself meander; remove its heading before composing.
 * The wave runs head (+Z) to tail for positive rates. */
const propagate: Stride = (rig, t, a, period) => {
  if (t.stance !== undefined) throw Error("No alternating stance in a continuous belly");
  const vertebrae = rig.joints.filter((j) => /^spine[0-9]+$/u.test(j.id));
  const chain = vertebrae.slice(0, -1).map((joint, i) => {
    const next = vertebrae[i + 1];
    if (!next || rig.joints[next.parent] !== joint) throw Error("Broken vertebral chain");
    const [x, , z] = sub(next.at, joint.at);
    return { joint, f: (i + 0.5) / (vertebrae.length - 1), bind: Math.atan2(x, z) };
  });
  const cycles = integral(a.scalar("cadence", t.cadence, 1 / period), period);
  const count = a.scalar("swing", t.swing, 2),
    curvature = a.scalar("speed", t.speed, 0.91),
    raise = a.scalar("lift", t.lift, 0);
  return (pose, u, w) => {
    let previous = 0;
    const phase = cycles(u),
      curl = count(u),
      bend = curvature(u),
      lift = raise(u);
    for (const { joint, f, bind } of chain) {
      // Subtract successive *corrections*, not successive absolute targets:
      // each child inherits the accumulated rotation of its entire ancestry.
      const correction = bend * Math.sin(2 * Math.PI * (phase + curl * f)) - bind;
      pose.turn(joint.id, euler([0, correction - previous, 0]), w, false);
      previous = correction;
      if (f > 0.28 && f < 0.69) pose.support.set(joint.id, [0, -joint.at[1], 0]);
    }
    // Stabilize the gaze against the final lateral correction, and bend only
    // the cervical stations for rearing. Counter-pitch leaves the head level.
    pose.turn("head", euler([0, -previous, 0]), w, false);
    for (const id of ["spine25", "spine26", "spine27", "spine28"])
      pose.turn(id, euler([-0.32 * lift, 0, 0]), w);
    pose.turn("head", euler([1.19 * lift, 0, 0]), w);
  };
};
/** @param speed - Lateral heading amplitude (radians). @param swing -
 * Waves per body length. @param lift - Proportion of the cervical lift. */
function wave(speed: number, swing: number, lift = 0): MotionTrack {
  return { kind: "gait", id: "wave", speed, swing, lift };
}
const flick: MotionTrack = {
  kind: "face",
  id: "taste",
  repeat: 3,
  channels: {
    jawOpen: 0.27,
    tongueOut: {
      keys: [
        [0, 0],
        [0.21, 1],
        [0.38, 0.48],
        [0.54, 1],
        [0.7, 0],
        [1, 0],
      ],
    },
  },
};
export const undulation: Locomotion = {
  id: "animations:undulate",
  name: "Axial undulation",
  required: ["spine0", "spine31", "spine32", "head"],
  stride: propagate,
  presets: [
    example(
      "slither",
      "Lateral undulation",
      2.1,
      "An S-wave travels to the tail. Forked tongue samples the air.",
      wave(1.02, 2),
      flick,
    ),
    example(
      "swim",
      "Swim",
      1.3,
      "A long wave, shallow body amplitude and a raised nose.",
      wave(0.59, 1.04, 0.14),
      { kind: "cycle", id: "gaze", joint: "head", amplitude: [0, 0.16, 0] },
    ),
    example(
      "guard",
      "Rear & sway",
      3,
      "Spread the neck silhouette and watch.",
      wave(0.19, 2, 0.96),
      { kind: "cycle", id: "watch", joint: "head", amplitude: [0.04, 0.57, 0] },
      flick,
    ),
    example(
      "lunge",
      "Strike & recoil",
      1.44,
      "Flatten the wave at extension, then recoil from the head.",
      {
        kind: "gait",
        id: "strike",
        swing: 2,
        lift: {
          keys: [
            [0, 0.88],
            [0.29, 0.93],
            [0.45, 0.29],
            [0.7, 0.75],
            [1, 0.88],
          ],
        },
        speed: {
          keys: [
            [0, 1.2],
            [0.29, 1.23],
            [0.45, 0.31],
            [0.85, 1.2],
            [1, 1.2],
          ],
        },
      },
      {
        kind: "face",
        id: "snap",
        start: 0.38,
        duration: 0.42,
        fadeIn: 0.14,
        fadeOut: 0.23,
        channels: { jawOpen: 1 },
      },
    ),
  ],
};
