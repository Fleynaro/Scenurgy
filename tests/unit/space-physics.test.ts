import { expect, it } from "vitest";
import { FixedClock } from "../../apps/client/games/clock";
import {
  SpaceFlight,
  flightFormation,
  type SpaceBody,
  type SpaceEvent,
  type SpaceInput,
} from "../../apps/client/games/space/physics";

const idle: SpaceInput = {
  throttle: 0,
  yaw: 0,
  pitch: 0,
  roll: 0,
  boost: false,
  brake: false,
  fire: false,
};
const dt = 1 / 120;
const v = (x = 0, y = 0, z = 0) => ({ x, y, z });
const profile = { thrust: 75, speedLimit: 90, turnRate: 1.4, mass: 1, emission: { period: 0.1 } };
const body = (id: string, z = 0): SpaceBody => ({
  id,
  position: v(0, 0, z),
  half: v(1, 1, 1),
  profile,
});
/** @param bodies - Initial bodies. @returns Owned session and deterministic tick runner. */
function run(...bodies: SpaceBody[]) {
  const events: SpaceEvent[] = [];
  const flight = new SpaceFlight(bodies, (e) => events.push(e));
  const tick = (count: number, input: Partial<SpaceInput> = {}) => {
    for (let i = 0; i < count; i++) flight.step(dt, { ...idle, ...input });
    const p = flight.sample()[0];
    if (!p) throw Error("Pilot missing");
    return p;
  };
  return { flight, events, tick };
}

it("maintains an active burst with limited turn authority and brakes negative throttle to rest", () => {
  const { flight, tick } = run(body("pilot"));
  const spooled = tick(120, { throttle: 1 }).speed;
  expect(spooled).toBeGreaterThan(69);
  expect(spooled).toBeLessThan(75);
  const atLimit = tick(120, { throttle: 1 });
  expect(atLimit.speed).toBeCloseTo(90, 5);
  const faster = tick(120, { throttle: 1, boost: true });
  expect(faster.speed).toBeCloseTo(180, 5);
  const turned = tick(120, { yaw: 1 });
  expect(turned.rotation.y).toBeGreaterThan(0.4);
  expect(turned.speed).toBeCloseTo(faster.speed, 7);
  // Boost persists after a tap, but the nose travels a shorter arc than at half power.
  expect(turned.drive?.mode).toBe("boost");
  const turn = 2 * Math.atan2(turned.rotation.y, turned.rotation.w);
  expect(turn).toBeLessThan(profile.turnRate * 0.7);
  expect(turned.velocity.x).toBeCloseTo(faster.speed * Math.sin(turn), 7);
  expect(turned.position.x - faster.position.x).toBeGreaterThan(65);
  const away = tick(120);
  expect(away.speed).toBeCloseTo(faster.speed, 5);
  expect(away.velocity.x).toBeGreaterThan(60);
  expect(tick(400, { brake: true }).speed).toBeLessThan(0.01);
  flight.reset();
  expect(tick(120, { throttle: -1 }).position).toEqual(v());
  tick(60, { throttle: 1 });
  expect(tick(240, { throttle: -1, boost: true }).velocity).toEqual(v());
  flight.reset();
  const q = tick(4800, { roll: 1, yaw: 0.6, pitch: -0.2 }).rotation;
  expect(Math.hypot(q.x, q.y, q.z, q.w)).toBeCloseTo(1, 8);
  expect(q.z).not.toBe(0);
});

it("sweeps a thin oblique contact within one tick and conserves linear momentum", () => {
  const yaw = 0.27;
  const { flight, tick, events } = run(
    { ...body("pilot"), velocity: v(0, 0, 3600) },
    {
      ...body("small", 15),
      half: v(3, 1, 0.015),
      rotation: { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) },
      profile: { ...profile, mass: 4 },
    },
  );
  const p = tick(1);
  const q = flight.sample()[1];
  if (!q) throw Error("Missing contact");
  expect(p.position.z).toBeLessThan(q.position.z);
  expect(q.velocity.z).toBeGreaterThan(0);
  expect(p.velocity.z + 4 * q.velocity.z).toBeCloseTo(3600, 6);
  expect(p.velocity.x + 4 * q.velocity.x).toBeCloseTo(0, 6);
  expect(Math.abs(p.velocity.x)).toBeGreaterThan(100);
  expect(events.map((e) => [e.kind, e.id])).toEqual([
    ["bump", "pilot"],
    ["bump", "small"],
  ]);
  expect(p.integrity).toBeLessThan(q.integrity);
  expect(flight.sample(0.5)[0]?.position.z).toBeCloseTo(p.position.z / 2, 6);
});

it("handles two moving contacts, transfers off-centre spin and emits once per touch", () => {
  const { flight, tick, events } = run(
    { ...body("first", -4), position: v(1.2, 0, -4), velocity: v(0, 0, 40) },
    { ...body("other", 4), velocity: v(0, 0, -40) },
  );
  tick(18);
  const other = flight.sample()[1];
  expect(other?.rotation.y).not.toBeCloseTo(0, 4);
  expect(events.filter((e) => e.id === "first")).toHaveLength(1);
  const stopped = tick(480, { brake: true });
  // The other hull can spin. The pilot must not inherit a permanent
  // steering command, even without a reset after clipping a wing.
  expect(stopped.rotation.y).toBeCloseTo(0, 6);
  expect(tick(120).rotation).toEqual(stopped.rotation);
  const { tick: rest, events: quiet } = run(body("a"), body("b", 1.9));
  expect(rest(30).position.z).toBeLessThan(0);
  expect(quiet).toHaveLength(0);
});

it("keeps a real gap open for both motion and flashes and uses the nearest occupied surface", () => {
  const { tick, events } = run(
    { ...body("pilot"), velocity: v(0, 0, 100) },
    {
      ...body("gate", 5),
      half: v(4, 2, 1),
      hits: [-3, 3].map((x) => ({ center: v(x), half: v(1, 2, 1) })),
    },
    body("distant", 90),
    body("near", 25),
  );
  const moving = tick(14, { fire: true });
  expect(moving.position.z).toBeGreaterThan(8);
  expect(events.map((e) => e.kind)).toEqual(["launch", "hit", "launch", "hit"]);
  expect(events[0]?.end.z).toBeCloseTo(24);
  expect(events[1]?.id).toBe("near");
  expect(events[1]?.direction.z).toBe(-1);
});

it("obeys the builder's minimum cue period and retires each contact only once", () => {
  const { flight, tick, events } = run(body("pilot"), body("contact", 10));
  tick(48, { fire: true });
  expect(events.filter((e) => e.kind === "hit")).toHaveLength(4);
  tick(24, { fire: true });
  expect(events.filter((e) => e.kind === "disabled")).toHaveLength(1);
  expect(events.filter((e) => e.kind === "hit")).toHaveLength(5);
  expect(flight.sample()[1]).toMatchObject({ integrity: 0, disabled: true });
  expect(tick(120, { throttle: 1 }).position.z).toBeGreaterThan(20);
  flight.reset();
  expect(flight.sample()[1]).toMatchObject({ integrity: 1, disabled: false });
  const slow = run(
    { ...body("pilot"), profile: { ...profile, emission: { period: 0.31 } } },
    body("contact", 10),
  );
  slow.tick(38, { fire: true });
  expect(slow.events.filter((e) => e.kind === "launch")).toHaveLength(1);
});

it("makes capital hulls survive a short burst without suppressing local impact events", () => {
  const { flight, tick, events } = run(body("pilot"), {
    ...body("capital", 10),
    profile: { ...profile, mass: 112 },
  });
  tick(120, { fire: true });
  expect(events.filter((event) => event.kind === "hit")).toHaveLength(10);
  expect(events.filter((event) => event.kind === "disabled")).toHaveLength(0);
  expect(flight.sample()[1]?.integrity).toBeGreaterThan(0.85);
});

it("recentres raw pack cells and repeats the same poses through different frame cadences", () => {
  const ships = ["pilot", "first", "second"].map((id) => ({
    id,
    center: [10, -8, 0] as const,
    half: [5, 4, 12] as const,
    hits: [{ center: [10, -8, 0] as const, half: [4, 3, 11] as const }],
    profile,
  }));
  const bodies = flightFormation(ships, 4813);
  expect(bodies[1]?.hits?.[0]?.center).toEqual(v());
  expect(bodies).toEqual(flightFormation(ships, 4813));
  expect(bodies).not.toEqual(flightFormation(ships, 4814));
  const { flight, events } = run(...bodies);
  const simulate = (frames: number) => {
    const clock = new FixedClock();
    flight.reset();
    for (let i = 0; i < frames; i++)
      clock.advance(1 / frames, (s) => {
        flight.step(s, { ...idle, throttle: 1, fire: true });
      });
    return flight.sample();
  };
  const first = simulate(30);
  expect(events[1]?.id).toBe("first");
  expect(simulate(60)).toEqual(first);
  expect(simulate(120)).toEqual(first);
});

it("rejects invalid ticks, duplicate occurrence IDs, oversized fleets and malformed shapes before stepping", () => {
  const { flight } = run(body("pilot"));
  const before = flight.sample();
  expect(() => {
    flight.step(1 / 60, idle);
  }).toThrow(/step/);
  expect(() => {
    flight.step(dt, { ...idle, pitch: NaN });
  }).toThrow(/step/);
  expect(() => flight.sample(-1)).toThrow();
  expect(flight.sample()).toEqual(before);
  expect(() => run(body("x"), body("x"))).toThrow();
  expect(() => run(...Array.from({ length: 8 }, (_, i) => body(String(i))))).toThrow();
  expect(() => run({ ...body("x"), rotation: { ...v(), w: 0 } })).toThrow();
  expect(() => run({ ...body("x"), half: v(1, -1, 1) })).toThrow();
  expect(() => run({ ...body("x"), profile: { ...profile, mass: NaN } })).toThrow();
  expect(() =>
    run({
      ...body("x"),
      hits: Array.from({ length: 17 }, () => ({ center: v(), half: v(1, 1, 1) })),
    }),
  ).toThrow();
});

it("does not stall an unrelated body while two hulls graze and spin apart", () => {
  const { flight, tick } = run(
    { ...body("player"), position: v(1.9, 0, -4.1), velocity: v(0, 0, 40) },
    { ...body("other", 4.1), velocity: v(0, 0, -40) },
    { ...body("spectator", 300), velocity: v(0, 12, 0) },
  );
  tick(120);
  expect(flight.sample()[2]?.position.y).toBeCloseTo(12, 5);
});
