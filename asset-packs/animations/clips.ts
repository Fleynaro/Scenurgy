import { compileLevelStride } from "./kinematics/cycle";
import type { JointTrack, MotionClip, RigJoint, MotionVec as V } from "@scenurgy/asset-sdk";

const tau = 2 * Math.PI;
/** @param angle - Local rotations about X, Y, Z in radians.
 * @returns Quaternion qZ qY qX in XYZW order. Applied to a column vector,
 * the sagittal bend happens before the twist and the outward arm lift. */
function rotation([x, y, z]: V): readonly number[] {
  const a = Math.sin(x / 2),
    b = Math.sin(y / 2),
    c = Math.sin(z / 2);
  const d = Math.cos(x / 2),
    e = Math.cos(y / 2),
    f = Math.cos(z / 2);
  return [
    a * e * f - d * b * c,
    d * b * f + a * e * c,
    d * e * c - a * b * f,
    d * e * f + a * b * c,
  ];
}

/** Each sample is relative to neutral. Every loop has a duplicate endpoint
 * so the native player can interpolate through the cycle boundary. */
type Sample = (phase: number) => V;

/** @param joints - Absolute rest landmarks in metres.
 * @returns Movement authoring functions bound to joint identity, independent
 * of mesh ordering. A missing target is a construction fault. */
function choreography(joints: readonly RigJoint[]) {
  const numbers = new Map(joints.map(({ id }, i) => [id, i]));
  /** @param id - Bone key. @returns Joint palette index. */
  function index(id: string): number {
    const i = numbers.get(id);
    if (i === undefined) throw Error("Missing motion joint " + id);
    return i;
  }
  /** @param id - Bone key. @returns Absolute rest centre. */
  function at(id: string): V {
    const j = joints[index(id)];
    if (!j) throw Error("Missing rest landmark " + id);
    return j.at;
  }
  /** @param id - Target joint. @param turn - Angular samples.
   * @param move - Optional translation samples. @param count - Intervals per cycle.
   * @returns Native-ready flat streams. 32 intervals resolve four fast hand
   * oscillations with eight samples each. Static poses need only endpoints. */
  function track(id: string, turn: Sample, move?: Sample, count = 32): JointTrack {
    const rotations = new Float32Array(4 * (count + 1)),
      translations = move ? new Float32Array(3 * (count + 1)) : undefined;
    for (let i = 0; i <= count; i++) {
      const phase = i === count ? 0 : i / count;
      rotations.set(rotation(turn(phase)), 4 * i);
      if (move && translations) translations.set(move(phase), 3 * i);
    }
    return { joint: index(id), rotations, ...(translations ? { translations } : {}) };
  }
  return { at, track, index };
}

/** @param c - Authoring context. @param side - Anatomical leg.
 * @returns Planar two-link inverse kinematics in the sagittal plane. Angular
 * outputs are deltas from each segment's actual rest direction. Lateral
 * stance remains as authored and does not affect this projected reach. */
function leg(c: ReturnType<typeof choreography>, side: string) {
  const hip = c.at(side + "Thigh"),
    knee = c.at(side + "Shin"),
    ankle = c.at(side + "Foot");
  const upper = Math.hypot(hip[1] - knee[1], hip[2] - knee[2]);
  const lower = Math.hypot(knee[1] - ankle[1], knee[2] - ankle[2]);
  const restA = Math.atan2(knee[2] - hip[2], hip[1] - knee[1]);
  const restB = Math.atan2(ankle[2] - knee[2], knee[1] - ankle[1]);
  const height = hip[1] - ankle[1];
  /** @param down - Downward pelvis travel. @param forward - Ankle travel relative to pelvis.
   * @param lift - Swing-foot height. @returns Hip, knee and ankle X rotations.
   * Keep the knee facing forward. The final angle cancels both upstream
   * rotations to hold a level sole throughout contact. */
  function solve(down: number, forward: number, lift: number): V {
    const y = height - down - lift,
      z = ankle[2] - hip[2] + forward;
    const cosine = (y * y + z * z - upper * upper - lower * lower) / (2 * upper * lower);
    const flex = Math.acos(Math.max(-1, Math.min(1, cosine)));
    const aim =
      Math.atan2(z, y) + Math.atan2(lower * Math.sin(flex), upper + lower * Math.cos(flex));
    const thigh = restA - aim,
      shin = flex - (restA - restB);
    return [thigh, shin, -thigh - shin];
  }
  return { height, solve };
}

/** @param joints - Current body landmarks.
 * @param retained - Restore pre-Studio clip bytes for an old provider.
 * @param minimumStanceWidth - Minimum distance in metres between sole centres in native locomotion. Default zero retains existing gait.
 * @returns In-place cycles for the generated skeleton. The player controls
 * time. Displacement across the World and terrain IK are separate concerns. */
export function previewClips(joints: readonly RigJoint[], retained = false, minimumStanceWidth = 0): readonly MotionClip[] {
  const c = choreography(joints),
    { track } = c;
  const sides = ["left", "right"] as const;
  const neutral: Sample = () => [0, 0, 0];
  const breath = (t: number) => Math.sin(t * tau);
  const ease = (t: number) => (1 - Math.cos(t * tau)) / 2;
  const h = leg(c, "left").height;
  /** Tail links already inherit the pelvis transform. The phase lag is an
   * authored eighth of a cycle per link, so the same bending wave works on
   * either installed palette without making tail indices part of the ABI.
   * @param yaw - Lateral swing in radians. @param rise - Rest pitch in radians.
   * @returns No tracks for an untailed rig; otherwise one track per named link. */
  function tail(yaw: number, rise = 0): JointTrack[] {
    if (!joints.some(({ id }) => id === "tail1")) return [];
    return Array.from({ length: 4 }, (_, i) =>
      track("tail" + String(i + 1), (t) => [
        rise + 0.03 * breath(t + 0.25 - i / 8),
        yaw * (0.5 + i / 4) * breath(t - i / 8),
        0,
      ]),
    );
  }
  const rest: MotionClip = {
    id: "idle",
    label: "Idle",
    duration: 4.2,
    tracks: [
      track("chest", (t) => [-0.024 * breath(t), 0.014 * breath(t), 0]),
      track("head", (t) => [0.022 * breath(t), 0.065 * breath(t + 0.12), 0]),
      ...sides.map((s, i) =>
        track(s + "Shoulder", neutral, (t) => [
          0,
          0.0038 * breath(t),
          0.001 * breath(t + i * 0.05),
        ]),
      ),
      ...tail(0.12),
    ],
  };
  /** @param run - Frozen pre-Studio recipe. Keep signed historical clips byte-identical.
   * @returns Alternating steps rescaled to this figure's leg length. */
  function retainedGait(run: boolean): MotionClip {
    const contact = run ? 0.38 : 0.58,
      stride = run ? 0.32 : 0.235;
    // Lowest at stance centre. Walking vaults over a relatively straight
    // supporting leg. Running compresses it to absorb the landing.
    const down = (t: number) =>
      h *
      (run
        ? 0.053 + 0.066 * Math.cos(2 * tau * (t - contact / 2))
        : 0.027 - 0.017 * Math.cos(2 * tau * (t - contact / 2)));
    const tracks = [
      track("hips", neutral, (t) => [0.018 * h * breath(t + 0.25 - contact / 2), -down(t), 0]),
      track("spine", (t) => [
        run ? 0.16 : 0.045,
        (run ? 0.135 : 0.086) * breath(t + 0.25),
        0.027 * breath(t),
      ]),
      track("neck", (t) => [run ? -0.1 : -0.028, -0.064 * breath(t + 0.25), 0]),
    ];
    for (const [i, side] of sides.entries()) {
      const { solve } = leg(c, side);
      const phase = (t: number) => (t + 0.5 * i) % 1;
      /** @param t - Global phase. @returns Contact travels backwards at
       * constant speed. A half-cosine brings the foot back during swing. */
      const pose = (t: number): V => {
        const f = phase(t),
          swing = Math.max(0, (f - contact) / (1 - contact));
        const z = f <= contact ? 1 - (2 * f) / contact : -Math.cos(Math.PI * swing);
        const lift = (run ? 0.3 : 0.1) * h * Math.sin(swing * Math.PI) ** 2;
        return solve(down(t), z * h * stride, lift);
      };
      for (const [axis, suffix] of (["Thigh", "Shin", "Foot"] as const).entries())
        tracks.push(track(side + suffix, (t) => [pose(t)[axis] ?? 0, 0, 0]));
      // Opposite arm leads the foot, with more elbow flexion during a run.
      tracks.push(
        track(side + "UpperArm", (t) => [
          (run ? 0.59 : 0.34) * Math.cos(tau * phase(t)) + (run ? 0.35 : 0.07),
          0,
          0,
        ]),
        track(side + "Forearm", (t) => [
          -(run ? 1.13 : 0.25) + 0.13 * Math.cos(tau * phase(t)),
          0,
          0,
        ]),
        track(side + "Toes", (t) => [
          0.13 * Math.max(0, Math.sin((phase(t) - contact + 0.09) * tau)) ** 3,
          0,
          0,
        ]),
      );
    }
    return {
      id: run ? "run" : "walk",
      label: run ? "Run" : "Walk",
      duration: run ? 0.74 : 1.14,
      tracks: [...tracks, ...tail(run ? 0.075 : 0.1, run ? 0.09 : 0.035)],
    };
  }
  /** @param run - Shorter stance, longer stride and a flight phase.
   * @returns Alternating steps rescaled to this figure's leg length. */
  function gait(run: boolean): MotionClip {
    if (retained) return retainedGait(run);
    const { frames, duration } = compileLevelStride(joints, run, undefined, minimumStanceWidth);
    const tracks: JointTrack[] = [];
    for (const [joint, bone] of joints.entries()) {
      // Keep the sparse transfer format. Zero-weight support roles and the
      // composable tail have no authored transforms in this gait.
      if (
        bone.parent !== -1 &&
        !frames.some(({ rotations }) => {
          const q = rotations[joint];
          return q && (q[0] || q[1] || q[2]);
        })
      )
        continue;
      const rotations = new Float32Array(4 * (frames.length + 1)),
        translations = bone.parent === -1 ? new Float32Array(3 * (frames.length + 1)) : undefined;
      for (const [i, frame] of frames.entries()) {
        const q = frame.rotations[joint],
          v = frame.translations[joint];
        if (!q || !v) throw Error("Incomplete gait palette");
        rotations.set(q, 4 * i);
        translations?.set(v, 3 * i);
      }
      rotations.copyWithin(4 * frames.length, 0, 4);
      translations?.copyWithin(3 * frames.length, 0, 3);
      tracks.push({ joint, rotations, ...(translations ? { translations } : {}) });
    }
    return {
      id: run ? "run" : "walk",
      label: run ? "Run" : "Walk",
      duration,
      tracks: [...tracks, ...tail(run ? 0.075 : 0.1, run ? 0.09 : 0.035)],
    };
  }
  // A short raised-cosine ramp lifts the arm for the middle half of the
  // greeting and returns it to rest without a velocity step at the wrap.
  const lift = (t: number) => ease(Math.min(0.5, 2 * Math.min(t, 1 - t)));
  const wave: MotionClip = {
    id: "wave",
    label: "Wave",
    duration: 2.9,
    tracks: [
      track("rightShoulder", (t) => [0, 0, -0.18 * lift(t)]),
      track("rightUpperArm", (t) => [-0.5 * lift(t), 0, -0.76 * lift(t)]),
      track("rightForearm", (t) => [
        -0.47 * lift(t),
        -0.4 * lift(t),
        (-1.66 + 0.25 * Math.sin(3 * tau * t)) * lift(t),
      ]),
      track("rightHand", (t) => [0, -0.56 * lift(t), 0.2 * lift(t) * Math.sin(3 * tau * t + 0.35)]),
      track("head", (t) => [0.045 * lift(t), -0.18 * lift(t), 0.065 * lift(t)]),
      ...tail(0.14),
    ],
  };
  const squat: MotionClip = {
    id: "squat",
    label: "Squat",
    duration: 2.8,
    tracks: [
      track("hips", neutral, (t) => [0, -h * 0.3 * ease(t), -h * 0.21 * ease(t)]),
      track("spine", (t) => [0.4 * ease(t), 0, 0]),
      track("neck", (t) => [-0.3 * ease(t), 0, 0]),
      ...tail(0.065, 0.06),
    ],
  };
  const bends: JointTrack[] = [];
  const arms: JointTrack[] = [];
  const grip: JointTrack[] = [];
  for (const side of sides) {
    const sign = side === "left" ? 1 : -1,
      { solve } = leg(c, side);
    for (const [i, s] of (["Thigh", "Shin", "Foot"] as const).entries()) {
      bends.push(
        track(side + s, (t) => [solve(h * 0.3 * ease(t), h * 0.21 * ease(t), 0)[i] ?? 0, 0, 0]),
      );
    }
    bends.push(track(side + "UpperArm", (t) => [-1.72 * ease(t), 0, 0]));
    const upper = c.at(side + "UpperArm"),
      elbow = c.at(side + "Forearm"),
      hand = c.at(side + "Hand");
    // Rotate each projected segment onto its lateral axis. Correct the
    // forearm's forward inclination separately so long arms stay straight.
    const angle = Math.atan2(upper[1] - elbow[1], Math.abs(elbow[0] - upper[0]));
    const fore = Math.atan2(elbow[1] - hand[1], Math.abs(hand[0] - elbow[0]));
    arms.push(
      track(side + "UpperArm", () => [0, 0, sign * angle], undefined, 1),
      track(
        side + "Forearm",
        () => [Math.atan2(hand[2] - elbow[2], elbow[1] - hand[1]), 0, sign * (fore - angle)],
        undefined,
        1,
      ),
    );
    grip.push(track(side + "Forearm", (t) => [-0.86 * ease(t), 0, 0]));
    for (const finger of ["Thumb", "Index", "Middle", "Ring", "Little"]) {
      for (const joint of [1, 2, 3]) {
        const amount = finger === "Thumb" ? 0.3 : joint === 2 ? 0.86 : 0.59;
        grip.push(
          track(
            side + finger + String(joint),
            (t) => [0, 0, -sign * amount * ease(t)],
            undefined,
            16,
          ),
        );
      }
    }
  }
  return [
    rest,
    gait(false),
    gait(true),
    wave,
    { ...squat, tracks: [...squat.tracks, ...bends] },
    {
      id: "nod",
      label: "Nod",
      duration: 1.75,
      tracks: [track("head", (t) => [0.3 * ease(2 * t), 0, 0])],
    },
    { id: "grip", label: "Clench hands", duration: 2.4, tracks: grip },
    { id: "t-pose", label: "T-pose", duration: 1, tracks: arms },
  ];
}
