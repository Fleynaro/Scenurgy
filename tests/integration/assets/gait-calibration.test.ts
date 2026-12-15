import { beforeAll, expect, it } from "vitest";
import { previewClips } from "@scenurgy/animations-pack/clips";
import { compileGait, compileLevelStride, footfall } from "@scenurgy/animations-pack/kinematics";
import {
  applyPose,
  composePoses,
  type LocalPose,
  type MotionFrame,
  type MotionVec,
} from "@scenurgy/asset-sdk";
import { performer, type Performer } from "../../../apps/client/games/performer";
import { compilePedestrian } from "../../../apps/client/games/city/boarding";
import { footSpeed } from "../../../apps/client/games/city/walk";

let actor: Performer;
beforeAll(async () => {
  actor = await performer(true, 0);
});

/** Recompose the runtime palette independently, adding measured game travel once. */
function world(frame: Pick<MotionFrame, "rotations" | "translations">, z: number) {
  const poses: LocalPose[] = [];
  const joints = actor.rig.joints;
  for (const [i, { at, parent }] of joints.entries()) {
    const offset = joints[parent]?.at ?? [0, 0, 0];
    const move = frame.translations[i],
      rotation = frame.rotations[i];
    if (!move || !rotation) throw Error("Incomplete pose");
    const v = (k: 0 | 1 | 2) => at[k] - offset[k] + move[k];
    poses.push(
      composePoses(poses[parent] ?? { position: [0, 0, z], rotation: [0, 0, 0, 1] }, {
        position: [v(0), v(1), v(2)],
        rotation,
      }),
    );
  }
  return poses;
}

/** Apply the actual four skin weights, including shoe tips not represented by ankle goals. */
function soleProbes() {
  const { positions, indices, skin } = actor.mesh;
  if (!skin) throw Error("Expected a skinned pedestrian");
  const vertices = [...new Set(indices)].filter((i) => (positions[3 * i + 1] ?? 1) < 0.125);
  expect(vertices.length).toBeGreaterThan(10);
  return (poses: LocalPose[]) => {
    let min = Infinity;
    for (const i of vertices) {
      let y = 0;
      for (let k = 4 * i; k < 4 * i + 4; k++) {
        const w = skin.weights[k];
        if (!w) continue;
        const bone = skin.indices[k] ?? -1,
          rest = actor.rig.joints[bone]?.at,
          pose = poses[bone];
        if (!rest || !pose) throw Error("Invalid sole influence");
        const relative = (axis: 0 | 1 | 2) => (positions[i * 3 + axis] ?? NaN) - rest[axis];
        y += w * applyPose([relative(0), relative(1), relative(2)], pose)[1];
      }
      min = Math.min(min, y);
    }
    return min;
  };
}

it.each(["walk", "run"] as const)(
  "plants the actual %s skin between keys; the world alone supplies travel",
  (name) => {
    const speed = footSpeed[name],
      run = name === "run";
    const gait = compilePedestrian(actor.rig),
      stride = gait.stride(speed);
    const sole = soleProbes();
    const ankle = actor.rig.joints.findIndex((j) => j.id === "leftFoot");
    const plant: MotionVec[] = [];
    let air = 0,
      peak = 0;
    for (let i = 0; i < 64; i++) {
      const z = (i * stride) / 64;
      const pose = world(gait(z, speed, 0), z);
      const floor = sole(pose);
      expect(floor).toBeGreaterThan(-0.002);
      if (floor > 0.01) air++;
      const foot = pose[ankle];
      if (!foot) throw Error("Missing left ankle");
      if (i <= (run ? 4 : 14)) plant.push(foot.position);
      peak = Math.max(peak, foot.position[1]);
    }
    expect(peak).toBeGreaterThan(run ? 0.3 : 0.2);
    expect(air).toBeGreaterThanOrEqual(run ? 20 : 0);
    expect(air).toBeLessThanOrEqual(run ? 34 : 0);
    for (const axis of [0, 1, 2] as const) {
      const v = plant.map((p) => p[axis]);
      expect(Math.max(...v) - Math.min(...v)).toBeLessThan(0.002);
    }
    expect(gait.atPhase(0.25, speed, 1)).toEqual(gait(0.25 * stride, speed, 0));
  },
);

it("uses the same leg-scaled motions in gallery clips and the in-place solver", () => {
  const { joints } = actor.rig;
  const clips = previewClips(joints);
  for (const name of ["walk", "run"] as const) {
    const clip = clips.find((c) => c.id === name);
    if (!clip) throw Error("No preview");
    const { frames, duration, step } = compileLevelStride(joints, name === "run");
    expect(clip.duration).toBeCloseTo(duration, 8);
    const short = joints.map((j) => ({
      ...j,
      at: j.at.map((x) => x * 0.8) as [number, number, number],
    }));
    expect(compileLevelStride(short, name === "run").step).toBeCloseTo(0.8 * step, 8);
    for (const [i, pose] of frames.entries()) {
      for (const [index, j] of joints.entries()) {
        if (!/^(hips|left(Thigh|Shin|Foot|UpperArm|Forearm))$/.test(j.id)) continue;
        const track = clip.tracks.find((t) => t.joint === index);
        if (!track) throw Error("Missing track " + j.id);
        expect(track.rotations.slice(4 * i, 4 * i + 4)).toEqual(
          new Float32Array(pose.rotations[index] ?? []),
        );
        if (j.parent === -1)
          expect(track.translations?.slice(3 * i, 3 * i + 3)).toEqual(
            new Float32Array(pose.translations[index] ?? []),
          );
      }
    }
  }
});

it("retimes a shared step, and does not move a planted ankle when switching pace", () => {
  const gait = compilePedestrian(actor.rig);
  const index = actor.rig.joints.findIndex((j) => j.id === "leftFoot");
  const phase = 1 / 16;
  const points = [1.65, 2.4, 3.1, 3.9, 5.4].map((speed) => {
    const p = world(gait.atPhase(phase, speed, 0), phase * gait.stride(speed));
    return p[index]?.position[2] ?? NaN;
  });
  expect(Math.max(...points) - Math.min(...points)).toBeLessThan(0.003);
});

it("crosses zero signed speed continuously even halfway through recovery", () => {
  const route = compileGait(3, (t) => ({ speed: t - 1, cadence: 1 }));
  const early = footfall(route(1 - 1e-6), "left", 0.07);
  const late = footfall(route(1 + 1e-6), "left", 0.07);
  expect(early.contact).toBe(false);
  expect(late.position[2]).toBeCloseTo(early.position[2], 4);
  expect(late.turn[0]).toBeCloseTo(early.turn[0], 4);
});
