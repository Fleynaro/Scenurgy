import { beforeAll, expect, it } from "vitest";
import { composePoses, type LocalPose } from "@scenurgy/asset-sdk";
import { euler } from "@scenurgy/animations-pack/kinematics";
import { performer, type Performer } from "../../../apps/client/games/performer";
import { compilePedestrian } from "../../../apps/client/games/city/boarding";
import { easeUnit, sprintBlend } from "../../../apps/client/games/city/locomotion";
import { streetGait } from "../../../apps/client/games/city/street-gait";
import { stepWalk, type WalkPose } from "../../../apps/client/games/city/walk";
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
    const next = stepWalk(plain, at, { ...walk, pace }, dt);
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

it.each([45, -45, 90, -90, 180, -180])("preserves the stock sprint turn through %i°", (degrees) => {
  const gait = streetGait(actor.rig);
  const stock = compilePedestrian(actor.rig);
  let at = start,
    phase = 0,
    seconds = 0;
  for (let i = 0; i < 125; i++) {
    const yaw = i < 80 ? 0 : (degrees * Math.PI) / 180;
    const next = stepWalk(plain, at, { ...walk, pace: 5.4, running: true, yaw }, dt);
    gait.step(at, next, dt, undefined);
    phase = (phase + Math.hypot(next.x - at.x, next.z - at.z) / stock.stride(next.speed)) % 1;
    seconds += dt;
    if (i === 79 || i === 80 || i === 92 || i === 107 || i === 124)
      expect(gait.pose).toEqual(stock.atPhase(phase, next.speed, seconds));
    at = next;
  }
});

it("drops support on an unavailable page and resets per actor", () => {
  const gait = streetGait(actor.rig),
    other = streetGait(actor.rig);
  const initial = stepWalk(plain, start, walk, dt);
  gait.step(start, initial, dt, undefined);
  const faster = stepWalk(plain, initial, { ...walk, pace: 1.7 }, dt);
  gait.step(initial, faster, dt, undefined);
  const unavailable = { ...plain, covers: () => false };
  const stopped = stepWalk(unavailable, faster, walk, dt);
  expect(stopped.waiting).toBe(true);
  gait.step(faster, stopped, dt, undefined);
  expect(gait.pose).toEqual(compilePedestrian(actor.rig).atPhase(gait.phase, 0, 3 * dt));
  expect(other.phase).toBe(0);
  gait.reset();
  expect(gait.pose).toEqual(other.pose);
});
