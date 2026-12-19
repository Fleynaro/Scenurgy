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
  const input = new FlightInputs("legacy");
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
      // Manual roll is intentionally slower than powered Alt. Wait for
      // the same meaningful local twist to test the axis, not its duration.
      const after = tick(140).rotation;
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
  it("does not steer on Q/E, arrow keys or replay forgotten gestures", () => {
    const { input, tick } = flight();
    for (const key of ["KeyQ", "KeyE", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"])
      expect(input.key(key, true)).toBe(false);
    expect(tick(30).rotation).toEqual({ x: 0, y: 0, z: 0, w: 1 });
    input.steer(0.2, -0.2);
    input.key("ShiftRight", true);
    input.press("brake", true);
    input.clear();
    expect(tick(60)).toMatchObject({ speed: 0, rotation: { x: 0, y: 0, z: 0, w: 1 } });
  });
  it("boosts at rest; S and Space override held thrust and boost without reversing", () => {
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
    expect(tick(60).velocity.z).toBe(0);
    input.key("KeyS", false);
    input.key("KeyW", true);
    // Half a second at requested boost includes a finite spool ramp.
    const accelerating = tick(60).velocity.z;
    expect(accelerating).toBeGreaterThan(67);
    expect(accelerating).toBeLessThan(80);
    input.key("KeyS", true);
    expect(input.sample()).toMatchObject({ boost: false, throttle: 0, brake: true });
    const atRest = tick(240);
    expect(atRest.speed).toBe(0);
    expect(tick(240).position).toEqual(atRest.position);
  });
  it("turns at cruise on mouse input with or without held throttle", () => {
    const { input, tick } = flight();
    input.key("KeyW", true);
    tick(240);
    input.steer(-0.18, 0);
    const p = tick(120);
    expect(Math.atan2(p.velocity.x, p.velocity.z)).toBeCloseTo(0.18 * Math.PI, 1);
    expect(p.speed).toBeCloseTo(profile.speedLimit, 5);
    input.key("KeyW", false);
    input.steer(0.18, 0);
    const back = tick(240);
    expect(back.velocity.x).toBeCloseTo(0, 4);
    expect(back.velocity.z).toBeCloseTo(profile.speedLimit, 4);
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
      expect(camera.rotationQuaternion?.y ?? Number.NaN).toBeGreaterThan(0.2);
      eyes.hold(false);
      eyes.frame(pose, 1);
      expect(camera.rotationQuaternion?.y ?? Number.NaN).toBeCloseTo(0);
    } finally {
      engine.dispose();
    }
  });
});

function forward(q: { x: number; y: number; z: number; w: number }) {
  return new Vector3(0, 0, 1).applyRotationQuaternion(new Quaternion(q.x, q.y, q.z, q.w));
}

it("preserves a queued turn and path through 90° and inverted roll", () => {
  function fly(bank: boolean) {
    const { input, tick } = flight();
    input.key("KeyW", true);
    if (bank) input.key("KeyD", true);
    // Cross 90 degrees even at the reduced manual bank rate.
    const rolled = tick(430);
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
    input.key("KeyW", true);
    let up = Vector3.Up(),
      peak = 0;
    for (let i = 0; i < 295; i++) {
      input.steer(0, -0.01);
      tick(1);
      const pose = world.sample(0.5)[0];
      if (!pose?.steering) throw Error("Missing steering frame");
      eyes.frame(pose, step);
      camera.getViewMatrix(true);
      const look = camera.getTarget().subtract(camera.position).normalize();
      const nose = forward(pose.rotation);
      expect(Vector3.Distance(look, nose)).toBeLessThan(1e-5);
      expect(Vector3.Distance(look, forward(pose.steering))).toBeLessThan(1e-5);
      // Switching to the actual seat removes chase roll lag immediately.
      if (i !== 81) expect(Vector3.Dot(up, camera.upVector)).toBeGreaterThan(0.999);
      up = camera.upVector.clone();
      peak = Math.max(peak, nose.y);
      if (i === 80 || i === 180) eyes.cycle();
    }
    expect(peak).toBeGreaterThan(0.9999);
  } finally {
    engine.dispose();
  }
});

it("projects the actual travel vector at the screen centre while pitching, braking and rolling", () => {
  const engine = new NullEngine();
  try {
    const scene = new Scene(engine);
    scene.useRightHandedSystem = true;
    const camera = new TargetCamera("test", Vector3.Zero(), scene);
    const eyes = new FlightCamera(camera, [2, 1, 4], [0, 0, 0], [0.1, 0.2, 0.5]);
    const { input, tick, world } = flight();
    input.key("KeyW", true);
    tick(200);
    input.key("KeyW", false);
    input.steer(-0.12, -0.08);
    input.key("KeyD", true);
    for (let i = 0; i < 480; i++) {
      if (i === 250 || i === 355) eyes.cycle();
      if (i === 395) input.key("KeyS", true);
      if (i % 48 === 1) input.steer(0.06, -0.11, eyes.screenBank);
      tick(1);
      const pose = world.sample(0.42)[0];
      const start = world.sample(0)[0]?.position;
      const end = world.sample(1)[0];
      if (!start || !end) throw Error("Missing swept segment");
      const interval = new Vector3(
        end.position.x - start.x,
        end.position.y - start.y,
        end.position.z - start.z,
      );
      expect(Vector3.Dot(interval.normalize(), forward(end.rotation))).toBeCloseTo(1, 9);
      if (!pose) throw Error("Missing pilot");
      eyes.frame(pose, step);
      if (i % 9 !== 0) continue;
      scene.render();
      const { x, y, z } = pose.velocity;
      const ray = new Vector3(x, y, z).normalize();
      expect(Vector3.Dot(ray, forward(pose.rotation))).toBeCloseTo(1, 10);
      const ndc = Vector3.TransformCoordinates(
        ray.scale(800).add(camera.position),
        scene.getTransformMatrix(),
      );
      expect(ndc.x).toBeCloseTo(0, 5);
      expect(ndc.y).toBeCloseTo(0, 5);
      expect(ndc.z).toBeGreaterThan(0);
      expect(ndc.z).toBeLessThan(1);
    }
  } finally {
    engine.dispose();
  }
});

it("lags then catches up through multiple rolls, and maps the next mouse flick to the visible right", () => {
  const engine = new NullEngine();
  try {
    const scene = new Scene(engine);
    scene.useRightHandedSystem = true;
    const camera = new TargetCamera("test", Vector3.Zero(), scene);
    const eyes = new FlightCamera(camera, [2, 1, 4], [0, 0, 0]);
    const { input, tick } = flight();
    eyes.frame(tick(0), 0);
    const before = camera.position.length();
    input.key("KeyD", true);
    input.key("KeyW", true);
    let prior = 0;
    // Keep the full orbit assertion despite the slower Classic A/D rate.
    for (let i = 0; i < 1700; i++) {
      const pose = tick(1);
      eyes.frame(pose, step);
      expect(eyes.screenBank).toBeGreaterThan(prior);
      expect(eyes.screenBank).toBeLessThan(pose.bank ?? 0);
      expect(eyes.screenBank - prior).toBeLessThan(0.013);
      prior = eyes.screenBank;
    }
    expect(prior).toBeGreaterThan(2 * Math.PI);
    expect(camera.position.length()).toBeGreaterThan(1.06 * before);
    expect(camera.position.length()).toBeLessThan(1.15 * before);
    scene.render();
    const fromView = scene.getTransformMatrix().clone();
    const fromEye = camera.position.clone();
    input.steer(0.08, 0, eyes.screenBank);
    const turning = tick(25);
    eyes.frame(turning, 25 * step);
    input.key("KeyD", false);
    for (let i = 0; i < 240; i++) eyes.frame(tick(1), step);
    const settled = tick(0);
    expect(eyes.screenBank).toBeCloseTo(settled.bank ?? 0, 6);
    const moved = Vector3.TransformCoordinates(
      forward(settled.rotation).scale(800).add(fromEye),
      fromView,
    );
    expect(moved.x).toBeGreaterThan(0.01);
    expect(moved.y).toBeCloseTo(0, 5);
    const coast = tick(120);
    expect(coast.rotation).toEqual(settled.rotation);
    const delta = new Vector3(
      coast.position.x - settled.position.x,
      coast.position.y - settled.position.y,
      coast.position.z - settled.position.z,
    );
    expect(Vector3.Dot(delta.normalize(), forward(coast.rotation))).toBeCloseTo(1, 9);
  } finally {
    engine.dispose();
  }
});
