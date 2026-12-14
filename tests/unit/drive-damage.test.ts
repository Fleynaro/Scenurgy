import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import {
  DrivePhysics,
  type DriveRig,
  type DriveImpact,
} from "../../apps/client/games/drive/physics";
import {
  damageHit,
  accumulateDamage,
  wheelToe,
} from "../../apps/client/games/drive/physics-damage";
import type { DriveGround, GroundBlock } from "../../apps/client/games/drive/contact";

// Deliberately not provider part names. Mirrored stations are selected by
// their installed datums, including for a provider with opaque keys.
const rig: DriveRig = {
  halfWidth: 0.9,
  halfLength: 2.2,
  height: 1.5,
  maxSteer: 0.32,
  wheels: [-1, 1].flatMap((z) =>
    [-1, 1].map((x) => ({
      station: String(2 * z + x),
      x: 0.75 * x,
      z: 1.35 * z,
      radius: 0.32,
      stroke: 0.042,
    })),
  ),
};
const inward = { x: 0, y: 0, z: -1 };
function strike(x: number, z: number, y = 0.32, speed = 18, released = false) {
  const hit = damageHit(rig, { x, y, z }, inward, speed, released);
  if (!hit) throw Error("Expected collision");
  return hit;
}

it("distinguishes yield, normal closing speed and one-shot breakaway", () => {
  const point = { x: 0.68, y: 0.3, z: 2.23 };
  expect(damageHit(rig, point, inward, 2, false)).toBeUndefined();
  expect(damageHit(rig, point, inward, NaN, false)).toBeUndefined();
  const solid = strike(0.68, 2.23);
  expect(solid.z).toBe(2.2);
  const light = strike(0.68, 2.23, 0.32, 6);
  expect(light.depth).toBeLessThan(solid.depth);
  expect(light.radius).toBeLessThan(solid.radius);
  expect(strike(0.68, 2.23, 0.32, 18, true).severity).toBeLessThan(solid.severity * 0.3);
  expect(strike(0.68, 2.23, 0.32, 80).severity).toBe(1);
});

it("responds more visibly at city speeds without retuning handling or parking contacts", () => {
  const skim = strike(0.68, 2.23, 0.32, 2.1);
  const crossing = strike(0.68, 2.23, 0.32, 10);
  expect(skim.bodywork?.severity).toBeLessThan(0.005);
  expect(crossing.severity).toBeCloseTo(0.4 ** 1.35, 9);
  expect(crossing.bodywork?.severity).toBeGreaterThan(0.36);
  expect(crossing.bodywork?.depth).toBeGreaterThan(0.13);
  expect(strike(0.68, 2.23, 0.32, 10, true).bodywork?.severity).toBeLessThan(0.09);
  expect(strike(0.68, 2.23, 0.32, 22).bodywork?.severity).toBe(1);
});

it("mirrors local wear, preserves the opposite axle and penalises a hub more than a high panel", () => {
  const right = accumulateDamage(rig, undefined, strike(0.75, 1.35));
  const left = accumulateDamage(rig, undefined, strike(-0.75, 1.35));
  expect(right.wheels["3"]).toBeGreaterThan(0.6);
  expect(right.wheels["3"]).toBe(left.wheels["1"]);
  expect(right.wheels["1"]).toBe(0);
  expect(right.wheels["-1"]).toBe(0);
  expect(right.wheels["-3"]).toBe(0);
  expect(right.steeringPull).toBeGreaterThan(0);
  expect(right.steeringPull).toBe(-left.steeringPull);
  expect(wheelToe(0.75, 1.35, 0.6)).toBe(-wheelToe(-0.75, 1.35, 0.6));
  const rear = accumulateDamage(rig, undefined, strike(0.75, -1.35));
  expect(rear.wheels["-1"]).toBe(right.wheels["3"]);
  expect(rear.steeringPull).toBe(0);
  const high = accumulateDamage(rig, undefined, strike(0.75, 1.35, 1.45));
  expect(high.driveLoss).toBeLessThan(right.driveLoss);
  const symmetric = accumulateDamage(rig, undefined, strike(0, 2.2));
  expect(symmetric.steeringPull).toBe(0);
});

it("accumulates immutable bounded wear without storing the full impact history", () => {
  const pulse = strike(0.75, 1.35);
  const first = accumulateDamage(rig, undefined, pulse);
  let final = first;
  for (let i = 0; i < 1000; i++) final = accumulateDamage(rig, final, pulse);
  expect(final.total).toBeGreaterThan(first.total);
  expect(final.total).toBeLessThanOrEqual(1);
  expect(final.driveLoss).toBeLessThan(0.73);
  expect(final.wheels["3"]).toBeGreaterThan(first.wheels["3"] ?? 0);
  expect(Object.keys(final.wheels)).toHaveLength(4);
  expect(Object.isFrozen(first.wheels)).toBe(true);
  expect(Object.values(final.wheels).every((n) => n >= 0 && n <= 1)).toBe(true);
});

const flat: DriveGround = {
  sample(x, z) {
    return { x, y: 0, z, nx: 0, ny: 1, nz: 0, kind: "road" };
  },
  nearby() {
    return;
  },
};
const gas = { throttle: 1, steering: 0 };
const origin = { x: 780123, y: 0, z: -449000, yaw: Math.PI / 2 };
async function create(hits: DriveImpact[]) {
  const data = await readFile("node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm");
  return DrivePhysics.create(rig, origin, (h) => hits.push(h), {}, new Uint8Array(data).buffer);
}

function obstacle(yMin: number, yMax: number, halfWidth = 0.1): GroundBlock {
  return {
    id: "stock",
    x: origin.x + 20,
    z: origin.z - 0.76,
    yaw: origin.yaw,
    yMin,
    yMax,
    halfWidth,
    halfLength: 0.1,
  };
}

function route(...blocks: GroundBlock[]): DriveGround {
  return {
    ...flat,
    nearby(_x, _z, _r, visit) {
      for (const p of blocks) visit(p);
    },
  };
}

it("localises a real rotated Havok impact, keeps damage through interpolation and a hold, repairs only at reset", async () => {
  const hits: DriveImpact[] = [];
  const car = await create(hits);
  try {
    const ground = route(obstacle(0.12, 0.56));
    for (let i = 0; i < 370 && !hits.length; i++)
      if (!car.step(1 / 120, gas, ground)) throw Error("Unexpected hold");
    const hit = hits[0]?.vehicle;
    expect(hit?.x).toBeGreaterThan(0.55);
    expect(hit?.z).toBeGreaterThan(2);
    expect(hit?.y).toBeLessThan(0.6);
    expect(hit?.nz).toBeLessThan(-0.98);
    const state = car.sample().damage;
    expect(state?.wheels["3"]).toBeGreaterThan(0.2);
    expect(state?.wheels["1"]).toBe(0);
    expect(car.sample(0).damage).toBe(state);
    expect(car.sample(0.6).damage).toBe(state);
    expect(car.step(1 / 120, gas, { ...ground, covers: () => false })).toBe(false);
    // Change the ground lease; the physical state outlives the source proxy.
    for (let i = 0; i < 160; i++) car.step(1 / 120, gas, flat);
    expect(car.sample().damage).toBe(state);
    expect(car.sample().steering).toBe(0);
    car.reset(origin);
    expect(car.sample().damage).toBeUndefined();
    expect(car.sample(0).damage).toBeUndefined();
    const high = route(obstacle(1.04, 1.45));
    for (let i = 0; i < 370 && hits.length < 2; i++) car.step(1 / 120, gas, high);
    expect(hits[1]?.vehicle?.y).toBeGreaterThan(1);
  } finally {
    car.dispose();
  }
});

it("centres a flush wall, coalesces overlapping proxies and cannot charge repeated resting ticks", async () => {
  const hits: DriveImpact[] = [];
  const car = await create(hits);
  try {
    const wall = obstacle(0, 4, 10);
    const ground = route(wall, { ...wall, id: "next" });
    for (let i = 0; i < 700; i++) car.step(1 / 120, gas, ground);
    const marks = hits.filter((e) => e.vehicle);
    expect(marks).toHaveLength(1);
    expect(marks[0]?.vehicle?.x).toBeCloseTo(0, 4);
    expect(car.sample().damage?.steeringPull).toBeCloseTo(0, 4);
    expect(Math.abs(car.sample().speed)).toBeLessThan(0.15);
    for (let i = 0; i < 240; i++) car.step(1 / 120, gas, flat);
    const lower = car.sample().speed;
    car.reset(origin);
    for (let i = 0; i < 240; i++) car.step(1 / 120, gas, flat);
    expect(lower).toBeLessThan(0.95 * car.sample().speed);
  } finally {
    car.dispose();
  }
});
