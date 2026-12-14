import { TargetCamera } from "@babylonjs/core/Cameras/targetCamera";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Scene } from "@babylonjs/core/scene";
import { describe, expect, it } from "vitest";
import { sampling } from "../../apps/client/gallery/rendering/quality";
import { FlightCamera } from "../../apps/client/games/space/camera";
import { FlightInputs } from "../../apps/client/games/space/controls";
import { flightEffects } from "../../apps/client/games/space/effects";
import type { Hull } from "../../apps/client/games/space/fleet.worker";
import { mountFleet } from "../../apps/client/games/space/mount";
import type { SpacePose } from "../../apps/client/games/space/physics";
import { occurrence, Signals } from "../../apps/client/games/space/signals";
import { transfer } from "../../apps/client/games/worker-assembly";

const profile: Hull["profile"] = {
  id: "test",
  name: "Fixture",
  cockpit: false,
  mass: 1,
  turnRate: 1,
  thrust: 50,
  speedLimit: 200,
  emission: { shape: "halo", duration: 0.5, period: 0.25, rgb: 0xfc364e },
};
const ship: Hull = {
  profile,
  center: [12, 42, 30],
  half: [5, 2, 7],
  hits: [],
  engines: [],
  meshes: [0, 1].map((i) => ({
    part: String(i),
    material: "flight.fixture",
    color: [0.2, 0.3, 0.6],
    positions: new Float32Array([12, 40, 30 + i, 12, 44, 30 + i, 14, 42, 32 + i]),
    indices: new Uint16Array([0, 1, 2]),
  })),
};
const point = { x: 0, y: 0, z: 0 };
const pose: SpacePose = {
  id: occurrence(0),
  position: point,
  rotation: { x: 0, y: 0, z: 0, w: 1 },
  velocity: point,
  speed: 0,
  disabled: false,
  integrity: 1,
};

describe("local orbital viewport", () => {
  it("keeps simultaneous keyboard, captured primary, and touch controls isolated", () => {
    const input = new FlightInputs();
    input.press("forward", true);
    input.key("KeyS", true);
    input.key("KeyQ", true);
    input.key("ArrowLeft", true);
    input.key("KeyQ", false);
    input.key("ArrowDown", true);
    input.key("KeyD", true);
    expect(input.sample()).toMatchObject({ throttle: 0, brake: true, pitch: 0, yaw: 0, roll: 1 });
    input.key("KeyF", true);
    input.click(true);
    input.key("KeyF", false);
    expect(input.sample().fire).toBe(true);
    input.clearKeys();
    expect(input.sample()).toMatchObject({ fire: false, throttle: 1, yaw: 0, pitch: 0, roll: 0 });
    input.clear();
    expect(input.sample().throttle).toBe(0);
  });
  it("admits cockpit only at the mounted pilot's eye and banks in the local frame", () => {
    const engine = new NullEngine();
    try {
      const scene = new Scene(engine);
      scene.useRightHandedSystem = true;
      const camera = new TargetCamera("test", Vector3.Zero(), scene);
      const view = new FlightCamera(camera, ship.half, ship.center, [13, 43, 32]);
      view.cycle();
      view.frame(pose, 0.016);
      expect(view.name).toBe("Cockpit");
      expect(camera.position.asArray()).toEqual([1, 1, 2]);
      view.frame({ rotation: { x: 0, y: 0, z: 1, w: 0 }, speed: 40 }, 0.15);
      expect(camera.position.asArray()).toEqual([-1, -1, 2]);
      view.cycle();
      view.cycle();
      view.frame(pose, 0);
      const before = camera.position.clone();
      view.turn(0.23, 0);
      view.frame(pose, 0);
      expect(camera.position.x).toBeGreaterThan(1);
      expect(before.x).toBeCloseTo(0);
      view.reset();
      view.frame(pose, 0);
      expect(camera.position.equals(before)).toBe(true);
      const empty = new FlightCamera(camera, ship.half, ship.center);
      empty.cycle();
      expect(empty.name).toBe("Nose");
      empty.frame(pose, 0);
      expect(camera.position.z).toBeGreaterThan(ship.half[2]);
    } finally {
      engine.dispose();
    }
  });
  it("releases only the damaged occurrence, retains the same draw objects, and restores pristine transforms", () => {
    const engine = new NullEngine();
    try {
      const scene = new Scene(engine);
      scene.useRightHandedSystem = true;
      const quality = sampling("eco", engine.getCaps(), 540, 320, 1);
      const job = mountFleet(scene, quality, { ships: [ship, ship] });
      let next = job.next();
      while (!next.done) next = job.next();
      const contact = next.value[1];
      if (!contact) throw Error("Missing contact");
      const original = scene.meshes.slice();
      expect(original).toHaveLength(4);
      expect(original[0]?.material).not.toBe(original[2]?.material);
      const broken = { ...pose, disabled: true, integrity: 0 };
      contact.frame(broken, point, 0, 0.4);
      expect(original[0]?.position.length()).toBe(0);
      expect(original[2]?.position.length()).toBeGreaterThan(0);
      contact.frame(broken, point, 0, 2.1);
      expect(original[2]?.isEnabled()).toBe(false);
      contact.frame(pose, point, 0, 0);
      expect(original[2]?.isEnabled()).toBe(true);
      expect(original[2]?.position.length()).toBe(0);
      expect(original[2]?.scaling.asArray()).toEqual([1, 1, 1]);
      expect(scene.meshes.every((m, i) => m === original[i])).toBe(true);
      for (const item of next.value) item.dispose();
      expect(scene.meshes).toHaveLength(0);
    } finally {
      engine.dispose();
    }
  });
  it("bounds cue retention, keeps builder identity, and uses one reusable FX draw", () => {
    const cues = new Signals([ship]);
    for (let i = 0; i < 82; i++)
      cues.accept({
        kind: "launch",
        id: pose.id,
        position: point,
        end: { x: 0, y: 0, z: 8 },
        direction: point,
      });
    expect(cues.active).toHaveLength(24);
    expect(cues.launches).toBe(82);
    expect(cues.active[0]?.style).toBe(profile.emission);
    const engine = new NullEngine();
    try {
      const scene = new Scene(engine),
        camera = new TargetCamera("test", Vector3.Zero(), scene);
      const fx = flightEffects(scene);
      fx.frame(cues, camera, point);
      cues.tick(0.26);
      fx.frame(cues, camera, point);
      expect(scene.meshes).toHaveLength(1);
      expect(scene.meshes[0]?.isEnabled()).toBe(true);
      cues.tick(0.25);
      fx.frame(cues, camera, point);
      expect(cues.active).toHaveLength(0);
      expect(scene.meshes[0]?.isEnabled()).toBe(false);
      cues.clear();
      expect(cues.events).toBe(0);
      fx.dispose();
    } finally {
      engine.dispose();
    }
  });
  it("transfers shared backing stores only once, including cyclic data", () => {
    const colors = new Uint8Array(12);
    const streams = new Map<string, unknown>([
      ["r", colors],
      ["g", colors.subarray(3)],
    ]);
    streams.set("cycle", streams);
    expect(transfer(streams)).toEqual([colors.buffer]);
  });
});
