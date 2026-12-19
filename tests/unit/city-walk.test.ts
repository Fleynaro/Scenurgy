import { expect, it } from "vitest";
import type { DriveGround, GroundBlock, GroundPoint } from "../../apps/client/games/drive/contact";
import { citySpawn, parkedBlock, standAt, stepWalk } from "../../apps/client/games/city/walk";

const zero = { x: 0, y: 0, z: 0, yaw: 0 };
const forward = { right: 0, forward: 1, running: false, yaw: 0 };
const car = { halfLength: 2.25, halfWidth: 1, height: 1.65 };
const wall = parkedBlock("wall", { ...zero, z: 1 }, { halfWidth: 6, halfLength: 0.025, height: 4 });
const plain = (x: number, z: number): GroundPoint => ({
  x,
  z,
  y: 0,
  nx: 0,
  ny: 1,
  nz: 0,
  kind: "terrain",
});
const ground = (
  blocks: readonly GroundBlock[] = [],
  sample: DriveGround["sample"] = plain,
): DriveGround => ({
  sample,
  nearby: (_x, _z, _r, visit) => {
    for (const block of blocks) visit(block);
  },
});

it("uses camera yaw, bounded turning and normalized diagonals in absolute metres", () => {
  const at = { ...zero, x: -912345, z: 123456, yaw: Math.PI - 0.01 };
  const moved = stepWalk(ground(), at, { ...forward, right: 1, yaw: Math.PI / 2 }, 1);
  expect(moved.speed).toBeCloseTo(1.65, 6);
  expect(moved.x - at.x).toBeCloseTo(1.65 / Math.SQRT2, 6);
  expect(moved.z - at.z).toBeCloseTo(-1.65 / Math.SQRT2, 6);
  expect(moved.yaw).toBeCloseTo((3 * Math.PI) / 4);
  const run = stepWalk(ground(), at, { ...forward, running: true, yaw: -Math.PI + 0.02 }, 1 / 60);
  expect(run.speed).toBeCloseTo(5.4, 6);
  expect(run.yaw - at.yaw).toBeCloseTo(0.03);
  expect(stepWalk(ground(), run, { ...forward, forward: 0 }, 1 / 60)).toEqual({ ...run, speed: 0 });
  expect(stepWalk(ground(), at, forward, Infinity)).toEqual({ ...at, speed: 0, blocked: true });
});

it("sweeps a runner into a rotated fence and slides along it, not through it", () => {
  const diagonal = { ...wall, yaw: Math.PI / 4 };
  const result = stepWalk(ground([diagonal]), zero, { ...forward, running: true }, 1);
  expect(result.blocked).toBe(true);
  expect(result.x).toBeLessThan(-1);
  expect(result.z).toBeGreaterThan(2);
  expect((result.x + result.z - 1) / Math.SQRT2).toBeCloseTo(-0.335, 3);
  expect(standAt(ground([diagonal]), result)).toBeDefined();
  const stop = stepWalk(ground([wall]), zero, { ...forward, running: true }, 1);
  expect(stop.z).toBeCloseTo(0.665, 3);
  expect(stepWalk(ground([wall]), stop, forward, 1 / 60).speed).toBeLessThan(0.001);
  expect(stepWalk(ground([wall]), stop, { ...forward, forward: -1 }, 0.1).z).toBeLessThan(stop.z);
});

it("checks parked cars and uses vertical separation below raised decks", () => {
  const parked = parkedBlock("sedan", { ...zero, z: 2, yaw: Math.PI / 2 }, car);
  const clear = ground([
    { ...wall, yMin: 3, yMax: 5 },
    { ...wall, yMin: -4, yMax: -1 },
  ]);
  expect(stepWalk(clear, zero, forward, 1).blocked).toBe(false);
  const result = stepWalk(clear, zero, { ...forward, running: true }, 1, [parked]);
  expect(result.blocked).toBe(true);
  expect(result.z).toBeCloseTo(0.69, 3);
  expect(standAt(clear, { ...zero, z: 1.5 }, [parked])).toBeUndefined();
  expect(standAt(clear, result, [parked])).toBeDefined();
});

it("climbs a kerb, refuses water, a steep face and a drop, and keeps the active bridge deck", () => {
  const drive = ground([], (x, z, y = 0) => ({
    ...plain(x, z),
    y: y >= 5 ? 6 : z > 0.4 ? 0.16 : 0,
    kind: "walk",
  }));
  expect(stepWalk(drive, zero, forward, 1).y).toBe(0.16);
  expect(stepWalk(drive, { ...zero, y: 6 }, forward, 1).y).toBe(6);
  for (const beyond of [
    undefined,
    { ...plain(0, 0), ny: 0.3 },
    { ...plain(0, 0), y: -2 },
    { ...plain(0, 0), y: 2 },
  ]) {
    const unsafe = ground([], (x, z) => (z >= 1 ? beyond : plain(x, z)));
    const p = stepWalk(unsafe, zero, { ...forward, running: true }, 1);
    expect(p.blocked).toBe(true);
    expect(p.z).toBeGreaterThan(0.5);
    expect(p.z).toBeLessThan(1);
  }
  const lease = { ...ground(), covers: (_x: number, z: number, r: number) => z + r < 1 };
  expect(stepWalk(lease, zero, forward, 1).z).toBeLessThan(0.7);
  expect(standAt(lease, { ...zero, z: 1 })).toBeUndefined();
});

it("keeps a bounded parked group along a rotated road with a walkable driver approach", () => {
  const start = { x: -1e6, y: 0, z: 1e6, yaw: Math.PI / 2 };
  const lane = ground([], (x, z) => ({
    ...plain(x, z),
    kind: Math.abs(z - start.z) < 2 ? "road" : "walk",
  }));
  const sizes = Array.from({ length: 20 }, () => car);
  const plan = citySpawn(lane, start, sizes);
  if (!plan) throw Error("No valid road group");
  expect(plan).toEqual(citySpawn(lane, start, sizes));
  expect(plan.cars).toHaveLength(3);
  expect(plan.cars[0]).toEqual(start);
  const blocks = plan.cars.map((p, i) => parkedBlock(String(i), p, car));
  expect(standAt(lane, plan.walker, blocks)).toEqual(plan.walker);
  expect(stepWalk(lane, plan.walker, { ...forward, yaw: Math.PI }, 0.2, blocks).blocked).toBe(
    false,
  );
  for (const [i, p] of plan.cars.entries()) {
    expect(p.z).toBeCloseTo(start.z);
    expect(p.x).toBeLessThanOrEqual(start.x);
    expect(Math.abs(p.x - start.x)).toBeLessThan(18);
    for (const other of plan.cars.slice(i + 1))
      expect(Math.abs(other.x - p.x)).toBeGreaterThan(car.halfLength * 2 + 1);
  }
});

it("validates the entire footprint and -X door reservation, never fills an unsafe quota", () => {
  const water = ground([], () => undefined);
  expect(citySpawn(water, zero, [car])).toBeUndefined();
  expect(citySpawn(ground(), zero, [])).toBeUndefined();
  const gap = ground([], (x, z) => (x >= 0.95 ? undefined : plain(x, z)));
  expect(citySpawn(gap, zero, [car])).toBeUndefined();
  const lamp = { ...wall, x: -1.65, halfWidth: 0.1, halfLength: 0.1, z: 0 };
  const alternate = citySpawn(ground([lamp]), zero, [car]);
  expect(alternate?.cars).toHaveLength(1);
  expect(alternate?.cars[0]?.z).not.toBe(0);
  const clearing = ground([], (x, z) =>
    Math.abs(x) < 2.5 && Math.abs(z) < 3.5 ? plain(x, z) : undefined,
  );
  expect(citySpawn(clearing, zero, [car, car, car])?.cars).toEqual([zero]);
});

it("avoids an open junction and does not populate a different deck across a gap", () => {
  const crossing = ground([], (x, z) => ({
    ...plain(x, z),
    kind: Math.abs(x) < 2 || Math.abs(z) < 2 ? "road" : "walk",
  }));
  const shifted = citySpawn(crossing, zero, [car]);
  expect(Math.abs(shifted?.cars[0]?.z ?? 0)).toBeGreaterThan(4);
  const split = ground([], (x, z) => ({
    ...plain(x, z),
    y: Math.abs(z) > 4 ? -6 : 0,
    kind: Math.abs(x) < 2 ? "road" : "walk",
  }));
  expect(citySpawn(split, zero, [car, car])?.cars).toEqual([zero]);
});

const idle = { ...forward, forward: 0 };

it("jumps to the same apex on different clocks, refuses a second press and lands at rest", () => {
  const yard = ground();
  const rising = stepWalk(yard, zero, { ...idle, jump: true }, 0.25);
  expect(rising.y).toBeCloseTo(1.5);
  const apex = stepWalk(yard, rising, { ...idle, jump: true }, 0.25);
  expect(apex.y).toBeCloseTo(2);
  expect(apex.elevated?.vy).toBeCloseTo(0);
  const falling = stepWalk(yard, apex, { ...idle, jump: true }, 0.25);
  expect(falling.y).toBeCloseTo(1.5);
  const landed = stepWalk(yard, falling, idle, 0.3);
  expect(landed.elevated).toBeUndefined();
  expect(landed.y).toBe(0);
  expect(stepWalk(yard, landed, { ...idle, jump: true }, 0.5).y).toBeCloseTo(apex.y);
});

it("lands on a rotated parked car, walks across the roof, falls off and can walk away", () => {
  const yard = ground();
  const at = { x: -17132, z: 23145, y: 0, yaw: -1.23 };
  const solids = [parkedBlock("car", at, car)];
  const toCar = { ...forward, yaw: at.yaw + Math.PI / 2 };
  const start = { ...at, x: at.x - 1.75 * Math.cos(at.yaw), z: at.z + 1.75 * Math.sin(at.yaw) };
  const roof = stepWalk(yard, start, { ...toCar, jump: true }, 0.9, solids);
  expect(roof.y).toBe(car.height);
  expect(roof.elevated?.vy).toBeUndefined();
  const stopped = stepWalk(yard, roof, idle, 0.12, solids);
  expect(stopped.y).toBe(car.height);
  const edge = stepWalk(yard, stopped, toCar, 0.72, solids);
  expect(edge.y).toBeLessThan(car.height);
  expect(edge.y).toBeGreaterThan(0);
  const down = stepWalk(yard, edge, idle, 0.8, solids);
  expect(down.y).toBe(0);
  expect(stepWalk(yard, down, toCar, 0.4, solids).speed).toBeGreaterThan(1.6);
});

it("lands on indexed street props, drops when support disappears and stops under overhangs", () => {
  const bench = parkedBlock(
    "bench",
    { ...zero, z: 1.8 },
    { ...car, halfLength: 0.8, height: 0.78 },
  );
  const seat = stepWalk(ground([bench]), zero, { ...forward, jump: true }, 1);
  expect(seat.y).toBe(bench.yMax);
  expect(stepWalk(ground(), seat, idle, 0.6).y).toBe(0);
  const lintel = { ...bench, yMin: 2.1, yMax: 2.15, z: 0 };
  const contact = stepWalk(ground([lintel]), zero, { ...idle, jump: true }, 0.04);
  expect(contact.y).toBeLessThanOrEqual(0.25);
  expect(stepWalk(ground([lintel]), contact, idle, 0.4).y).toBe(0);
});

it("keeps the same bridge datum and keeps falling while stalled at a missing page", () => {
  const edge = ground([], (x, z, y = 0) =>
    z >= 1 ? undefined : { ...plain(x, z), y: y > 0.5 ? 2 : 0 },
  );
  const peak = stepWalk(edge, zero, { ...forward, jump: true }, 0.5);
  expect(peak.blocked).toBe(true);
  expect(peak.waiting).toBeUndefined();
  expect(peak.z).toBeLessThan(1);
  const down = stepWalk(edge, peak, forward, 0.6);
  expect(down.y).toBe(0);
  expect(down.waiting).toBe(true);
});

it("lets feet cross a broken deck edge only onto known lower support", () => {
  const upper = { ...zero, y: 3, structural: true as const };
  const broken = ground([], (x, z) => z < 0.4
    ? { ...plain(x, z), y: 3, structural: true }
    : plain(x, z));
  const step = stepWalk(broken, upper, forward, 0.3);
  expect(step.y).toBeLessThan(3);
  expect(step.elevated?.vy).toBeLessThan(0);
  expect(stepWalk(broken, step, { ...forward, forward: 0 }, 1).y).toBe(0);
  const unknown = ground([], (x, z) => z < 0.4
    ? { ...plain(x, z), y: 3, structural: true }
    : undefined);
  const held = stepWalk(unknown, upper, forward, 0.3);
  expect(held.y).toBe(3);
  expect(held.waiting).toBe(true);
});
