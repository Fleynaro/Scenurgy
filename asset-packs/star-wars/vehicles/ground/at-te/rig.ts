import type {
  AssetRig,
  JointTrack,
  MotionClip,
  MotionVec as V,
  LocalPose,
  RigJoint,
} from "@scenurgy/asset-sdk";
import { rotateVector } from "@scenurgy/asset-sdk";
import { bind } from "./bind";
import { inflate } from "./inflate";

type Q = LocalPose["rotation"];
/** All orientations are right-handed XYZW. The last field is in the
 * author's parent axes; the absolute pivot is already Y up in metres. */
export type Bind = readonly [id: string, parent: number, pivot: V, basis: Q, local: V];
/** Sample offsets count Float32 scalars, not bytes. */
export type Span = readonly [
  joint: number,
  path: "rotation" | "translation" | "scale",
  count: number,
  time: number,
  values: number,
];
const idle: Q = [0, 0, 0, 1];

/** @param a - Parent orientation. @param b - Local orientation.
 * @returns Hamilton product that applies the child first. Avoid creating
 * and transforming 90k zero position vectors for rotation-only channels. */
function product([x, y, z, w]: Q, [i, j, k, r]: Q): Q {
  return [
    w * i + x * r + y * k - z * j,
    w * j - x * k + y * r + z * i,
    w * k + x * j - y * i + z * r,
    w * r - x * i - y * j - z * k,
  ];
}

/** @param scale - Uniform scale preserves straight mechanical links.
 * @returns The entire source hierarchy, including IK targets and toe links,
 * in SDK parent-first order; no renumbering by geometry tier. */
export function palette(scale: number): RigJoint[] {
  return bind.map(([id, parent, [x, y, z]]) => ({
    id,
    parent,
    at: [x * scale, y * scale, z * scale],
  }));
}

/** @returns Fresh exact GLB sampler vectors, including the 121 original
 * scale tracks. Duplicate t=0 holds and basis conversion are playback-only.
 * This isolated export keeps the archived Action inspectable without loading
 * any shell geometry, gallery model, renderer, or texture data. */
export async function original() {
  const { data, length, spans } = await import("./action");
  const stream = await inflate(data, length);
  const values = (start: number, size: number) =>
    Float32Array.from({ length: size }, (_, i) => stream.getFloat32((start + i) * 4, true));
  const channels = spans.map(([joint, path, count, t, v]) => ({
    joint,
    path,
    interpolation: "LINEAR" as const,
    times: values(t, count),
    values: values(v, count * (path === "rotation" ? 4 : 3)),
  }));
  return { name: "Action", channels };
}

/** @param scale - Uniform display size relative to source metres.
 * @returns Fresh AnimationGroup input. The source Action contains one
 * complete pass: 5 outer-leg cycles and 4 central-leg cycles, so cutting
 * after the first swing would visibly snap one of the two sets of feet. */
export async function walk(scale = 1): Promise<MotionClip> {
  const { data, length, spans } = await import("./action");
  const stream = await inflate(data, length);
  const f = (i: number) => stream.getFloat32(i * 4, true);
  const tracks = new Map<number, JointTrack>();
  const timelines = new Map<number, Float32Array>();
  for (const [joint, path, count, time, values] of spans) {
    // The original scale curves survive in the separate Action archive.
    // This edition's authoring noise is below 2.1 ppm (checked at extraction).
    // The SDK's rigid links intentionally do not introduce shearing for it.
    if (path === "scale") continue;
    const row = bind[joint];
    if (!row) throw Error("Missing AT-TE motion binding");
    const [, parent, , [qx, qy, qz, qw], rest] = row;
    const frame = bind[parent]?.[3] ?? idle;
    let seconds = timelines.get(time);
    if (!seconds) {
      // Every input begins at frame 1 (0.04s), not frame 0. Before the
      // first sample glTF holds the first pose, not the neutral stance.
      seconds = new Float32Array(count + 1);
      for (let k = 0; k < count; k++) seconds[k + 1] = f(time + k);
      timelines.set(time, seconds);
    }
    const track = tracks.get(joint) ?? { joint, rotations: new Float32Array([...idle, ...idle]) };
    if (path === "rotation") {
      // The native palette has no rest orientations: transport both ends
      // of each link. For parent bind P and child bind C the exact local
      // delta is P*R(t)*C^-1. Constant unit pre/post rotations preserve SLERP.
      const rotations = new Float32Array((count + 1) * 4),
        inverse: Q = [-qx, -qy, -qz, qw];
      for (let k = 0; k < count; k++) {
        const a = values + 4 * k,
          orientation: Q = [f(a), f(a + 1), f(a + 2), f(a + 3)];
        const q = product(product(frame, orientation), inverse);
        const norm = Math.hypot(...q);
        for (let d = 0; d < 4; d++) rotations[(k + 1) * 4 + d] = (q[d] ?? NaN) / norm;
      }
      rotations.copyWithin(0, 4, 8);
      tracks.set(joint, { ...track, rotations, rotationTimes: seconds });
    } else {
      const translations = new Float32Array((count + 1) * 3);
      for (let k = 0; k < count; k++) {
        const a = values + 3 * k;
        // Parent-local differences commute with linear interpolation.
        // Absolute world offsets here would incorrectly double hip motion.
        const [x, y, z] = rotateVector(
          [f(a) - rest[0], f(a + 1) - rest[1], f(a + 2) - rest[2]],
          frame,
        );
        translations.set([x * scale, y * scale, z * scale], (k + 1) * 3);
      }
      translations.copyWithin(0, 3, 6);
      tracks.set(joint, { ...track, translations, translationTimes: seconds });
    }
  }
  return { id: "walk", label: "Action · six-leg walk", duration: 20, tracks: [...tracks.values()] };
}

/** @param scale - Uniform geometry scale. @returns Standalone preview
 * rig. The fixed camera target belongs to the front section, not one foot. */
export async function rig(scale: number): Promise<AssetRig> {
  return {
    joints: palette(scale),
    stature: 8.671875 * scale,
    clips: [await walk(scale)],
    channels: [],
    expressions: [],
    focus: { joint: 2, at: [0, 4.9 * scale, 6.2 * scale], radius: 2.4 * scale },
  };
}
