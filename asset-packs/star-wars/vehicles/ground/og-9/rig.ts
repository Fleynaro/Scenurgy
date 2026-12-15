import {
  rotateVector,
  type JointTrack,
  type LocalPose,
  type MotionVec as V,
  type MotionClip,
  type AssetRig,
} from "@scenurgy/asset-sdk";
import { legs, layout } from "./layout";
import type { Controls } from "./parameters";

type Q = LocalPose["rotation"];
const idle: Q = [0, 0, 0, 1];
const add = ([x, y, z]: V, [a, b, c]: V): V => [x + a, y + b, z + c];
const diff = ([x, y, z]: V, [a, b, c]: V): V => [x - a, y - b, z - c];
const times = ([x, y, z]: V, t: number): V => [x * t, y * t, z * t];
const dot = ([x, y, z]: V, [a, b, c]: V) => x * a + y * b + z * c;
const unit = (a: V) => times(a, 1 / Math.hypot(...a));
const inv = ([x, y, z, w]: Q): Q => [-x, -y, -z, w];
/** @param a - Parent rotation. @param b - Child rotation.
 * @returns Hamilton product, child first in right-handed XYZW order. */
function compose([x, y, z, w]: Q, [a, b, c, d]: Q): Q {
  return [
    w * a + x * d + y * c - z * b,
    w * b - x * c + y * d + z * a,
    w * c + x * b - y * a + z * d,
    w * d - x * a - y * b - z * c,
  ];
}
/** @param u - Bind vector. @param v - New vector, need not be normalized.
 * @returns Smallest rotation between directions. The measured slider
 * envelope keeps every leg and arm clear of antiparallel singularities. */
function align(u: V, v: V): Q {
  const [x, y, z] = unit(u),
    [a, b, c] = unit(v);
  const i = y * c - z * b,
    j = z * a - x * c,
    k = x * b - y * a,
    w = 1 + x * a + y * b + z * c;
  const n = Math.hypot(i, j, k, w);
  if (!(n > 1e-6)) throw RangeError("Degenerate OG-9 joint");
  return [i / n, j / n, k / n, w / n];
}
/** @param at - Absolute neutral pivots in metres. @param root - Socket.
 * @returns A closure which solves this chain on its authored bend side.
 * Solve the two-link triangle once per frame. Primary and duplicate
 * sleeve paths have separate node IDs but occupy the same kinematic axis.
 * The original weighted rods then track the two displaced pin sockets. */
function solver(at: (n: number) => V, root: number) {
  const base = at(root + 1),
    hip = at(root + 6),
    knee = at(root + 7),
    foot = at(root + 8);
  const a = diff(knee, hip),
    b = diff(foot, knee),
    rest = diff(foot, base);
  const reach = diff(foot, hip);
  // Reject the component along the rest chord. This pole, rather than an
  // arbitrary global direction, keeps every mirrored knee on its own side.
  const pole = unit(diff(a, times(reach, dot(a, reach) / dot(reach, reach))));
  const A = dot(a, a),
    B = dot(b, b);
  /** @param offset - Desired ankle motion relative to the shifted carrier.
   * @param frame - One native rotation per active joint. */
  return function solve(offset: V, frame: Map<number, Q>) {
    const goal = add(rest, offset);
    const half = (Math.atan2(goal[0], goal[2]) - Math.atan2(rest[0], rest[2])) * 0.5;
    const swivel: Q = [0, Math.sin(half), 0, Math.cos(half)];
    const chord = add(rotateVector(goal, inv(swivel)), diff(base, hip));
    const length = Math.hypot(...chord),
      u = unit(chord);
    const along = (A - B + length * length) / (2 * length);
    const square = A - along * along;
    if (!(square > 0)) throw RangeError("Unreachable OG-9 stance");
    const bend = unit(diff(pole, times(u, dot(pole, u))));
    const upper = add(times(u, along), times(bend, Math.sqrt(square)));
    const rise = align(a, upper),
      slope = align(b, diff(chord, upper));
    const kneeLocal = compose(inv(rise), slope);
    frame.set(root + 1, swivel);
    frame.set(root + 6, rise);
    frame.set(root + 7, kneeLocal);
    frame.set(root + 10, rise);
    frame.set(root + 11, kneeLocal);
    // The ankle stays collinear with the shin; the foot alone
    // counter-rotates. No extra root or pedestal marches with the pad.
    frame.set(root + 9, inv(compose(swivel, slope)));
    for (const part of [root + 2, root + 4]) {
      const origin = at(part),
        pin = at(part + 1);
      const target = add(add(hip, upper), rotateVector(diff(pin, knee), slope));
      frame.set(part, align(diff(pin, origin), diff(target, origin)));
    }
  };
}
/** @param swing - Duration of a handover as a fraction of one cycle.
 * @returns Increasing normalized times. Use denser keys during swing;
 * the 25% case has NO still interval, so do not duplicate a timestamp. */
function phases(swing: number) {
  const t = [0];
  for (let k = 1; k <= 4; k++) {
    const end = k * 0.25,
      start = end - swing;
    if (swing < 0.25) for (let j = 1; j <= 16; j++) t.push(end - 0.25 + ((0.25 - swing) * j) / 16);
    for (let j = 1; j <= 80; j++) t.push(j === 80 ? end : start + (swing * j) / 80);
  }
  return t;
}
/** @param p - Admitted physical and animation controls.
 * @param walking - True for in-place locomotion; otherwise planted idle.
 * @returns Fresh tracks for independent playback. This source has no
 * animation: neither imported keys nor four unrelated bobbing loops. */
export function cycle(p: Controls, walking: boolean): MotionClip {
  const { joints } = layout(p);
  const at = (n: number): V => {
    const j = joints[n];
    if (!j) throw Error("Missing OG-9 chain");
    return j.at;
  };
  const chains = legs.map(({ root, offset }) => ({
    root,
    offset,
    solve: solver(at, root),
    side: Math.sign(at(root)[0]),
    end: Math.sign(at(root)[2]),
  }));
  const t = walking ? phases(p.swing) : Array.from({ length: 49 }, (_, i) => i / 48);
  const count = t.length,
    duration = walking ? p.period : 4.6,
    seconds = Float32Array.from(t, (v) => v * duration);
  const active = [
    1,
    ...legs.flatMap(({ root }) => [1, 2, 4, 6, 7, 9, 10, 11].map((k) => k + root)),
  ];
  const tracks: JointTrack[] = active.map((joint) => ({
    joint,
    rotations: new Float32Array(count * 4),
    rotationTimes: seconds,
    ...(joint === 1
      ? { translations: new Float32Array(count * 3), translationTimes: seconds }
      : {}),
  }));
  for (const [index, phase] of t.entries()) {
    const time = phase === 1 ? 0 : phase;
    const goals = chains.map((chain) => {
      const u = (time + chain.offset) % 1,
        s = Math.max(0, (u - 1 + p.swing) / p.swing);
      // A quintic joins linear support velocity and acceleration at both
      // ends. The foot is stationary after adding the host's forward motion.
      const travel = s * s * s * (10 + s * (-15 + 6 * s));
      const lift = walking ? Math.sin(Math.PI * s) ** 2 : 0;
      const shift = walking ? p.stride * (0.5 * (1 - p.swing) - u + travel) : 0;
      return { ...chain, lift, shift };
    });
    // Shift the carrier toward the other three pads ONLY. Subtract that
    // motion in IK: otherwise even a correct contact key skates sideways.
    const chassis: V = times(
      [
        -p.sway * goals.reduce((s, g) => s + g.side * g.lift, 0),
        walking
          ? p.bob * (Math.cos(8 * Math.PI * time) - 1)
          : 0.002 * (Math.cos(2 * Math.PI * time) - 1),
        -0.5 * p.sway * goals.reduce((s, g) => s + g.end * g.lift, 0),
      ],
      p.height,
    );
    const frame = new Map<number, Q>([[1, idle]]);
    for (const { lift, shift, solve } of goals)
      solve(diff([0, p.height * p.lift * lift, p.height * shift], chassis), frame);
    for (const track of tracks) {
      const q = frame.get(track.joint);
      if (!q) throw Error("Missing OG-9 motion channel");
      track.rotations.set(q, index * 4);
      track.translations?.set(chassis, index * 3);
    }
  }
  return {
    id: walking ? "walk" : "idle",
    label: walking ? "Walk · four beats" : "Park · settle",
    duration,
    tracks,
  };
}
/** @param p - Same profile as the skin writer. @returns A single native
 * skeleton shared by all draws. Keep the camera focus on the central orb. */
export function rig(p: Controls): AssetRig {
  const { joints, at } = layout(p);
  return {
    joints,
    stature: p.height,
    channels: [],
    expressions: [],
    clips: [cycle(p, true), cycle(p, false)],
    focus: { joint: 50, at: at([0, 0.142511, 0]), radius: p.height * 0.24 },
  };
}
