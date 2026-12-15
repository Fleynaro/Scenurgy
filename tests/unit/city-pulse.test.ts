import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Scene } from "@babylonjs/core/scene";
import { TargetCamera } from "@babylonjs/core/Cameras/targetCamera";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { observedSight } from "../../apps/client/games/drive/camera";
import { expect, it } from "vitest";
import type { DriveGround, GroundBlock } from "../../apps/client/games/drive/contact";
import {
  capacity,
  practiceSites,
  pulseContact,
  PulseTool,
} from "../../apps/client/games/city/pulse";
const ground = (obstacles: readonly GroundBlock[] = [], coverX = 100): DriveGround => ({
  covers: (x) => x <= coverX,
  nearby(_x, _z, _radius, visit) {
    for (const block of obstacles) visit(block);
  },
  sample: (x, z) => ({ x, z, y: 0, nx: 0, ny: 1, nz: 0, kind: "terrain" }),
});
const box = (id: string, x: number, z: number, yaw = 0): GroundBlock => ({
  id,
  x,
  z,
  yaw,
  yMin: 0,
  yMax: 1.4,
  halfWidth: 0.32,
  halfLength: 0.39,
});

it("emits one Arcade pulse at the animation marker and cancels uncommitted input", () => {
  const toy = new PulseTool();
  expect(toy.input("pulse")).toBe(false);
  expect(toy.input("equip")).toBe(true);
  expect(toy.input("pulse")).toBe(false);
  toy.step(0.33);
  expect(toy.status().phase).toBe("ready");
  expect(toy.input("pulse")).toBe(true);
  expect(toy.step(0.1)).toBe(false);
  toy.cancel();
  expect(toy.status()).toEqual({ phase: "ready", time: 0, cells: capacity });
  expect(toy.step(0.3)).toBe(false);
  expect(toy.input("pulse")).toBe(true);
  expect(toy.step(0.2)).toBe(true);
  expect(toy.step(0.3)).toBe(false);
  expect(toy.status().cells).toBe(capacity - 1);
  expect(toy.input("recharge")).toBe(true);
  expect(toy.input("pulse")).toBe(false);
  toy.step(0.86);
  expect(toy.status().cells).toBe(capacity);
  toy.stow();
  expect(toy.input("pulse")).toBe(false);
});

it("retains only the accepted presented ray until its cue, but checks current geometry", () => {
  const toy = new PulseTool();
  toy.input("equip");
  toy.step(0.33);
  const selected: [number, number, number, number, number, number] = [0, 1, 0, 0, 0, 1];
  expect(toy.input("pulse", selected)).toBe(true);
  // The next view looks away after the click. It isn't the accepted input.
  selected[3] = 1;
  selected[5] = 0;
  expect(toy.input("pulse", selected)).toBe(false);
  expect(toy.step(0.1)).toBe(false);
  expect(toy.takeSight()).toBeUndefined();
  expect(toy.step(0.4)).toBe(true);
  const sight = toy.takeSight();
  expect(sight).toEqual([0, 1, 0, 0, 0, 1]);
  expect(toy.takeSight()).toBeUndefined();
  if (!sight) throw Error("No accepted game sight");
  const [x, y, z, dx, dy, dz] = sight;
  const from = [x, y, z] as const;
  const toward = [x + dx * 6, y + dy * 6, z + dz * 6] as const;
  const beacon = box("lit practice beacon", 0, 4);
  const newWall = box("newly arrived blocker", 0, 2);
  expect(pulseContact(ground(), from, toward, [beacon]).id).toBe(beacon.id);
  expect(pulseContact(ground([newWall]), from, toward, [beacon]).id).toBe(newWall.id);
  for (const invalidate of [
    () => {
      toy.cancel();
    },
    () => {
      toy.stow();
    },
    () => {
      toy.reset();
    },
  ]) {
    if (toy.status().phase === "away") {
      expect(toy.input("equip")).toBe(true);
      toy.step(0.33);
    }
    expect(toy.input("pulse", selected)).toBe(true);
    toy.step(0.1);
    invalidate();
    expect(toy.step(0.4)).toBe(false);
    expect(toy.takeSight()).toBeUndefined();
  }
});

it("exhausts finite cosmetic charges and does not refill by stowing", () => {
  const toy = new PulseTool();
  toy.input("equip");
  toy.step(0.4);
  for (let i = 0; i < capacity; i++) {
    expect(toy.input("pulse")).toBe(true);
    expect(toy.step(0.5)).toBe(true);
  }
  expect(toy.status().cells).toBe(0);
  expect(toy.input("pulse")).toBe(false);
  toy.stow();
  toy.input("equip");
  toy.step(0.4);
  expect(toy.status().cells).toBe(0);
  toy.reset();
  expect(toy.status().cells).toBe(capacity);
});

it("checks actual orientation and terrain before a virtual beacon", () => {
  const target = box("arcade-beacon", 0, 4);
  const wall = box("sim-wall", 0, 2, 0.52);
  expect(pulseContact(ground(), [0, 1, 0], [0, 1, 6], [target]).id).toBe(target.id);
  expect(pulseContact(ground([wall]), [0, 1, 0], [0, 1, 6], [target]).id).toBe(wall.id);
  expect(pulseContact(ground([wall]), [0, 2.4, 0], [0, 2.4, 6], [target]).id).toBeUndefined();
  expect(pulseContact(ground(), [0, 0.5, 0], [0, -0.5, 6], [target]).at[2]).toBeCloseTo(3, 2);
  expect(pulseContact(ground([], 1.5), [0, 1, 0], [4, 1, 0]).at[0]).toBeCloseTo(1.5, 2);
});

it("places only visible, separated beacons off the parked car and ties them to the terrain y", () => {
  const park = box("first-car", 0.36, 4.2);
  const start = { x: 0, y: 0, z: 0, yaw: 0 };
  const sites = practiceSites(ground(), start, [park]);
  expect(sites.length).toBeGreaterThan(0);
  const came = ground([park]);
  for (const site of sites) {
    expect(pulseContact(came, [0, 1.3, 0], [site.x, 1.2, site.z], [site]).id).toBe(site.id);
    expect(site.yMin).toBe(0);
  }
});

it("samples a live class-based deck with receiver-aware methods", () => {
  class Deck implements DriveGround {
    private readonly height = 1.7;
    private readonly clip = 11;
    calls = 0;
    covers(x: number, z: number) {
      return Math.abs(x) + Math.abs(z) < this.clip;
    }
    sample(x: number, z: number) {
      this.calls++;
      return {
        x,
        y: this.height,
        z,
        nx: 0,
        ny: 1,
        nz: 0,
        kind: "walk" as const,
      };
    }
    nearby() {}
  }
  const deck = new Deck();
  const sites = practiceSites(deck, { x: 0, y: 1.7, z: 0, yaw: 0 }, []);
  expect(sites.length).toBeGreaterThan(0);
  expect(sites.every((site) => site.yMin === 1.7)).toBe(true);
  expect(deck.calls).toBeGreaterThan(8);
});

it("observes actual presented camera forward and floating origin without Babylon ray extensions", () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  try {
    scene.useRightHandedSystem = true;
    const camera = new TargetCamera("RH arcade camera", new Vector3(2, 1.4, -5), scene);
    camera.setTarget(new Vector3(2, 1.4, 6));
    const values = observedSight(camera, [640, -192]);
    expect(values.slice(0, 3)).toEqual([642, 1.4, -197]);
    expect(values[3]).toBeCloseTo(0, 5);
    expect(values[4]).toBeCloseTo(0, 5);
    expect(values[5]).toBeCloseTo(1, 5);
    // Avoid TargetCamera.setTarget's same-Z look-at nudge; DriveCamera
    // also deliberately uses direct Euler yaw instead of that special case.
    camera.setTarget(new Vector3(12, 1.4, 5));
    const right = observedSight(camera, [640, -192]);
    expect(right[3]).toBeCloseTo(Math.SQRT1_2, 5);
    expect(right[5]).toBeCloseTo(Math.SQRT1_2, 5);
  } finally {
    scene.dispose();
    engine.dispose();
  }
});
