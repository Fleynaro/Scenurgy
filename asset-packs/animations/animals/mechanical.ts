import type {
  AssetRig,
  MotionPreset,
  MotionTrack,
  MotionValue,
  MotionVec as V,
} from "@scenurgy/asset-sdk";
import {
  axis,
  clamp,
  ease,
  euler,
  inverse,
  length,
  multiply,
  rest,
  sub,
} from "../kinematics/geometry";
import { solveLinks } from "../kinematics/links";
import { integral } from "../synthesis/signals";
import { example, type Locomotion, type Stride } from "./score";

/** Matched, parallel mechanical axles, unlike the sprawling or flexible
 * limbs in the animal solver. Left is +X; rise +Y and stride +Z. */
export const walkerLegs = ["leftFore", "rightFore", "leftHind", "rightHind"] as const;
const links = ["Hip", "Knee", "Ankle", "Foot"] as const;
const tau = Math.PI * 2;

/** @param rig - Articulated four-point support rig with a level floor.
 * @returns Immutable link lengths from this specific build. Never infer
 * joint locations from the coarse shell or sample a previously posed mesh. */
function readChains(rig: AssetRig) {
  const index = new Map(rig.joints.map((j) => [j.id, j]));
  function at(id: string): V {
    const joint = index.get(id);
    if (!joint) throw Error("Missing mechanical joint " + id);
    return joint.at;
  }
  return walkerLegs.map((id) => {
    const hip = at(id + "Hip"),
      knee = at(id + "Knee"),
      ankle = at(id + "Ankle"),
      foot = at(id + "Foot");
    const upper = sub(knee, hip),
      lower = sub(ankle, knee);
    const pole: V = [0, 0, 1];
    return {
      id,
      hip,
      ankle,
      foot,
      pole,
      chain: { upper, lower, flex: 1.95, bindPole: pole },
      reach: length(upper) + length(lower),
    };
  });
}

/** Measure along a virtual path. During stance, use its position at the
 * *middle* of this support interval as the foot anchor. Interpolate only
 * between consecutive anchors when a pad is airborne. This also works
 * while slowing down: changing the speed does not move a planted foot. */
const march: Stride = (rig, t, a, period) => {
  const legs = readChains(rig),
    height = rig.stature;
  if (!height) throw Error("Mechanical motion requires a stature");
  const cadence = a.scalar("cadence", t.cadence, 1 / period);
  const speed = a.scalar("speed", t.speed, 0.26 / period);
  const lift = a.scalar("lift", t.lift, 0.036);
  const duty = a.scalar("stance", t.stance, 0.76);
  const stagger = a.scalar("swing", t.swing, 0.25);
  const phase = integral(cadence, period),
    distance = integral(speed, period);
  const end = phase(1);
  /** @param p - Any unwrapped phase. Extend the end speeds for steady
   * loops; endpoint velocity zero pins approach and stopping positions. */
  function travel(p: number) {
    if (p <= 0) return (speed(0) * p) / cadence(0);
    if (p >= end) return distance(1) + (speed(1) * (p - end)) / cadence(1);
    let lo = 0,
      hi = 1;
    for (let i = 0; i < 27; i++) {
      const q = (lo + hi) * 0.5;
      if (phase(q) < p) lo = q;
      else hi = q;
    }
    return distance((lo + hi) * 0.5);
  }
  return (pose, u, w) => {
    const clock = phase(u),
      step = distance(u),
      stance = duty(u);
    const targets = legs.map((leg) => {
      const offset =
        (leg.id.startsWith("right") ? 0.5 : 0) + (leg.id.endsWith("Fore") ? stagger(u) : 0);
      const start = Math.floor(clock + offset) - offset;
      const swing = clamp((clock - start - stance) / (1 - stance));
      const origin = travel(start + stance / 2),
        goal = travel(start + stance / 2 + 1);
      const z = height * w * (origin + (goal - origin) * ease(swing) - step);
      const rise = height * w * lift(u) * Math.sin(swing * Math.PI) ** 2;
      return { leg, z, rise, swing };
    });
    const gain = clamp((Math.abs(speed(u)) / cadence(u)) * 3 + lift(u) * 6) * w;
    // All four yaw-locked axles share one heave curve. Solve the final
    // COM height first; moving the frame after IK would sink every sole.
    let y = -height * gain * (0.008 + 0.002 * Math.cos(4 * tau * clock));
    for (const { leg, z, rise } of targets) {
      const span = leg.ankle[2] + z - leg.hip[2];
      const r = leg.reach - height * gain * 0.001;
      y = Math.min(
        y,
        leg.ankle[1] + rise - leg.hip[1] + Math.sqrt(Math.max(0, r * r - span * span)),
      );
    }
    y = Math.max(-height * 0.08, y);
    pose.balance = { position: [0, y, 0], rotation: rest };
    // Keep the heavy cabin stable over the articulated frame. The flexible
    // collar leads the head very slightly rather than mirroring a dog's bob.
    pose.turn(
      "torso",
      euler([0.005 * Math.sin(2 * tau * clock), 0, 0.009 * Math.cos(tau * clock)]),
      gain,
    );
    pose.turn("neck", axis([1, 0, 0], 0.008 * Math.sin(2 * tau * clock - 0.36)), gain);
    for (const { leg, z, rise, swing } of targets) {
      const delta = sub(leg.ankle, leg.hip);
      const solution = solveLinks(
        leg.chain,
        [delta[0], delta[1] + rise - y, delta[2] + z],
        leg.pole,
      );
      pose.turn(leg.id + "Hip", solution.rotation, 1, false);
      pose.turn(leg.id + "Knee", solution.hinge, 1, false);
      // Counter-rotate the ankle: a flat pad remains exactly level even
      // when the knee folds. During recovery only, let the pad toe forward.
      pose.turn(leg.id + "Ankle", inverse(multiply(solution.rotation, solution.hinge)), 1, false);
      const pitch = ((0.38 * rise) / height) * Math.sin(tau * swing);
      pose.turn(leg.id + "Foot", axis([1, 0, 0], pitch), 1, false);
      if (solution.residual > 0.001)
        pose.diagnostics.push({
          code: "strideLimit",
          message: leg.id + " exceeded reach",
          error: solution.residual,
          track: t.id,
        });
      else if (rise < 1e-7) pose.support.set(leg.id + "Foot", [0, -leg.foot[1], 0]);
    }
  };
};

/** @param period - Seconds per full four-foot pass.
 * @param stride - Travel per pass in statures. @param clearance - Lift in statures.
 * @returns Editable SDK scores. Both ends of the halt demonstration are at
 * rest; it uses a real velocity curve, not a blend between two solved poses. */
export function mechanicalWalker(period = 5.2, stride = 0.26, clearance = 0.036): Locomotion {
  const gait = (speed: MotionValue, lift: MotionValue): MotionTrack => ({
    id: "drive",
    kind: "gait",
    cadence: 1 / period,
    speed,
    lift,
    stance: 0.76,
    swing: 0.25,
  });
  const envelope = (x: number): MotionValue => ({
    keys: [
      [0, 0],
      [0.17, 0],
      [0.36, x],
      [0.64, x],
      [0.83, 0],
      [1, 0],
    ],
    ease: "smoother",
  });
  const scan: MotionTrack = {
    kind: "cycle",
    id: "scan",
    joint: "head",
    amplitude: [0.032, 0.13, 0],
  };
  const presets: MotionPreset[] = [
    example(
      "walk",
      "Walk",
      period,
      "Four beats, three supporting feet and counter-rotating ankles.",
      gait(stride / period, clearance),
    ),
    example("idle", "Watch", 7.2, "Parked chassis, moving head and neck.", gait(0, 0), scan, {
      kind: "cycle",
      id: "collar",
      joint: "neck",
      amplitude: [0.008, 0.042, 0],
    }),
    example(
      "stop",
      "Start, walk and stop",
      3 * period,
      "Accelerate from rest and plant all four pads.",
      gait(envelope(stride / period), envelope(clearance)),
    ),
  ];
  return {
    id: "animations:mechanical-walker",
    name: "Mechanical four-beat gait",
    required: [
      "root",
      "torso",
      "neck",
      "head",
      ...walkerLegs.flatMap((id) => links.map((link) => id + link)),
    ],
    presets: presets.map((p) => ({ ...p, category: "Mechanical motion" })),
    stride: march,
  };
}
