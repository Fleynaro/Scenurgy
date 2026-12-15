import { beforeAll, expect, it } from "vitest";
import { composePoses, type LocalPose } from "@scenurgy/asset-sdk";
import { euler, turnStride } from "@scenurgy/animations-pack/kinematics";
import { performer, type Performer } from "../../../apps/client/games/performer";
import { easeUnit, sprintBlend } from "../../../apps/client/games/city/locomotion";
import { streetGait, turnOnFoot } from "../../../apps/client/games/city/street-gait";
import { parkedBlock, stepWalk, type WalkPose } from "../../../apps/client/games/city/walk";
import type { DriveGround } from "../../../apps/client/games/drive/contact";

let actor: Performer;
beforeAll(async () => {
  actor = await performer(true, 0);
});
const dt = 1 / 120;
const start: WalkPose = { x: -92531, z: 83936, y: 0, yaw: 0 };
const plain: DriveGround = {
  sample: (x, z) => ({ x, y: 0, z, nx: 0, ny: 1, nz: 0, kind: "terrain" }),
  nearby: () => {},
};
const walk = { forward: 1, right: 0, running: false, pace: 1.65, yaw: 0 };
type Palette = ReturnType<typeof streetGait>["pose"];

/** Independent SDK composition, including the world transform, not the IK goals. */
function position(at: WalkPose, pose: Palette, id: string) {
  const joints = actor.rig.joints;
  const world: LocalPose = { position: [at.x, at.y, at.z], rotation: euler([0, at.yaw, 0]) };
  function bone(i: number): LocalPose {
    const bind = joints[i],
      shift = pose.translations[i],
      rotation = pose.rotations[i];
    if (!bind || !shift || !rotation) throw RangeError("Missing joint: " + id);
    const parent = joints[bind.parent];
    const axis = (k: 0 | 1 | 2) => bind.at[k] - (parent?.at[k] ?? 0) + shift[k];
    return composePoses(parent ? bone(bind.parent) : world, {
      position: [axis(0), axis(1), axis(2)],
      rotation,
    });
  }
  return bone(joints.findIndex((j) => j.id === id)).position;
}

it("keeps both supports in absolute metres across the Shift ramps without changing stride clocks", () => {
  let at = start,
    sprint = 0;
  const gait = streetGait(actor.rig);
  let samples = 0,
    maxSlip = 0,
    left = 0,
    right = 0;
  for (let i = 0; i < 360; i++) {
    const previous = gait.pose,
      before = gait.phase;
    sprint = sprintBlend(sprint, i >= 86 && i < 240, dt);
    const pace = 1.65 + easeUnit(sprint) * 3.75;
    const next = stepWalk(plain, at, turnOnFoot(at, { ...walk, pace }, dt), dt);
    gait.step(at, next, dt, undefined);
    const delta = (gait.phase + 1 - before) % 1;
    expect(delta).toBeGreaterThan(0);
    expect(delta).toBeLessThan(0.04);
    if (sprint > 0 && sprint < 1) {
      for (const [side, centre] of [
        ["leftFoot", 0],
        ["rightFoot", 0.5],
      ] as const) {
        // This central interval is flat for BOTH source cycles.
        const flat = (p: number) => Math.abs(p - centre - Math.round(p - centre)) < 0.069;
        if (!flat(before) || !flat(gait.phase)) continue;
        const a = position(at, previous, side),
          b = position(next, gait.pose, side);
        maxSlip = Math.max(maxSlip, Math.hypot(b[0] - a[0], b[2] - a[2]));
        if (centre) right++;
        else left++;
        samples++;
      }
    }
    at = next;
  }
  expect(samples).toBeGreaterThan(10);
  expect(Math.min(left, right)).toBeGreaterThan(1);
  expect(maxSlip).toBeLessThan(0.003);
});

it.each([45, -45, 90, -90, 180, -180])("loads a step into a %i° change of course", (degrees) => {
  const yaw = (degrees * Math.PI) / 180;
  const gait = streetGait(actor.rig);
  let at = start,
    lift = 0,
    brace = 0,
    stationary = 0;
  let planted = 0;
  for (let i = 0; i < 120; i++) {
    const next = stepWalk(plain, at, turnOnFoot(at, { ...walk, yaw }, dt), dt);
    expect(Math.abs(next.yaw - at.yaw)).toBeLessThanOrEqual(dt * 5.7 + 1e-9);
    const before = gait.pose;
    gait.step(at, next, dt, undefined);
    if (next.yaw !== at.yaw) {
      const offset = Math.hypot(next.x - at.x, next.z - at.z);
      if (offset < 1e-6) stationary++;
      else {
        // Movement is aligned with the accepted body, not the final camera yaw.
        const lateral = (next.x - at.x) * Math.cos(next.yaw) - (next.z - at.z) * Math.sin(next.yaw);
        expect(Math.abs(lateral)).toBeLessThan(1e-8);
      }
      brace = Math.max(
        brace,
        (actor.rig.joints.find((j) => j.id === "hips")?.at[1] ?? 0) -
          position(next, gait.pose, "hips")[1],
      );
      for (const id of ["rightFoot", "leftFoot"]) {
        const a = position(at, before, id),
          b = position(next, gait.pose, id);
        const rise = b[1] - (actor.rig.joints.find((j) => j.id === id)?.at[1] ?? 0);
        lift = Math.max(lift, rise);
        if (Math.abs(rise) < 0.015 && Math.hypot(b[0] - a[0], b[2] - a[2]) < 0.002) planted++;
      }
    }
    at = next;
  }
  expect(at.yaw).toBeCloseTo(yaw, 6);
  expect(planted).toBeGreaterThan(2);
  expect(brace).toBeGreaterThan(0.02);
  if (Math.abs(degrees) === 180) {
    expect(stationary).toBeGreaterThan(12);
    expect(lift).toBeGreaterThan(0.05);
  }
});

it("takes the short way across the ±π seam, keeps the capsule sweep and clears old contacts", () => {
  const command = turnStride(Math.PI - 0.03, -Math.PI + 0.03, dt);
  expect(command.yaw).toBeGreaterThan(Math.PI);
  expect(command.pace).toBe(1);
  const wall = parkedBlock(
    "wall",
    { ...start, x: start.x + 1, yaw: Math.PI / 2 },
    { halfWidth: 10, halfLength: 0.025, height: 4 },
  );
  const gait = streetGait(actor.rig),
    other = streetGait(actor.rig);
  let at = start,
    blocked = 0;
  for (let i = 0; i < 180; i++) {
    const intent = turnOnFoot(at, { ...walk, yaw: Math.PI / 2 }, dt);
    const next = stepWalk(plain, at, intent, dt, [wall]);
    gait.step(at, next, dt, undefined);
    if (next.blocked) blocked++;
    at = next;
  }
  expect(blocked).toBeGreaterThan(10);
  expect(at.x - start.x).toBeLessThan(0.7);
  expect(other.phase).toBe(0);
  gait.reset();
  expect(gait.pose).toEqual(other.pose);
  const jump = { ...walk, jump: true, yaw: Math.PI };
  expect(turnOnFoot(at, jump, dt)).toBe(jump);
  expect(turnOnFoot({ ...at, elevated: { ground: 0, vy: 0 } }, walk, dt)).toBe(walk);
});

it.each([45, -45, 90, -90, 180, -180])(
  "keeps the midstance marker stable through a sprint turn of %i°",
  (angle) => {
    const gait = streetGait(actor.rig);
    let at: WalkPose = { x: 0, y: 0, z: 0, yaw: 0 };
    let peak = 0,
      pairs = 0;
    for (let i = 0; i < 212; i++) {
      const input = {
        ...walk,
        pace: 5.4,
        running: true,
        yaw: i < 96 ? 0 : (angle * Math.PI) / 180,
      };
      const next = stepWalk(plain, at, turnOnFoot(at, input, dt), dt);
      const prior = gait.pose,
        before = gait.phase;
      gait.step(at, next, dt, undefined);
      if (i >= 96) {
        for (const [id, mid] of [
          ["leftFoot", 0],
          ["rightFoot", 0.5],
        ] as const) {
          const stable = (phase: number) => Math.abs(phase - mid - Math.round(phase - mid)) < 0.069;
          if (!stable(before) || !stable(gait.phase)) continue;
          const a = position(at, prior, id),
            b = position(next, gait.pose, id);
          peak = Math.max(peak, Math.hypot(b[0] - a[0], b[2] - a[2]));
          pairs++;
        }
      }
      at = next;
    }
    expect(pairs).toBeGreaterThan(10);
    expect(peak).toBeLessThan(0.003);
  },
);
