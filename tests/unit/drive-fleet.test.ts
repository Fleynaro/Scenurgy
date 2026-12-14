import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import {
  DrivePhysics,
  type DriveInput,
  type DriveRig,
  type DriveImpact,
} from "../../apps/client/games/drive/physics";
import { calibrate, effectiveWheelbase } from "../../apps/client/games/drive/physics-contract";
import type { DriveGround } from "../../apps/client/games/drive/contact";

const start = { x: 340_000, y: 0, z: -310_000, yaw: 0 };
const forward = { throttle: 1, steering: 0 },
  coast = { throttle: 0, steering: 0 };
const road: DriveGround = {
  sample(x, z) {
    return { x, z, y: 0, nx: 0, ny: 1, nz: 0, kind: "road" };
  },
  nearby() {
    return;
  },
};

const bike: DriveRig = {
  halfLength: 1.15,
  halfWidth: 0.45,
  height: 1.36,
  maxSteer: 0.45,
  balance: { maxLean: 0.65 },
  handling: { massKg: 280, acceleration: 7, braking: 9.7, maxSpeed: 55, reverseSpeed: 2 },
  wheels: [-1, 1].map((z) => ({
    station: "hub:" + String(z),
    z: z * 0.72,
    x: 0,
    radius: z > 0 ? 0.31 : 0.33,
    stroke: 0.07,
  })),
};

/** @param sign - Left or right outrigger. @returns Three distinct loaded
 * stations, centred on the hull rather than on the inline pair. */
function tripod(sign: number): DriveRig {
  return {
    halfLength: 1.2,
    halfWidth: 0.92,
    height: 1.35,
    maxSteer: 0.45,
    handling: {
      massKg: 410,
      grip: 0.88,
      maxSpeed: 31,
      reverseSpeed: 2,
      braking: 7.2,
      acceleration: 3.2,
    },
    wheels: [
      ...bike.wheels.map((w) => ({ ...w, x: -0.4 * sign })),
      { station: "pod", z: -0.25, x: 0.6 * sign, radius: 0.32, stroke: 0.07, steer: 0 },
    ],
  };
}

/** @param axles - Ordered metres and signed ratios. @returns A rigid rig.
 * The front fixed bogie may lie in the nose half: positive Z is not a steering flag. */
function heavy(axles: readonly [number, number][]): DriveRig {
  return {
    halfLength: 6.5,
    halfWidth: 1.25,
    height: 3.7,
    maxSteer: 0.54,
    handling: { massKg: 24000, acceleration: 3, braking: 8.7, maxSpeed: 27, reverseSpeed: 6 },
    wheels: [-1, 1].flatMap((x) =>
      axles.map(([z, steer]) => ({
        station: [x, z].join(":"),
        z,
        x: x * 0.99,
        radius: 0.52,
        stroke: 0.1,
        steer,
      })),
    ),
  };
}
const bus = heavy([
  [3, 1],
  [0.2, 0],
  [-2, 0],
]);
const truck = heavy([
  [3.95, 1],
  [2.4, 0.8],
  [-1.7, 0],
  [-3.15, 0],
  [-4.6, 0],
]);

async function create(rig: DriveRig, observer?: (hit: DriveImpact) => void) {
  const wasm = await readFile("node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm");
  return DrivePhysics.create(rig, start, observer, {}, new Uint8Array(wasm).buffer);
}

function drive(
  vehicle: DrivePhysics,
  ticks: number,
  controls: DriveInput,
  ground: DriveGround = road,
) {
  for (let i = 0; i < ticks; i++)
    if (!vehicle.step(1 / 120, controls, ground)) throw Error("Unexpected hold");
  return vehicle.sample();
}

it("validates support topology, travel and stock handling before loading Havok", () => {
  expect(calibrate(truck, { acceleration: 2 })).toMatchObject({ massKg: 24000, acceleration: 2 });
  expect(effectiveWheelbase(bike.wheels)).toBeCloseTo(1.44);
  expect(effectiveWheelbase(truck.wheels)).toBeGreaterThan(6);
  expect(() => calibrate({ ...bike, balance: { maxLean: NaN } }, {})).toThrow(/calibration/);
  expect(() => calibrate({ ...bus, wheels: bus.wheels.slice(1) }, {})).toThrow(/calibration/);
  expect(() =>
    calibrate(
      { ...truck, wheels: truck.wheels.map((w) => ({ ...w, steer: Number(w.z < 0) })) },
      {},
    ),
  ).toThrow(/calibration/);
  expect(() =>
    calibrate({ ...bike, wheels: bike.wheels.map((w) => ({ ...w, station: "same" })) }, {}),
  ).toThrow(/calibration/);
  expect(() => calibrate({ ...tripod(1), balance: { maxLean: 0.5 } }, {})).toThrow(/calibration/);
});

it("leans the inline pair into actual travel, not static lock, and brakes while banked without reversing", async () => {
  const rig = await create(bike);
  try {
    expect(drive(rig, 180, { ...coast, steering: 1 }).roll).toBeCloseTo(0, 5);
    rig.reset(start);
    const before = drive(rig, 1200, forward);
    expect(before.z - start.z).toBeGreaterThan(150);
    expect(before.speed).toBeGreaterThan(30);
    const bank = drive(rig, 220, { ...coast, steering: 1 });
    expect(bank.yaw).toBeGreaterThan(0.1);
    expect(bank.roll).toBeLessThan(-0.3);
    expect(bank.roll).toBeGreaterThan(-0.7);
    let backwards = 0,
      peak = 0;
    for (let i = 0; i < 840; i++) {
      const p = drive(rig, 1, { throttle: 0, brake: 1, steering: 1 });
      backwards = Math.min(backwards, p.speed);
      peak = Math.max(peak, Math.abs(p.roll));
    }
    expect(backwards).toBeGreaterThan(-0.3);
    expect(peak).toBeLessThan(0.75);
    expect(rig.sample().speed).toBeCloseTo(0, 1);
    expect(rig.sample().roll).toBeCloseTo(0, 2);
    rig.reset({ ...start, y: 3 });
    const air = drive(rig, 30, { throttle: 1, steering: -1 });
    expect(air.yaw).toBeCloseTo(0, 6);
    expect(air.roll).toBeCloseTo(0, 6);
    expect(air.speed).toBeCloseTo(0, 6);
  } finally {
    rig.dispose();
  }
});

it("supports a mirrored sidecar under power and stops when the third tyre has no loaded surface", async () => {
  for (const sign of [-1, 1]) {
    const rig = await create(tripod(sign));
    try {
      const straight = drive(rig, 420, forward);
      expect(Math.abs(straight.x - start.x)).toBeLessThan(0.08);
      expect(straight.speed).toBeGreaterThan(8);
      expect(straight.compressionMetres.pod).toBeGreaterThan(0);
      expect(
        rig.step(1 / 120, forward, {
          ...road,
          sample(x, z) {
            return (x - start.x) * sign > 0 ? undefined : road.sample(x, z);
          },
        }),
      ).toBe(false);
      expect(rig.sample()).toBe(straight);
      const turn = drive(rig, 300, { ...forward, steering: sign });
      expect(turn.yaw * sign).toBeGreaterThan(0.3);
      expect(Math.abs(turn.roll)).toBeLessThan(0.16);
    } finally {
      rig.dispose();
    }
  }
});

it("shares force over six and ten stations, keeping each compression and steering ratio independent", async () => {
  for (const stock of [bus, truck]) {
    const rig = await create(stock);
    try {
      const parked = drive(rig, 120, coast);
      expect(parked.pitch).toBeCloseTo(0, 4);
      expect(parked.roll).toBeCloseTo(0, 4);
      expect(Object.keys(parked.compressionMetres).length).toBe(stock.wheels.length);
      expect(Math.max(...Object.values(parked.compressionMetres))).toBeCloseTo(0.046, 2);
      let samples = 0;
      const moving = drive(rig, 240, forward, {
        ...road,
        sample(x, z) {
          ++samples;
          return road.sample(x, z);
        },
      });
      expect(samples).toBe(240 * stock.wheels.length);
      expect(moving.speed).toBeGreaterThan(5);
      expect(moving.speed).toBeLessThan(6);
      const turn = drive(rig, 270, { ...forward, steering: 1 });
      expect(turn.yaw).toBeGreaterThan(0.3);
      expect(turn.roll).toBeGreaterThan(0);
      expect(turn.roll).toBeLessThan(0.18);
      const reverse = drive(rig, 500, { throttle: -1, steering: 0 });
      expect(reverse.speed).toBeLessThan(-2);
    } finally {
      rig.dispose();
    }
  }
});

it("publishes local native damage, preserves it through a hold, then repairs all installed stations", async () => {
  for (const stock of [bike, tripod(1), truck, bus]) {
    const hits: DriveImpact[] = [];
    const rig = await create(stock, (hit) => hits.push(hit));
    try {
      const ground: DriveGround = {
        ...road,
        nearby(x, z, radius, visit) {
          if (z + radius >= start.z + 48)
            visit({
              id: "wall",
              x,
              z: start.z + 48,
              yMin: 0,
              yMax: 9,
              halfWidth: 10,
              halfLength: 0.25,
              yaw: 0,
            });
        },
      };
      for (let i = 0; i < 900 && !hits.some((hit) => hit.vehicle); i++)
        drive(rig, 1, forward, ground);
      const damage = rig.sample().damage;
      expect(damage?.total).toBeGreaterThan(0.2);
      expect(damage?.driveLoss).toBeGreaterThan(0);
      expect(Object.keys(damage?.wheels ?? {}).sort()).toEqual(
        stock.wheels.map((w) => w.station).sort(),
      );
      expect(rig.step(1 / 120, forward, { ...road, covers: () => false })).toBe(false);
      expect(rig.sample().damage).toBe(damage);
      rig.reset(start);
      expect(rig.sample().damage).toBeUndefined();
    } finally {
      rig.dispose();
    }
  }
});
