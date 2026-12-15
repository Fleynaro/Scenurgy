import { describe, expect, it } from "vitest";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Scene } from "@babylonjs/core/scene";
import { TargetCamera } from "@babylonjs/core/Cameras/targetCamera";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { DriveCamera } from "../../apps/client/games/drive/camera";
import type { DriveGround } from "../../apps/client/games/drive/contact";

const street: DriveGround = {
  sample: (x, z) => ({ x, z, y: 0, nx: 0, ny: 1, nz: 0, kind: "road" }),
  nearby: () => {},
};

const pedestrian = { height: 1.74, halfLength: 0.28, halfWidth: 0.28 };
const sedan = { height: 1.48, halfLength: 2.2, halfWidth: 0.91 };
const truck = { height: 3.8, halfLength: 6, halfWidth: 1.2 };

/** @param eye - Production right-handed TargetCamera.
 * @returns World Y projected on the screen's up and forward axes. This
 * measures what is actually rendered rather than the requested tilt. */
function sight(eye: TargetCamera) {
  const up = Vector3.TransformNormal(Vector3.Up(), eye.getViewMatrix(true));
  expect(up.y).toBeGreaterThan(0);
  expect(up.x).toBeCloseTo(0, 5);
  return -up.z;
}

describe("City sandbox and Test drive pitch", () => {
  it.each([
    ["On foot", pedestrian, 0],
    ["Chase", sedan, 0],
    ["Cockpit", sedan, 1],
    ["Hood", sedan, 2],
    ["Overhead", truck, 3],
  ] as const)(
    "looks both ways without inverting or accumulating excess input in %s",
    (_, rig, cycles) => {
      const engine = new NullEngine();
      const scene = new Scene(engine);
      scene.useRightHandedSystem = true;
      try {
        const eye = new TargetCamera("Driver", Vector3.Zero(), scene);
        const camera = new DriveCamera(eye, rig, [-0.38, 1.2, 0.2]);
        for (let i = 0; i < cycles; i++) camera.cycle();
        const p = { x: 768, y: 0, z: -256, yaw: 0.57, pitch: 0, speed: 0 };
        const frame = () => {
          camera.frame(p, [768, -256], street, 1 / 60);
          expect(eye.position.y).toBeGreaterThanOrEqual(0.45);
          return sight(eye);
        };
        const neutral = frame();
        camera.turn(0.12, -10);
        const sky = frame();
        expect(sky).toBeGreaterThan(0.995);
        const heading = camera.heading(p.yaw);
        camera.turn(0, 1 / 600);
        expect(frame()).toBeLessThan(sky);
        camera.turn(0, 10);
        const ground = frame();
        expect(ground).toBeLessThan(-0.995);
        camera.turn(0, -1 / 600);
        expect(frame()).toBeGreaterThan(ground);
        expect(camera.heading(p.yaw)).toBe(heading);
        camera.reset();
        expect(frame()).toBeCloseTo(neutral, 5);
      } finally {
        scene.dispose();
        engine.dispose();
      }
    },
  );

  it("continues pitching when the arm hits a wall or the ground without changing walk heading", () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    scene.useRightHandedSystem = true;
    try {
      const eye = new TargetCamera("Walker", Vector3.Zero(), scene);
      const camera = new DriveCamera(eye, pedestrian);
      const p = { x: 256, y: 0, z: -128, yaw: 0, pitch: 0, speed: 0 };
      const wall: DriveGround = {
        ...street,
        nearby: (_x, _z, _radius, visit) => {
          visit({
            id: "wall",
            x: 258,
            z: -128,
            halfWidth: 0.25,
            halfLength: 3,
            yMin: 0,
            yMax: 6,
            yaw: 0,
          });
        },
      };
      camera.turn(0.25, 0);
      let previous = -1;
      // One continuous 87% canvas-height sweep reaches the pedestrian pole.
      for (let i = 0; i < 30; i++) {
        camera.turn(0, -0.87 / 30);
        camera.frame(p, [256, -128], wall, 1 / 60);
        const y = sight(eye);
        expect(y).toBeGreaterThan(previous);
        previous = y;
        expect(eye.position.x).toBeLessThan(1.75);
        expect(eye.position.z).toBeCloseTo(0, 5);
        expect(eye.position.y).toBeGreaterThan(0.45);
      }
      expect(previous).toBeGreaterThan(0.995);
      expect(camera.heading(p.yaw)).toBeCloseTo(-Math.PI / 2);
      camera.frame(p, [320, -128], street, 2);
      expect(eye.position.x + 64).toBeGreaterThan(4);
      expect(sight(eye)).toBeCloseTo(previous, 5);
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });
});
