// Optional offline probe. Evaluate the public clip tracks and the real stripped
// driver rig, not solver targets. Neither runtime path imports this program.
import { previewClips } from "@scenurgy/animations-pack/clips";
import { slerp } from "@scenurgy/animations-pack/kinematics";
import {
  composePoses,
  type LocalPose,
  type MotionFrame,
  type MotionQuat,
  type MotionVec,
} from "@scenurgy/asset-sdk";
import { performer } from "../apps/client/games/performer";
import { compilePedestrian } from "../apps/client/games/city/boarding";
import { footSpeed } from "../apps/client/games/city/walk";

const { rig } = await performer(true, 0);
const clips = previewClips(rig.joints),
  pedestrian = compilePedestrian(rig);
const keep = /^(left(Thigh|Shin|Foot|Toes|UpperArm|Forearm|Hand)|rightThigh)$/;
const zero: MotionVec = [0, 0, 0],
  neutral: MotionQuat = [0, 0, 0, 1];

/** @param frame - Local deltas. @returns A small palette of in-place FK markers, metres. */
function project(frame: Pick<MotionFrame, "translations" | "rotations">) {
  const points: Record<string, MotionVec> = {},
    poses: LocalPose[] = [];
  for (const [i, { id, parent, at }] of rig.joints.entries()) {
    const parentAt = rig.joints[parent]?.at ?? zero;
    const rotation = frame.rotations[i] ?? neutral,
      move = frame.translations[i] ?? zero;
    const v = (axis: 0 | 1 | 2) => at[axis] - parentAt[axis] + move[axis];
    const world = composePoses(poses[parent] ?? { position: zero, rotation: neutral }, {
      position: [v(0), v(1), v(2)],
      rotation,
    });
    poses.push(world);
    if (keep.test(id)) points[id] = world.position;
  }
  return points;
}

const bind = project({ translations: [], rotations: [] });
const output: Record<string, unknown> = { bind };
for (const name of ["walk", "run"] as const) {
  const clip = clips.find((c) => c.id === name);
  if (!clip) throw Error("Missing clip " + name);
  const speed = footSpeed[name],
    period = pedestrian.stride(speed);
  output[name] = Array.from({ length: 64 }, (_, k) => {
    const phase = k / 64;
    const rotations = rig.joints.map(() => neutral),
      translations = rig.joints.map(() => zero);
    for (const { joint, rotations: q, translations: p } of clip.tracks) {
      const u = phase * (q.length / 4 - 1),
        i = Math.floor(u),
        f = u - i;
      const quaternion = (index: number) =>
        [...q.subarray(4 * index, 4 * index + 4)] as [number, number, number, number];
      rotations[joint] = slerp(quaternion(i), quaternion(i + 1), f);
      if (p) {
        const sample = (k: number) =>
          (p[i * 3 + k] ?? NaN) * (1 - f) + (p[i * 3 + k + 3] ?? NaN) * f;
        translations[joint] = [sample(0), sample(1), sample(2)];
      }
    }
    return {
      gallery: project({ rotations, translations }),
      city: project(pedestrian(phase * period, speed, 0)),
    };
  });
}
process.stdout.write(JSON.stringify(output) + "\n");
