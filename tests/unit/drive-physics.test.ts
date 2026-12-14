import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import { DrivePhysics } from "../../apps/client/games/drive/physics";
import type {
  DriveRig,
  DriveInput,
  DriveImpact,
  DriveSpawn,
} from "../../apps/client/games/drive/physics";
import type { DriveGround, GroundBlock } from "../../apps/client/games/drive/contact";

const rig: DriveRig = {
  halfWidth: 0.9,
  halfLength: 2.2,
  height: 1.5,
  maxSteer: 0.32,
  wheels: [-1, 1].flatMap((i) =>
    [-1, 1].map((j) => ({
      station: (i > 0 ? "front" : "rear") + (j > 0 ? "Right" : "Left"),
      x: 0.75 * j,
      z: i * 1.35,
      radius: 0.32,
      stroke: 0.022,
    })),
  ),
};
const flat: DriveGround = {
  sample(x, z) {
    return { x, y: 0, z, nx: 0, ny: 1, nz: 0, kind: "road" };
  },
  nearby() {
    return;
  },
};
const spawn = { x: 0, y: 0, z: 0, yaw: 0 };
const forward = { throttle: 1, steering: 0 },
  neutral = { throttle: 0, steering: 0 };
async function create(start: DriveSpawn = spawn, observe?: (hit: DriveImpact) => void) {
  const bytes = await readFile("node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm");
  return DrivePhysics.create(rig, start, observe, {}, new Uint8Array(bytes).buffer);
}
function run(car: DrivePhysics, n: number, control: DriveInput, ground: DriveGround = flat) {
  for (let i = 0; i < n; i++)
    if (!car.step(1 / 120, control, ground)) throw Error("Unexpected hold");
  return car.sample();
}
const frenetic = { ...forward, steering: 1 };
const pole: GroundBlock = {
  id: "pole:single",
  x: 0,
  z: 20,
  halfWidth: 0.1,
  halfLength: 0.1,
  yMin: 0,
  yMax: 6,
  yaw: 0,
  breakSpeed: 4,
};

function withBlocks(...blocks: GroundBlock[]): DriveGround {
  return {
    ...flat,
    nearby(_x, z, r, visit) {
      for (const block of blocks) if (Math.abs(block.z - z) < r + block.halfLength) visit(block);
    },
  };
}

it("uses V2 gravity, settles on four loaded springs and does not steer or propel in midair", async () => {
  const car = await create({ ...spawn, y: 1 });
  try {
    const airborne = run(car, 28, frenetic);
    expect(airborne.y).toBeGreaterThan(0.6);
    expect(airborne.y).toBeLessThan(0.9);
    expect(airborne.speed).toBeCloseTo(0, 5);
    expect(airborne.yaw).toBeCloseTo(0, 5);
    expect(Object.values(airborne.compressionMetres)).toEqual([0, 0, 0, 0]);
    const resting = run(car, 280, neutral);
    expect(resting.y).toBeGreaterThan(-0.022);
    expect(resting.y).toBeLessThan(-0.003);
    for (const compression of Object.values(resting.compressionMetres))
      expect(compression).toBeCloseTo(-resting.y, 4);
    expect(run(car, 120, neutral).y).toBeCloseTo(resting.y, 5);
  } finally {
    car.dispose();
  }
});

it("pitches and banks uphill, brakes, then descends under gravity on an unpowered slope", async () => {
  const car = await create();
  const ny = 1 / Math.hypot(0.1, 0.065, 1);
  const ground: DriveGround = {
    ...flat,
    sample(x, z) {
      return { x, z, y: 0.065 * x + 0.1 * z, nx: -0.065 * ny, ny, nz: -0.1 * ny, kind: "terrain" };
    },
  };
  try {
    const hill = run(car, 362, forward, ground);
    expect(hill.z).toBeGreaterThan(12);
    expect(hill.y).toBeCloseTo(0.065 * hill.x + 0.1 * hill.z, 1);
    expect(hill.pitch).toBeLessThan(-0.06);
    expect(hill.roll).toBeGreaterThan(0.038);
    const stopped = run(car, 360, { ...neutral, brake: 1 }, ground);
    expect(Math.abs(stopped.speed)).toBeLessThan(0.15);
    const rolling = run(car, 240, neutral, ground);
    expect(rolling.z).toBeLessThan(stopped.z - 0.5);
    expect(rolling.speed).toBeLessThan(-0.4);
  } finally {
    car.dispose();
  }
});

it("compresses the raised corner independently then damps roll after the bump", async () => {
  const car = await create();
  const ground: DriveGround = {
    ...flat,
    sample(x, z) {
      return { x, z, y: x > 0 && z > 0 ? 0.055 : 0, nx: 0, ny: 1, nz: 0, kind: "walk" };
    },
  };
  try {
    const hit = run(car, 8, neutral, ground);
    expect(hit.roll).toBeGreaterThan(0.005);
    expect(hit.pitch).toBeLessThan(-0.002);
    expect(hit.compressionMetres.frontRight).toBeGreaterThan(
      (hit.compressionMetres.frontLeft ?? 0) + 0.008,
    );
    const level = run(car, 150, neutral);
    expect(Math.abs(level.roll)).toBeLessThan(0.001);
    expect(Math.abs(level.pitch)).toBeLessThan(0.001);
  } finally {
    car.dispose();
  }
});

it("turns with load transfer, interpolates across π and brakes before reverse", async () => {
  const car = await create({ ...spawn, yaw: Math.PI - 0.05 });
  try {
    const moving = run(car, 195, forward);
    expect(moving.speed).toBeGreaterThan(6);
    expect(moving.z).toBeLessThan(-5);
    expect(moving.distanceMetres).toBeGreaterThan(5);
    expect(moving.compressionMetres.rearRight).toBeGreaterThan(
      moving.compressionMetres.frontRight ?? 0,
    );
    const turned = run(car, 100, frenetic);
    expect(turned.yaw).toBeGreaterThan(Math.PI + 0.2);
    expect(turned.steering).toBeGreaterThan(0);
    expect(turned.roll).toBeGreaterThan(0.002);
    expect(car.sample(0.5).yaw).toBeCloseTo((car.sample(0).yaw + turned.yaw) / 2, 7);
    expect(run(car, 30, { throttle: -1, steering: 0 }).speed).toBeGreaterThan(0);
    const reverse = run(car, 260, { throttle: -1, steering: 0 });
    expect(reverse.speed).toBeLessThan(-2);
    expect(run(car, 10, { throttle: -1, steering: 0 }).distanceMetres).toBeLessThan(
      reverse.distanceMetres,
    );
  } finally {
    car.dispose();
  }
});

it("changes handling with terrain grip and rear handbrake", async () => {
  const car = await create();
  try {
    const slick = run(car, 240, forward, {
      ...flat,
      sample(x, z) {
        return { x, y: 0, z, nx: 0, ny: 1, nz: 0, kind: "terrain", grip: 0.15 };
      },
    });
    car.reset(spawn);
    const dry = run(car, 240, forward);
    expect(slick.speed).toBeLessThan(0.5 * dry.speed);
    const slide = run(car, 60, { ...neutral, handbrake: true });
    expect(slide.speed).toBeLessThan(dry.speed - 0.6);
    expect(run(car, 240, { ...neutral, brake: 1 }).speed).toBeCloseTo(0, 2);
  } finally {
    car.dispose();
  }
});

it("sweeps releasable stock once, keeps tall overpasses clear and stops at thin native stock", async () => {
  const hits: DriveImpact[] = [];
  const car = await create(spawn, (e) => hits.push(e));
  const bridge = { ...pole, id: "upper", yMin: 4, yMax: 5, z: 10 };
  const wall = { ...pole, id: "solid", halfWidth: 15, halfLength: 0.025, z: 41, breakSpeed: 60 };
  const ground = withBlocks(bridge, pole, wall);
  try {
    const end = run(car, 640, forward, ground);
    expect(hits.map((e) => [e.id, e.broken])).toEqual([
      [pole.id, true],
      [wall.id, false],
    ]);
    expect(hits[0]?.nz).toBeLessThan(-0.95);
    expect(end.z).toBeGreaterThan(38);
    expect(end.z).toBeLessThan(wall.z - rig.halfLength + 0.05);
    expect(Math.abs(end.speed)).toBeLessThan(0.1);
    expect(car.hasBroken(pole.id)).toBe(true);
    expect(car.hasBroken(wall.id)).toBe(false);
    car.reset(spawn);
    const second = run(car, 420, forward, ground);
    expect(second.z).toBeGreaterThan(22);
    expect(hits).toHaveLength(2);
  } finally {
    car.dispose();
  }
});

it("keeps breakable stock solid below its threshold and frees obsolete static stock", async () => {
  const car = await create();
  try {
    const stopped = run(car, 345, { ...forward, throttle: 0.18 }, withBlocks({ ...pole, z: 4 }));
    expect(car.hasBroken(pole.id)).toBe(false);
    expect(stopped.z).toBeLessThan(1.8);
    expect(run(car, 180, forward).z).toBeGreaterThan(5);
  } finally {
    car.dispose();
  }
});

it("holds incomplete/over-budget input, rejects invalid values and releases the session", async () => {
  const car = await create();
  try {
    const parked = car.sample();
    expect(
      car.step(1 / 120, forward, {
        ...flat,
        // All wheels still have a floor, but not the whole next hull sweep.
        covers: (_x, z, r) => z + r < rig.halfLength + 0.1,
        nearby() {
          throw Error("Out-of-window query");
        },
      }),
    ).toBe(false);
    expect(
      car.step(1 / 120, forward, {
        ...flat,
        sample(x, z) {
          return x > 0 ? undefined : flat.sample(x, z);
        },
      }),
    ).toBe(false);
    expect(
      car.step(
        1 / 120,
        forward,
        withBlocks(...Array.from({ length: 65 }, (_, i) => ({ ...pole, z: 3, id: String(i) }))),
      ),
    ).toBe(false);
    expect(car.sample()).toEqual(parked);
    expect(() => car.step(1 / 60, forward, flat)).toThrow(/step/);
    expect(() => car.step(1 / 120, { ...forward, steering: NaN }, flat)).toThrow(/step/);
    expect(() => {
      car.reset({ ...spawn, y: NaN });
    }).toThrow(/spawn/);
    expect(run(car, 120, forward).z).toBeGreaterThan(2);
  } finally {
    car.dispose();
  }
  car.dispose();
  expect(() => car.step(1 / 120, forward, flat)).toThrow(/disposed/);
  await expect(DrivePhysics.create({ ...rig, wheels: rig.wheels.slice(1) }, spawn)).rejects.toThrow(
    /four-wheel/,
  );
  await expect(DrivePhysics.create(rig, spawn, undefined, { massKg: -1 })).rejects.toThrow(
    /handling/,
  );
});

it("preserves deterministic controls through distant origin shifts with four probes and one local query per tick", async () => {
  const car = await create();
  const distant = { ...spawn, x: -1_234_567.89, z: 2_200_000.37 };
  let probes = 0,
    queries = 0,
    radius = 0;
  const ground: DriveGround = {
    sample(x, z) {
      probes++;
      return flat.sample(x, z);
    },
    nearby(_x, _z, r) {
      queries++;
      radius = Math.max(radius, r);
    },
  };
  try {
    const n = 1310;
    const local = run(car, n, forward, ground);
    expect(probes).toBe(n * 4);
    expect(queries).toBe(n);
    expect(radius).toBeLessThan(6);
    expect(local.z).toBeGreaterThan(220);
    car.reset(distant);
    const remote = run(car, n, forward);
    expect(remote.z - distant.z).toBeCloseTo(local.z, 3);
    expect(remote.x).toBeCloseTo(distant.x, 5);
    expect(remote.speed).toBeCloseTo(local.speed, 3);
    expect(remote.distanceMetres).toBeCloseTo(local.distanceMetres, 3);
  } finally {
    car.dispose();
  }
});
