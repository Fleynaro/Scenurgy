import { type LocalPose, type MotionVec, composePoses } from "@scenurgy/asset-sdk";
import { euler } from "@scenurgy/animations-pack/kinematics";
import { compilePedestrian } from "../../apps/client/games/city/boarding";
import { easeUnit, sprintBlend } from "../../apps/client/games/city/locomotion";
import { streetGait, turnOnFoot } from "../../apps/client/games/city/street-gait";
import { stepWalk, type WalkPose } from "../../apps/client/games/city/walk";
import type { DriveGround } from "../../apps/client/games/drive/contact";
import { performer } from "../../apps/client/games/performer";

// Replay old and new policies on the same installed actor, keyboard sequence,
// ground and physics clock. No scene, renderer, mocap or internet is required.
const { rig } = await performer(true, 0);
const stride = compilePedestrian(rig);
const flat: DriveGround = {
  sample: (x, z) => ({ x, y: 0, z, nx: 0, ny: 1, nz: 0, kind: "terrain" }),
  nearby: () => {},
};
const dt = 1 / 120;
const degree = 180 / Math.PI;
const yaw = (a: MotionVec, b: MotionVec) => Math.atan2(b[2] - a[2], a[0] - b[0]);
type Frame = ReturnType<typeof streetGait>["pose"];

/** @param at - Absolute root. @param pose - Post-blend palette.
 * @returns Independently composed absolute FK, not intended contact points. */
function world(at: WalkPose, pose: Frame) {
  const root: LocalPose = { position: [at.x, at.y, at.z], rotation: euler([0, at.yaw, 0]) };
  const cache = new Map<number, LocalPose>();
  const joint = (i: number): LocalPose => {
    const saved = cache.get(i);
    if (saved) return saved;
    const bind = rig.joints[i],
      move = pose.translations[i],
      rotation = pose.rotations[i];
    if (!bind || !move || !rotation) throw RangeError("Invalid FK sample");
    const parent = rig.joints[bind.parent];
    const delta = (k: 0 | 1 | 2) => bind.at[k] + move[k] - (parent?.at[k] ?? 0);
    const result = composePoses(parent ? joint(bind.parent) : root, {
      position: [delta(0), delta(1), delta(2)],
      rotation,
    });
    cache.set(i, result);
    return result;
  };
  return (name: string) => joint(rig.joints.findIndex((j) => j.id === name)).position;
}

/** @param goal - Requested turn in degrees, zero selects a repeated Shift ramp.
 * @param revised - Use the current footwork policy rather than the old instantaneous velocity.
 * @returns Diagnostics in absolute time, degrees and millimetres. A baseline
 * turning faster by changing velocity independently of facing is not a win. */
function measure(goal: number, revised: boolean) {
  const gait = streetGait(rig);
  let at: WalkPose = { x: 0, y: 0, z: 0, yaw: 0 };
  let sprint = goal ? 1 : 0;
  let phase = 0,
    previousPhase = 0,
    previous = world(at, gait.pose);
  let maxSlip = 0,
    speedFloor = Infinity,
    yawTime = 0,
    offset = 0;
  let heightFloor = Infinity,
    heightPeak = -Infinity,
    lateral = 0,
    drift = 0,
    count = 0;
  const start = 96;
  for (let i = 0; i < 330; i++) {
    const heading = i < start ? 0 : goal / degree;
    const running = !!goal || (i >= start && i < 215);
    sprint = sprintBlend(sprint, running, dt);
    const pace = 1.65 + easeUnit(sprint) * 3.75;
    const input = { yaw: heading, forward: 1, right: 0, pace, running };
    const next = stepWalk(flat, at, revised ? turnOnFoot(at, input, dt) : input, dt);
    const dx = next.x - at.x,
      dz = next.z - at.z;
    if (revised) {
      gait.step(at, next, dt, undefined);
      phase = gait.phase;
    } else {
      phase = (phase + Math.hypot(dx, dz) / stride.stride(next.speed)) % 1;
    }
    const frame = revised ? gait.pose : stride.atPhase(phase, next.speed, (i + 1) * dt);
    const fk = world(next, frame);
    if (i >= start && i < (goal ? start + 115 : 300)) {
      lateral = Math.max(lateral, Math.abs(dx * Math.cos(next.yaw) - dz * Math.sin(next.yaw)) / dt);
      if (Math.abs(next.yaw - heading) > 1e-5) yawTime = (i - start + 1) * dt;
      speedFloor = Math.min(speedFloor, next.speed);
      const h = (fk("leftThigh")[1] + fk("rightThigh")[1]) / 2;
      heightFloor = Math.min(heightFloor, h);
      heightPeak = Math.max(heightPeak, h);
      const delta =
        yaw(fk("leftThigh"), fk("rightThigh")) - yaw(fk("leftUpperArm"), fk("rightUpperArm"));
      offset = Math.max(offset, Math.abs(Math.atan2(Math.sin(delta), Math.cos(delta))));
      for (const [name, mid] of [
        ["leftFoot", 0],
        ["rightFoot", 0.5],
      ] as const) {
        const flatPhase = (p: number) => Math.abs(p - mid - Math.round(p - mid)) < 0.069;
        if (!flatPhase(phase) || !flatPhase(previousPhase)) continue;
        const a = previous(name),
          b = fk(name);
        const slip = Math.hypot(b[0] - a[0], b[2] - a[2]);
        maxSlip = Math.max(maxSlip, slip);
        drift += slip;
        count++;
      }
    }
    at = next;
    previous = fk;
    previousPhase = phase;
  }
  return {
    facing_ms: yawTime * 1000,
    max_lateral_m_s: lateral,
    minimum_speed_m_s: speedFloor,
    pelvis_range_cm: 100 * (heightPeak - heightFloor),
    girdle_offset_deg: degree * offset,
    flat_pairs: count,
    mean_flat_mm_tick: (1000 * drift) / count,
    peak_flat_mm_tick: 1000 * maxSlip,
  };
}

for (const goal of [0, 45, -45, 90, -90, 180, -180]) {
  const trial = goal ? "turn" + String(goal) : "walkRunWalk";
  process.stdout.write(
    JSON.stringify({ trial, before: measure(goal, false), after: measure(goal, true) }) + "\n",
  );
}
