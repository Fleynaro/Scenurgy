import { TargetCamera } from "@babylonjs/core/Cameras/targetCamera";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Scene } from "@babylonjs/core/scene";
import { describe, expect, it } from "vitest";
import { FixedClock } from "../../apps/client/games/clock";
import { FlightCamera } from "../../apps/client/games/space/camera";
import { FlightInputs } from "../../apps/client/games/space/controls";
import { SpaceFlight } from "../../apps/client/games/space/physics";

const profile = { thrust: 80, speedLimit: 140, turnRate: 1.5, mass: 1, emission: { period: 0.1 } };
const step = 1 / 120;

/** @param turnRate - Radians/second from a simulated fast or slow hull.
 * @returns The same fixed-tick input-to-flight boundary as the viewport. */
function flight(turnRate = profile.turnRate) {
  const input = new FlightInputs();
  const world = new SpaceFlight([
    {
      id: "player",
      position: { x: 0, y: 0, z: 0 },
      half: { x: 2, y: 1, z: 5 },
      profile: { ...profile, turnRate },
    },
  ]);
  function tick(n: number) {
    for (let i = 0; i < n; i++) world.step(step, input.sample(step, turnRate));
    const pose = world.sample()[0];
    if (!pose) throw Error("Missing player");
    return pose;
  }
  return { input, tick, world };
}

describe("flight controls through the fixed clock", () => {
  it("steers the ship, not just the camera, and spends the same motion once at every presentation rate", () => {
    function run(fps: number) {
      const { input, tick } = flight();
      const clock = new FixedClock();
      input.steer(-0.125, 0);
      for (let i = 0; i < fps; i++) {
        input.sample(); // drawing a HUD must not consume pointer motion
        clock.advance(1 / fps, () => {
          tick(1);
        });
      }
      return tick(120).rotation;
    }
    const q = run(30);
    expect(q.y).toBeCloseTo(Math.sin(Math.PI / 16), 5);
    expect(run(60)).toEqual(q);
    expect(run(240)).toEqual(q);
  });
  it("uses local screen signs, respects a slow ship's authority and settles after a large flick", () => {
    const { input, tick } = flight(0.5);
    input.steer(2, -2);
    const q = tick(240).rotation;
    expect(q.x).toBeLessThan(-0.05);
    expect(q.y).toBeLessThan(-0.05);
    expect(Math.acos(q.w) * 2).toBeLessThan(0.22);
    expect(tick(120).rotation).toEqual(q);
  });
  it("banks around the current nose, not world Z, with A/D and touch roll", () => {
    for (const [key, action, sign] of [
      ["KeyA", "rollLeft", -1],
      ["KeyD", "rollRight", 1],
    ] as const) {
      const { input, tick } = flight();
      input.steer(-0.12, 0.08);
      const before = tick(240).rotation;
      input.key(key, true);
      expect(input.sample()).toMatchObject({ yaw: 0, pitch: 0, roll: sign });
      input.press(action, true);
      input.key(key, false);
      expect(input.sample().roll).toBe(sign);
      const after = tick(45).rotation;
      // Relative attitude isolates the local twist even after pitching and
      // yawing away from world axes. Its forward axis must be unchanged.
      const local = new Quaternion(before.x, before.y, before.z, before.w)
        .conjugate()
        .multiply(new Quaternion(after.x, after.y, after.z, after.w));
      expect(local.x).toBeCloseTo(0, 6);
      expect(local.y).toBeCloseTo(0, 6);
      expect(local.z * sign).toBeGreaterThan(0.2);
      input.press(action, false);
      expect(input.sample().roll).toBe(0);
    }
  });
  it("allows mouse steering throughout A/D roll without discarding either gesture", () => {
    const { input, tick } = flight();
    input.steer(-0.08, 0);
    input.key("KeyD", true);
    input.steer(0, -0.05);
    const q = tick(20).rotation;
    expect(q.x).toBeLessThan(-0.01);
    expect(q.y).toBeGreaterThan(0.01);
    expect(q.z).toBeGreaterThan(0.01);
  });
  it("uses Q/E and the arrow keys for yaw and supersedes stale relative gesture input", () => {
    for (const [code, sign] of [
      ["KeyQ", 1],
      ["KeyE", -1],
      ["ArrowLeft", 1],
      ["ArrowRight", -1],
    ] as const) {
      const { input, tick } = flight();
      input.steer(sign * 0.2, 0);
      input.key(code, true);
      const q = tick(30).rotation;
      expect(q.y * sign).toBeGreaterThan(0.12);
      expect(q.z).toBe(0);
      input.key(code, false);
      expect(input.sample(step, profile.turnRate).yaw).toBe(0);
    }
    const { input, tick } = flight();
    input.steer(0.2, -0.2);
    input.key("ShiftRight", true);
    input.press("down", true);
    input.clear();
    expect(tick(60)).toMatchObject({ speed: 0, rotation: { x: 0, y: 0, z: 0, w: 1 } });
  });
  it("boosts at rest, supports reverse and brakes against held boost to a full stop", () => {
    const normal = flight();
    normal.input.key("KeyW", true);
    const { input, tick } = flight();
    input.key("ShiftRight", true);
    expect(tick(60).speed).toBeCloseTo(2 * normal.tick(60).speed, 5);
    input.key("Space", true);
    expect(input.sample()).toMatchObject({ boost: false, throttle: 0, brake: true });
    expect(tick(60).speed).toBeLessThan(3);
    expect(tick(120).speed).toBe(0);
    input.key("Space", false);
    input.key("KeyS", true);
    expect(tick(60).velocity.z).toBeCloseTo(-80, 5);
  });
  it("bends powered travel toward the nose without carrying that assist into free drift", () => {
    const { input, tick } = flight();
    input.key("KeyW", true);
    tick(240);
    input.steer(-0.18, 0);
    const p = tick(120);
    expect(Math.atan2(p.velocity.x, p.velocity.z)).toBeCloseTo(0.18 * Math.PI, 1);
    expect(p.speed).toBeCloseTo(profile.speedLimit, 5);
    input.key("KeyW", false);
    input.key("KeyE", true);
    expect(tick(120).velocity).toEqual(p.velocity);
  });
  it("lets a stationary pilot look around and returns to the nose after releasing free look", () => {
    const engine = new NullEngine();
    try {
      const scene = new Scene(engine);
      scene.useRightHandedSystem = true;
      const camera = new TargetCamera("test", Vector3.Zero(), scene);
      const eyes = new FlightCamera(camera, [1, 1, 1], [0, 0, 0], [0, 0, 0.1]);
      const pose = flight().tick(0);
      eyes.hold(true);
      eyes.turn(0.1, -0.1);
      eyes.frame(pose, 1);
      expect(camera.position.x).toBeGreaterThan(1);
      eyes.hold(false);
      eyes.frame(pose, 1);
      expect(camera.position.x).toBeCloseTo(0);
      eyes.cycle();
      eyes.hold(true);
      eyes.turn(-0.1, 0.1);
      eyes.frame(pose, 1);
      expect(camera.rotationQuaternion.y).toBeGreaterThan(0.2);
      eyes.hold(false);
      eyes.frame(pose, 1);
      expect(camera.rotationQuaternion.y).toBeCloseTo(0);
    } finally {
      engine.dispose();
    }
  });
});

function forward(q: { x: number; y: number; z: number; w: number }) {
  return new Vector3(0, 0, 1).applyRotationQuaternion(new Quaternion(q.x, q.y, q.z, q.w));
}

it("steers, accelerates and redirects drift identically through 90° and inverted roll", () => {
  function fly(bank: boolean) {
    const { input, tick } = flight();
    input.key("KeyW", true);
    if (bank) input.key("KeyD", true);
    const rolled = tick(152);
    if (bank) expect(rolled.rotation.z).toBeGreaterThan(Math.SQRT1_2);
    input.steer(-0.11, 0.087);
    const turning = tick(40);
    const steady = tick(140);
    return { turning, steady };
  }
  const straight = fly(false),
    banked = fly(true);
  for (const key of ["turning", "steady"] as const) {
    const a = straight[key],
      b = banked[key];
    expect(Vector3.Distance(forward(a.rotation), forward(b.rotation))).toBeLessThan(1e-8);
    for (const axis of ["x", "y", "z"] as const) {
      expect(a.velocity[axis]).toBeCloseTo(b.velocity[axis], 7);
      expect(a.position[axis]).toBeCloseTo(b.position[axis], 7);
    }
  }
  const { velocity, rotation } = banked.turning;
  const travel = new Vector3(velocity.x, velocity.y, velocity.z).normalize();
  expect(Vector3.Dot(travel, forward(rotation))).toBeGreaterThan(0.997);
});

it("keeps the camera, hull nose and steering frame parallel through vertical, even between ticks", () => {
  const engine = new NullEngine();
  try {
    const scene = new Scene(engine);
    scene.useRightHandedSystem = true;
    const camera = new TargetCamera("flight", Vector3.Zero(), scene);
    const eyes = new FlightCamera(camera, [1, 1, 2], [0, 0, 0], [0, 0.2, 0.6]);
    const { input, tick, world } = flight();
    input.key("KeyA", true);
    input.key("ArrowUp", true);
    let up = Vector3.Up(),
      peak = 0;
    for (let i = 0; i < 295; i++) {
      tick(1);
      const pose = world.sample(0.5)[0];
      if (!pose?.steering) throw Error("Missing steering frame");
      eyes.frame(pose, step);
      camera.getViewMatrix(true);
      const look = camera.getTarget().subtract(camera.position).normalize();
      const nose = forward(pose.rotation);
      expect(Vector3.Distance(look, nose)).toBeLessThan(1e-5);
      expect(Vector3.Distance(look, forward(pose.steering))).toBeLessThan(1e-5);
      expect(Vector3.Dot(up, camera.upVector)).toBeGreaterThan(0.999);
      up = camera.upVector.clone();
      peak = Math.max(peak, nose.y);
      if (i === 80 || i === 180) eyes.cycle();
    }
    expect(peak).toBeGreaterThan(0.9999);
  } finally {
    engine.dispose();
  }
});

it("brakes lateral drift even beyond a right-angle turn but never snaps reverse momentum", () => {
  const { input, tick } = flight();
  input.key("KeyW", true);
  const coast = tick(240);
  input.key("KeyW", false);
  input.key("KeyQ", true);
  tick(149);
  input.key("KeyQ", false);
  const sideways = tick(120);
  expect(sideways.velocity).toEqual(coast.velocity);
  input.key("KeyW", true);
  const redirected = tick(27);
  const nose = forward(redirected.rotation);
  const { x, y, z } = redirected.velocity;
  const velocity = new Vector3(x, y, z);
  expect(Vector3.Cross(velocity, nose).length()).toBeLessThan(2);
  expect(Vector3.Dot(velocity, nose)).toBeLessThan(0);
  expect(tick(120).velocity.x).toBeGreaterThan(0);
});
