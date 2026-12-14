import { TargetCamera } from "@babylonjs/core/Cameras/targetCamera";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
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
  return { input, tick };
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
  it("keeps independent keyboard yaw and roll and supersedes stale relative gesture input", () => {
    for (const [code, sign] of [
      ["KeyA", 1],
      ["KeyD", -1],
    ] as const) {
      const { input, tick } = flight();
      input.steer(sign * 0.2, 0);
      input.key(code, true);
      expect(tick(30).rotation.y * sign).toBeGreaterThan(0.12);
      input.key(code, false);
      expect(input.sample(step, profile.turnRate).yaw).toBe(0);
      input.key(sign > 0 ? "KeyE" : "KeyQ", true);
      expect(tick(30).rotation.z * sign).toBeGreaterThan(0.12);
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
    input.key("KeyD", true);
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
