import { expect, it } from "vitest";
import { Vector3, Quaternion } from "@babylonjs/core/Maths/math.vector";
import { battleFormation, type Battle } from "../../apps/client/games/space/battle";
import { SpaceFlight, flightFormation, type SpaceInput } from "../../apps/client/games/space/physics";
import { createDrive, driveTick, followAttitude, followVelocity } from "../../apps/client/games/space/flight-motion";

const dt = 1 / 120;
const idle: SpaceInput = {
  throttle: 0, yaw: 0, roll: 0, pitch: 0, brake: false, boost: false, fire: false,
};
const heavy = { thrust: 24, speedLimit: 104, turnRate: 0.45, mass: 220, emission: { period: 0.6 } };
const quick = { thrust: 103, speedLimit: 347, turnRate: 2.09, mass: 1, emission: { period: 0.2 } };
const origin = { x: 0, y: 0, z: 0 };
const direction = ({x, y, z, w}: {x: number; y: number; z: number; w: number}) =>
  new Vector3(2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y));

it("settles at true zero, prevents a stationary spin, and nudges forward only on steering", () => {
  const world = new SpaceFlight([{ id: "pilot", position: origin, half: {x: 2, y: 1, z: 3}, profile: quick }]);
  const run = (n: number, input: Partial<SpaceInput> = {}) => {
    for (let i = 0; i < n; i++) world.step(dt, { ...idle, ...input });
    const pose = world.sample()[0];
    if (!pose) throw Error("No player pose");
    return pose;
  };
  const initial = run(1, {throttle: 1});
  expect(initial.speed).toBeGreaterThan(0);
  expect(initial.speed).toBeLessThan(0.1);
  const accelerating = run(120, {throttle: 1});
  expect(accelerating.drive?.throttle).toBe(1);
  const released = run(120);
  expect(released.speed).toBe(accelerating.speed);
  expect(released.drive?.throttle).toBe(0);
  expect(run(240).speed).toBe(accelerating.speed);
  expect(run(480, { throttle: 1 }).speed).toBeCloseTo(quick.speedLimit, 10);
  const stopped = run(250, { throttle: 1, boost: true, brake: true });
  expect(stopped.speed).toBe(0);
  expect(stopped.velocity).toEqual(origin);
  const rollOnly = run(160, { roll: 0.7 });
  expect(rollOnly.position).toEqual(stopped.position);
  expect(rollOnly.rotation).toEqual(stopped.rotation);
  const heldBrake = run(60, { yaw: 1, pitch: 1, roll: 1, brake: true });
  expect(heldBrake.position).toEqual(stopped.position);
  expect(heldBrake.rotation).toEqual(stopped.rotation);
  expect(run(60)).toEqual(heldBrake);

  const first = run(1, { yaw: 0.75, pitch: 0.3 });
  expect(first.speed).toBeGreaterThan(0);
  expect(first.speed).toBeLessThan(0.2);
  expect(first.drive).toMatchObject({ throttle: 0, charge: 1, mode: "assist" });
  expect(first.rotation).not.toEqual(stopped.rotation);
  expect(first.position).not.toEqual(stopped.position);
  const crawl = run(100, { yaw: 0.75, pitch: 0.3, roll: 0.7 });
  expect(crawl.speed).toBeGreaterThan(0.3);
  expect(crawl.speed).toBeLessThanOrEqual(2);
  expect(crawl.drive).toMatchObject({ throttle: 0, charge: stopped.drive?.charge, mode: "cruise" });
  expect(Math.abs(crawl.bank ?? 0)).toBeGreaterThan(0.25);
  const coasting = run(120);
  expect(coasting.speed).toBeCloseTo(crawl.speed, 8);
  expect(run(240, { brake: true }).speed).toBe(0);
  const small = run(1, { yaw: 1, pitch: 1 });
  world.clearSteering(); // Same operation wired to real pause.
  const resumed = run(20);
  expect(resumed.rotation).toEqual(small.rotation);
  expect(resumed.speed).toBeCloseTo(small.speed, 9);
  const departing = run(75, {throttle: 1});
  const travel = Vector3.FromArray(Object.values(departing.velocity)).normalize();
  expect(Vector3.Dot(direction(departing.rotation), travel)).toBeCloseTo(1, 9);
  expect(departing.speed).toBeGreaterThan(0);
  expect(departing.position).not.toEqual(stopped.position);
});

it("limits even a discontinuous stage pose request by profile, including a yaw wrap", () => {
  const stop = { ...createDrive(), speed: 80, spool: 1.2 };
  driveTick(stop, { throttle: -1, boost: true, brake: false }, quick, dt);
  expect(stop.speed).toBeGreaterThan(0);
  expect(stop.speed).toBeLessThan(80);
  const stressed = Vector3.Zero(), nimble = Vector3.Zero(), tmp = Vector3.Zero();
  followVelocity(stressed, new Vector3(20, 0, 20), tmp, heavy.thrust * 0.38, 3.6, dt);
  followVelocity(nimble, new Vector3(20, 0, 20), tmp, quick.thrust * 0.86, 7, dt);
  expect(stressed.length()).toBeCloseTo(heavy.thrust * 0.38 * dt, 10);
  expect(nimble.length()).toBeGreaterThan(stressed.length() * 5);
  const prior = Quaternion.RotationYawPitchRoll(Math.PI - 0.1, 0, 0);
  const before = prior.clone();
  const next = Quaternion.RotationYawPitchRoll(-Math.PI + 0.1, 0, 0);
  const gap = (a: Quaternion, b: Quaternion) => 2 * Math.acos(Math.min(1, Math.abs(Quaternion.Dot(a,b))));
  followAttitude(prior, next, 0.13, 8, dt);
  expect(gap(before, prior)).toBeCloseTo(0.13 * dt, 8);
  expect(gap(prior, next)).toBeLessThan(gap(before, next));
});

it("moves every capital in a four-hull cast and respects profile bounds during real simulation", () => {
  const parts = [
    { capital: false, ally: true, duty: "multirole", mark: origin },
    { capital: true, ally: true, duty: "carrier", mark: origin },
    { capital: true, ally: true, duty: "escort", mark: origin },
    { capital: true, ally: false, duty: "destroyer", mark: origin },
    { capital: true, ally: false, duty: "frigate", mark: origin },
    { capital: false, ally: true, duty: "interceptor", mark: origin },
    { capital: false, ally: false, duty: "bomber", mark: origin },
  ] as const;
  const battle: Battle = { parts, scale: 1, seed: 57, difficulty: "standard" };
  const bodies = battleFormation(battle, parts.map(({capital}, i) => ({
    id: String(i), half: capital ? [38, 35, 105] : [4, 1.5, 6], center: [0,0,0],
    profile: capital ? heavy : quick,
  })), (asset) => {
    const first = flightFormation([asset], battle.seed)[0];
    if (!first) throw Error("No fixture holder");
    return first;
  });
  const sim = new SpaceFlight(bodies, undefined, "surfaces", battle);
  const initial = sim.sample().map(({ position }) => position.x);
  let previous = sim.sample();
  for (let i = 0; i < 600; i++) {
    sim.step(dt, idle);
    const next = sim.sample();
    for (const [j, pose] of next.entries()) {
      const old = previous[j], part = parts[j];
      if (!j || !old || !part || pose.disabled || old.disabled) continue;
      const {x, y, z, w} = pose.rotation, b = old.rotation;
      const dot = Math.abs(x*b.x + y*b.y + z*b.z + w*b.w);
      const angular = 2 * Math.acos(Math.min(1, dot)) / dt;
      const grade = part.capital ? heavy : quick;
      expect(angular).toBeLessThanOrEqual(grade.turnRate * (part.capital ? 0.19 : 0.72) + 1e-5);
      expect(Math.abs(pose.speed - old.speed)).toBeLessThanOrEqual(grade.thrust * (part.capital ? 0.38 : 0.86) * dt + 1e-6);
    }
    previous = next;
  }
  for (let i = 1; i <= 4; i++) {
    const p = previous[i];
    if (!p) throw Error("Expected a capital pose");
    expect(p.speed).toBeGreaterThan(1.5);
    expect(p.speed).toBeLessThan(15);
    expect(Math.abs(p.position.x - (initial[i] ?? 0))).toBeGreaterThan(10);
  }
});

it("uses the shared reserve for fast body-only roll without imposing a camera spin", () => {
  const dt = 1 / 120;
  const drive = (velocity = 50) => new SpaceFlight([{
    id: "probe", position: origin, half: { x: 2, y: 1, z: 3 }, profile: quick,
    velocity: { x: 0, y: 0, z: velocity },
  }]);
  function play(world: SpaceFlight, steps: number, input: Partial<SpaceInput>) {
    for (let tick = 0; tick < steps; tick++) world.step(dt, { ...idle, ...input });
    const pose = world.sample()[0];
    if (!pose) throw Error("Missing model pose");
    return pose;
  }
  const slow = play(drive(), 120, { roll: -1 });
  expect(Math.abs(slow.bank ?? 0)).toBeGreaterThan(0.55);
  expect(Math.abs(slow.bank ?? 0)).toBeLessThan(0.76);
  expect(slow.viewBank).toBeCloseTo(slow.bank ?? NaN, 10);
  expect(slow.drive?.charge).toBe(1);
  const rapid = drive();
  const fast = play(rapid, 120, { autoRoll: true });
  expect(Math.abs(fast.bank ?? 0)).toBeGreaterThan(5 * Math.abs(slow.bank ?? 0));
  expect(fast.viewBank).toBe(0);
  expect(fast.speed).toBeCloseTo(50, 8);
  expect(fast.drive).toMatchObject({ autoRoll: true, throttle: 0 });
  expect(fast.drive?.charge).toBeCloseTo(0.75, 9);
  const boost = play(drive(), 120, { boost: true });
  const combined = play(drive(), 120, { boost: true, autoRoll: true });
  expect(boost.drive?.charge).toBeCloseTo(0.875, 9);
  expect(combined.drive?.charge).toBeCloseTo(0.625, 9);
  expect(combined.speed).toBeCloseTo(boost.speed, 8);
  expect(combined.viewBank).toBe(0);
  const spent = play(rapid, 400, { autoRoll: true });
  expect(spent.drive?.charge).toBe(0);
  const stillHeld = play(rapid, 300, { autoRoll: true });
  expect(stillHeld.bank).toBe(spent.bank);
  expect(stillHeld.viewBank).toBe(0);
  expect(stillHeld.drive?.charge).toBe(0);
  const unheld = play(rapid, 170, {});
  expect(unheld.bank).toBe(spent.bank);
  expect(unheld.drive?.charge).toBeGreaterThan(0);
  const stopped = play(drive(0), 300, { autoRoll: true });
  expect(stopped.drive).toMatchObject({ autoRoll: false, charge: 1, throttle: 0 });
  expect(stopped.bank).toBe(0);
  expect(stopped.speed).toBe(0);
});
