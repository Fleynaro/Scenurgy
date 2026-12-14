import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import { defaults } from "@scenurgy/vehicles-pack/automobiles/parameters";
import gallery from "@scenurgy/vehicles-pack/gallery";
import { vehicleChassis } from "@scenurgy/vehicles-pack/motion";
import type { DriveGround } from "../../../apps/client/games/drive/contact";
import { DrivePhysics } from "../../../apps/client/games/drive/physics";

const spawn = { x: 0, y: 0, z: 0, yaw: 0 };
const dry: DriveGround = {
  sample(x, z) {
    return { x, y: 0, z, nx: 0, ny: 1, nz: 0, kind: "road" };
  },
  nearby() {
    return;
  },
};

// A surrogate rig with a hardcoded rack misses a too-small lock coming
// from the actual Gallery recipe. Measure the driven trajectory, not L/tan(δ).
function circle(car: DrivePhysics, speed: number, steering: number) {
  car.reset(spawn);
  let peakYaw = 0;
  const tick = (demand: number) => {
    const p = car.sample();
    // Cruise control through the public pedals only. Let the tyres slip;
    // never write velocities or read internal body coordinates.
    const throttle = Math.max(
      0,
      Math.min(1, (speed - p.speed) * 0.92 + (0.17 + speed ** 2 * 0.0008) / 6.1),
    );
    if (!car.step(1 / 120, { throttle, steering: demand }, dry)) throw Error("Unexpected hold");
    const next = car.sample();
    peakYaw = Math.max(peakYaw, Math.abs(next.yaw - p.yaw) * 120);
    return next;
  };
  for (let i = 0; i < 1800 && car.sample().speed < speed - 0.01; i++) tick(0);
  // Ignore the approach and the first 1.5 s of rack travel and load transfer.
  for (let i = 0; i < 180; i++) tick(steering);
  const start = car.sample();
  let distance = 0;
  for (let i = 0; i < 600; i++) {
    const p = car.sample(),
      q = tick(steering);
    distance += Math.hypot(p.x - q.x, p.z - q.z);
  }
  const end = car.sample();
  expect(end.speed).toBeGreaterThan(speed * 0.94);
  expect((end.yaw - start.yaw) * steering).toBeGreaterThan(0);
  return { radius: distance / Math.abs(end.yaw - start.yaw), peakYaw, lock: end.steering };
}

it("can turn the showroom car around at low speed without becoming twitchy at highway speed", async () => {
  const card = gallery.find((c) => c.id === "modern-car");
  if (!card) throw Error("No automobile");
  const rig = vehicleChassis(await card.build({ ...defaults, seed: 31, lod: "mid" }));
  if (!rig) throw Error("Missing chassis");
  const bytes = await readFile("node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm");
  const car = await DrivePhysics.create(rig, spawn, undefined, {}, new Uint8Array(bytes).buffer);
  try {
    const left = circle(car, 3, 1),
      right = circle(car, 3, -1);
    expect(left.radius).toBeGreaterThan(4);
    expect(left.radius).toBeLessThan(6);
    expect(right.radius).toBeCloseTo(left.radius, 1);
    expect(right.lock).toBe(-1);
    expect(left.lock).toBe(1);
    const town = circle(car, 10, 1);
    expect(town.radius).toBeGreaterThan(10);
    expect(town.radius).toBeLessThan(16);
    const fast = circle(car, 25, 1);
    expect(fast.radius).toBeGreaterThan(65);
    expect(fast.radius).toBeLessThan(105);
    expect(fast.peakYaw).toBeLessThan(0.4);
    expect(fast.lock * rig.maxSteer).toBeLessThan(0.045);
  } finally {
    car.dispose();
  }
}, 15_000);
