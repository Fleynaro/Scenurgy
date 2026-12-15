import type { AssetRig, JointTrack, RigJoint, MotionClip } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { jointTable, walkKeys, units } from "./survey-motion";
import { mul } from "./layout";

type Q = readonly [number, number, number, number];
function times([x, y, z, w]: Q, [a, b, c, d]: Q): Q {
  return [
    x * d + w * a + y * c - z * b,
    y * d + w * b + z * a - x * c,
    z * d + w * c + x * b - y * a,
    w * d - x * a - y * b - z * c,
  ];
}
const inverse = ([x, y, z, w]: Q): Q => [-x, -y, -z, w];
function clockOrValues(encoded: string) {
  const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
  const v = new DataView(bytes.buffer);
  return Float32Array.from({ length: bytes.length / 4 }, (_, i) => v.getFloat32(i * 4, true));
}

/** Authored channels in original glTF order. Neither pose values nor key
 * times are altered; all returned typed arrays belong to the caller. */
export function originalWalk() {
  return walkKeys.map(([joint, path, time, values]) => ({
    joint,
    node: jointTable[joint][1],
    path,
    times: clockOrValues(time),
    values: clockOrValues(values),
    interpolation: "LINEAR" as const,
  }));
}

/** Identity-rest skeleton clips need a change of basis, not a new gait.
 * For vectors: parent rotation * (animated offset - bind offset).
 * For orientations: parent rotation * source quaternion * inverse rest.
 * Left/right multiplication by unit quaternions preserves shortest SLERP.
 * No samples are dropped, inserted, rescaled in time or baked to frames.
 */
export function walkClip(scale: number): MotionClip {
  const channels = originalWalk();
  const tracks: JointTrack[] = [];
  let duration = 0;
  for (const { joint, path, times: t, values } of channels) {
    if (path !== "rotation") continue;
    const [, , , , up, rest, t0] = jointTable[joint];
    const inv = inverse(rest);
    const rotations = new Float32Array(values.length);
    for (let i = 0; i < values.length; i += 4) {
      const q: Q = [
        Number(values[i]),
        Number(values[i + 1]),
        Number(values[i + 2]),
        Number(values[i + 3]),
      ];
      const delta = times(times(up, q), inv);
      const length = Math.hypot(...delta);
      for (let k = 0; k < 4; k++) rotations[i + k] = Number(delta[k]) / length;
    }
    duration = Number(t.at(-1));
    const translation = channels.find((c) => c.joint === joint && c.path === "translation");
    const turn = { joint, rotations, rotationTimes: t };
    if (!translation) {
      tracks.push(turn);
      continue;
    }
    const raw = translation.values,
      translations = new Float32Array(raw.length);
    for (let i = 0; i < raw.length; i += 3) {
      const v: Q = [
        Number(raw[i]) - t0[0],
        Number(raw[i + 1]) - t0[1],
        Number(raw[i + 2]) - t0[2],
        0,
      ];
      const [x, y, z] = times(times(up, v), inverse(up));
      translations.set(mul([x, y, z], scale / units), i);
    }
    tracks.push({ ...turn, translations, translationTimes: translation.times });
  }
  return { id: "walk", label: "Walk · source", duration, tracks };
}

const jointNames = [
  "root",
  "base",
  "body",
  "left.hip",
  "left.upper",
  "left.swivel",
  "left.thigh",
  "left.shin",
  "left.ankle",
  "left.foot",
  "neck",
  "head",
  "front.mount",
  "front.left",
  "front.right",
  "side.left",
  "side.right",
  "visor.left",
  "visor.right",
  "right.hip",
  "right.upper",
  "right.swivel",
  "right.thigh",
  "right.shin",
  "right.ankle",
  "right.foot",
  "look",
];
export function sourceRig(scale: number): AssetRig {
  const joints: RigJoint[] = jointTable.map(([, , parent, origin], i) => ({
    id: String(jointNames[i]),
    parent,
    at: mul(origin, scale),
  }));
  const focus: Vec3 = [0, 8.04, 0.58];
  return {
    joints,
    channels: [],
    expressions: [],
    stature: 9.474 * scale,
    clips: [walkClip(scale)],
    focus: { joint: 11, at: mul(focus, scale), radius: 1.87 * scale },
  };
}
export { jointTable, units };
