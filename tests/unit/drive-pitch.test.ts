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

/** @param eye - Right-handed Babylon view, not the controller readout.
 * @param pivot - Expected subject in origin-relative metres.
 * @returns Forward projection onto world Y, after checking that the
 * subject lies in front and within the central tenth of the viewport. */
function framed(eye: TargetCamera, pivot: Vector3) {
  const vertical = sight(eye);
  const p = Vector3.TransformCoordinates(pivot, eye.getViewMatrix());
  const halfFrame = -p.z * Math.tan(eye.fov / 2);
  expect(-p.z).toBeGreaterThan(eye.minZ);
  expect(Math.hypot(p.x, p.y)).toBeLessThan(halfFrame * 0.1);
  return vertical;
}

describe("City sandbox and Test drive pitch", () => {
  it.each([
    ["On foot", pedestrian, 0],
    ["Chase", sedan, 0],
    ["Cockpit", sedan, 1],
    ["Hood", sedan, 2],
    ["Overhead", truck, 3],
  ] as const)(
    "orbits a visible subject or looks freely from a mounted eye in %s",
    (_, rig, cycles) => {
      const engine = new NullEngine();
      const scene = new Scene(engine);
      scene.useRightHandedSystem = true;
      try {
        const eye = new TargetCamera("Driver", Vector3.Zero(), scene);
        eye.minZ = 0.055;
        const camera = new DriveCamera(eye, rig, [-0.38, 1.2, 0.2]);
        for (let i = 0; i < cycles; i++) camera.cycle();
        const p = { x: 768, y: 0, z: -256, yaw: 0.57, pitch: 0, speed: 0 };
        const focus = new Vector3(0, rig.height * 0.72, 0);
        const mounted = cycles === 1 || cycles === 2;
        const frame = () => {
          camera.frame(p, [768, -256], street, 1 / 60);
          return mounted ? sight(eye) : framed(eye, focus);
        };
        const neutral = frame();
        camera.turn(0.12, -10);
        const lowView = frame();
        if (mounted) expect(lowView).toBeGreaterThan(0.995);
        else {
          expect(lowView).toBeGreaterThan(0.15);
          expect(lowView).toBeLessThan(0.9);
          expect(eye.position.y).toBeCloseTo(0.24, 5);
          // A valid centre ray alone can still leave only the number
          // plate visible. Bound all eight corners of the subject in a
          // 4:3 view when the orbit reaches the street at default zoom.
          const view = eye.getViewMatrix();
          for (const dx of [-rig.halfWidth, rig.halfWidth]) {
            for (const dz of [-rig.halfLength, rig.halfLength]) {
              for (const y of [0, rig.height]) {
                const corner = new Vector3(
                  dx * Math.cos(p.yaw) + dz * Math.sin(p.yaw),
                  y,
                  dz * Math.cos(p.yaw) - dx * Math.sin(p.yaw),
                );
                const local = Vector3.TransformCoordinates(corner, view);
                const frame = -local.z * Math.tan(eye.fov / 2);
                expect(Math.abs(local.y)).toBeLessThan(frame);
                expect(Math.abs(local.x)).toBeLessThan(frame * (4 / 3));
              }
            }
          }
        }
        const heading = camera.heading(p.yaw);
        camera.turn(0, 1 / 600);
        expect(frame()).toBeLessThan(lowView);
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

  it("slides along the ground, over a curb and around a slope without losing the walker", () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    scene.useRightHandedSystem = true;
    try {
      const eye = new TargetCamera("Walker", Vector3.Zero(), scene);
      eye.minZ = 0.055;
      const camera = new DriveCamera(eye, pedestrian);
      const p = { x: 256, y: 0, z: -128, yaw: 0, pitch: 0, speed: 0 };
      const pivot = new Vector3(0, pedestrian.height * 0.72, 0);
      camera.turn(0, -0.37);
      camera.frame(p, [256, -128], street, 1 / 60);
      const first = framed(eye, pivot);
      const distance = eye.position.length();
      expect(eye.position.y).toBeCloseTo(0.24, 5);
      camera.turn(0, -0.16);
      camera.frame(p, [256, -128], street, 1 / 60);
      expect(eye.position.y).toBeCloseTo(0.24, 5);
      expect(eye.position.length()).toBeLessThan(distance - 0.4);
      expect(framed(eye, pivot)).toBeGreaterThan(first);

      // A submerged sample reference rejects the curb in production.
      // A raised bridge must not pull a street-level camera onto its deck.
      const level = (x: number, z: number) => (x > 256.6 ? 0.18 : 0) + (z + 128) * 0.12;
      const ramp: DriveGround = {
        ...street,
        sample(x, z, reference = 0) {
          const y = level(x, z);
          if (y > reference + 0.55) return;
          return { x, z, y: reference > 2.5 ? 3 : y, nx: 0, ny: 1, nz: -0.12, kind: "walk" };
        },
      };
      for (let i = 0; i < 60; i++) {
        camera.turn(1 / 60, 0);
        camera.frame(p, [256, -128], ramp, 1 / 60);
        const floor = level(eye.position.x + p.x, eye.position.z + p.z);
        expect(eye.position.y - floor).toBeCloseTo(0.24, 5);
        framed(eye, pivot);
      }
      expect(camera.heading(p.yaw)).toBeCloseTo(0, 5);
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });

  it("keeps a long zoomed-out arm above a rising deck with bounded local probes", () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    scene.useRightHandedSystem = true;
    try {
      const eye = new TargetCamera("Truck", Vector3.Zero(), scene);
      const camera = new DriveCamera(eye, truck);
      camera.cycle();
      camera.cycle();
      camera.zoom(1);
      camera.turn(0, -0.72);
      let samples = 0;
      const climb: DriveGround = {
        ...street,
        sample(x, z, reference = 0) {
          samples++;
          const y = -z * 0.15;
          if (y > reference + 0.55) return;
          return { x, z, y, nx: 0, ny: 1, nz: 0.15, kind: "road" };
        },
      };
      const p = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, speed: 0 };
      camera.frame(p, [0, 0], climb, 1 / 60);
      expect(samples).toBeLessThanOrEqual(17);
      expect(-eye.position.z).toBeGreaterThan(60);
      expect(eye.position.y + eye.position.z * 0.15).toBeCloseTo(0.24, 5);
      framed(eye, new Vector3(0, truck.height * 0.72, 0));
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });

  it("clips the projected arm against a wall and recovers across a page shift", () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    scene.useRightHandedSystem = true;
    try {
      const eye = new TargetCamera("Walker", Vector3.Zero(), scene);
      eye.minZ = 0.055;
      const camera = new DriveCamera(eye, pedestrian);
      const p = { x: 256, y: 0, z: -128, yaw: 0, pitch: 0, speed: 0 };
      const pivot = new Vector3(0, pedestrian.height * 0.72, 0);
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
      camera.turn(0.25, -0.62);
      camera.frame(p, [256, -128], wall, 1 / 60);
      expect(eye.position.x).toBeCloseTo(1.6);
      expect(eye.position.z).toBeCloseTo(0, 5);
      expect(eye.position.y).toBeGreaterThan(0.24);
      framed(eye, pivot);
      camera.frame(p, [320, -128], street, 1 / 60);
      pivot.x = -64;
      expect(eye.position.x + 64).toBeGreaterThan(1.6);
      expect(eye.position.x + 64).toBeLessThan(1.8);
      framed(eye, pivot);
      camera.frame(p, [320, -128], street, 2);
      expect(eye.position.x + 64).toBeGreaterThan(2.5);
      expect(eye.position.y).toBeCloseTo(0.24, 5);
      framed(eye, pivot);
      expect(camera.heading(p.yaw)).toBeCloseTo(-Math.PI / 2);
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });
});

it("keeps a rebased standing sight on the movement heading and above the soles", () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  try {
    const eye = new TargetCamera("Sight", Vector3.Zero(), scene);
    const camera = new DriveCamera(eye, pedestrian);
    const p = { x: 255, y: 7.4, z: -129, yaw: 2, pitch: 0, speed: 0 };
    camera.turn(0.09, -0.15);
    camera.frame(p, [256, -128], street, 1 / 60, true);
    expect(eye.position.x).toBe(-1);
    expect(eye.position.z).toBe(-1);
    expect(eye.position.y - p.y).toBeCloseTo(1.606, 3);
    const direction = eye.getDirection(new Vector3(0, 0, -1));
    expect(Math.atan2(direction.x, direction.z)).toBeCloseTo(camera.heading(p.yaw), 5);
    expect(direction.y).toBeGreaterThan(0.32);
  } finally {
    scene.dispose();
    engine.dispose();
  }
});
