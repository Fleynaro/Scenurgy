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

/** @returns An independent real showroom assembly and its mechanical limit. */
async function showroom() {
  const card = gallery.find((c) => c.id === "modern-car");
  if (!card) throw Error("No automobile");
  const rig = vehicleChassis(await card.build({ ...defaults, seed: 31, lod: "mid" }));
  if (!rig) throw Error("Missing chassis");
  const bytes = await readFile("node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm");
  const car = await DrivePhysics.create(rig, spawn, undefined, {}, new Uint8Array(bytes).buffer);
  return { car, maxSteer: rig.maxSteer };
}

/** @param car - A native session reset before each measurement.
 * @param speed - Signed cruise target, metres/second. @param road - Wheel contacts.
 * @returns A single-tick steering actuator using only pedals for speed control. */
function cruise(car: DrivePhysics, speed: number, road: DriveGround = dry) {
  car.reset(spawn);
  const sign = Math.sign(speed);
  const tick = (steering: number) => {
    // Let the tyres slip; never write velocities or sample private body state.
    const throttle =
      sign *
      Math.max(
        0,
        Math.min(
          1,
          sign * (speed - car.sample().speed) * 0.92 + (0.17 + speed ** 2 * 0.0008) / 6.1,
        ),
      );
    if (!car.step(1 / 120, { throttle, steering }, road)) throw Error("Unexpected hold");
    return car.sample();
  };
  for (let i = 0; i < 1800 && sign * car.sample().speed < Math.abs(speed) - 0.01; i++) tick(0);
  expect(sign * car.sample().speed).toBeGreaterThan(Math.abs(speed) * 0.96);
  return tick;
}

// A surrogate rig with a hardcoded rack misses a too-small lock coming
// from the actual Gallery recipe. Measure the driven trajectory, not L/tan(δ).
function circle(car: DrivePhysics, speed: number, steering: number) {
  const step = cruise(car, speed);
  let peakYaw = 0;
  const tick = (demand: number) => {
    const p = car.sample();
    const next = step(demand);
    peakYaw = Math.max(peakYaw, Math.abs(next.yaw - p.yaw) * 120);
    return next;
  };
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
  const { car, maxSteer } = await showroom();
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
    expect(fast.lock * maxSteer).toBeLessThan(0.045);
  } finally {
    car.dispose();
  }
}, 15_000);

it("bounds road-wheel travel from centre to lock and back across both stops", async () => {
  const { car, maxSteer } = await showroom();
  try {
    const tick = cruise(car, 3);
    let peak = 0;
    const to = (target: number) => {
      for (let i = 1; i <= 240; i++) {
        const before = car.sample();
        const pose = tick(target);
        peak = Math.max(peak, Math.abs(pose.steering - before.steering) * maxSteer * 120);
        if (pose.steering === target) return i / 120;
      }
      throw Error("Rack did not reach the requested stop");
    };
    expect(to(1)).toBeCloseTo(0.775, 1);
    expect(to(-1)).toBeCloseTo(1.55, 1);
    expect(to(0)).toBeCloseTo(0.775, 1);
    expect(peak).toBeCloseTo(0.77, 2);
    // Extreme but finite signed input must still cross neutral smoothly.
    expect(tick(Number.MAX_VALUE).steering).toBeGreaterThan(0);
    expect(tick(-Number.MAX_VALUE).steering).toBeCloseTo(0, 8);
  } finally {
    car.dispose();
  }
});

it("distinguishes a tap from held lock and releases without a reverse or dirt spin", async () => {
  const { car } = await showroom();
  try {
    const dirt: DriveGround = {
      ...dry,
      sample(x, z) {
        return { x, y: 0, z, nx: 0, ny: 1, nz: 0, kind: "terrain" };
      },
    };
    /** @param speed - Signed cruise request in m/s. @param demand - Signed rack request.
     * @param ticks - Fixed steps before release. @param road - Contact surface.
     * @returns Body response in degrees and simulated seconds, sign aligned with demand. */
    function pulse(speed: number, demand: number, ticks: number, road: DriveGround = dry) {
      const tick = cruise(car, speed, road);
      const sign = (Math.sign(speed * demand) * 180) / Math.PI;
      const start = car.sample().yaw;
      for (let i = 0; i < ticks; i++) tick(demand);
      const held = car.sample();
      let releaseTicks = 0,
        settled = 0;
      for (let i = 1; i <= 240; i++) {
        const p = car.sample();
        const q = tick(0);
        if (!releaseTicks && q.steering === 0) releaseTicks = i;
        if (Math.abs(q.yaw - p.yaw) * 120 * Math.abs(sign) > 0.5) settled = i;
      }
      const end = car.sample();
      expect(releaseTicks).toBeGreaterThan(0);
      expect(end.steering).toBe(0);
      expect((held.yaw - start) * sign).toBeGreaterThan(0);
      return {
        turn: (end.yaw - start) * sign,
        tail: (end.yaw - held.yaw) * sign,
        release: releaseTicks / 120,
        settled: settled / 120,
      };
    }
    const tap = pulse(25, 1, 12);
    expect(tap.turn).toBeGreaterThan(0.2);
    expect(tap.turn).toBeLessThan(0.5);
    expect(tap.release).toBeLessThan(0.08);
    const held = pulse(25, -1, 240);
    expect(held.turn).toBeGreaterThan(30);
    expect(held.tail).toBeLessThan(3.2);
    expect(held.settled).toBeLessThan(0.4);
    const asphalt = pulse(10, 1, 240);
    const loose = pulse(10, 1, 240, dirt);
    expect(loose.turn).toBeGreaterThan(50);
    expect(loose.turn).toBeLessThan(asphalt.turn);
    const partial = pulse(-3, -0.65, 240);
    expect(partial.turn).toBeGreaterThan(40);
    expect(partial.turn).toBeLessThan(55);
    const reverse = pulse(-8, 1, 240);
    expect(reverse.tail).toBeGreaterThan(5);
    expect(reverse.tail).toBeLessThan(25);
    expect(reverse.settled).toBeLessThan(0.85);
  } finally {
    car.dispose();
  }
}, 15_000);
