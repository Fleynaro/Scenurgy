import { expect, it, vi } from "vitest";
import { FlightInputs } from "../../apps/client/games/space/controls";
import { SpaceFlight } from "../../apps/client/games/space/physics";
import { loadFlightScheme, saveFlightScheme } from "../../apps/client/games/space/scheme";

it("preserves roll and maps either layout to exactly the same physical trajectory", () => {
  const modern = new FlightInputs();
  const classic = new FlightInputs("legacy");
  const make = () => new SpaceFlight([{
    id: "player", position: { x: 0, y: 0, z: 0 }, half: { x: 2, y: 1, z: 5 },
    profile: { thrust: 80, speedLimit: 140, turnRate: 1.5, mass: 1, emission: { period: 0.1 } },
  }]);
  const first = make();
  const second = make();
  expect(modern.lookKey).toBe("KeyL");
  expect(classic.lookKey).toBe("KeyZ");
  expect(modern.key("ShiftLeft", true)).toBe(true);
  expect(modern.sample().drift).toBe(true);
  modern.key("ShiftLeft", false);
  const dt = 1 / 120;
  for (const [a,b] of [
    ["KeyW","KeyW"],["KeyA","KeyA"],["Space","ShiftRight"],["KeyD","KeyD"],["KeyS","Space"],
  ] as const) {
    modern.key(a,true);
    classic.key(b,true);
    for (const input of [modern,classic]) {
      input.steer(0.034,-0.008,0.29);
      const roll = a === "KeyA" ? -1 : a === "KeyD" ? 1 : 0;
      expect(input.sample()).toMatchObject({ roll, boost: a === "Space", brake: a === "KeyS" });
    }
    for (let i=0;i<45;++i) {
      const x=modern.sample(dt,1.5), y=classic.sample(dt,1.5);
      expect(x).toEqual(y);
      first.step(dt,x);
      second.step(dt,y);
    }
    expect(first.sample()).toEqual(second.sample());
    modern.key(a,false);
    classic.key(b,false);
  }
});

it("does not replay a held brake or pending look as a new throttle command", () => {
  const input=new FlightInputs("legacy");
  input.press("rollRight",true);
  input.key("Space",true);
  input.steer(0.12,-0.06);
  input.setScheme("squadrons");
  expect(input.sample(1/120,1)).toMatchObject({
    roll:0, yaw:0, pitch:0, throttle:0, boost:false, brake:false,
  });
  input.key("Space",true);
  expect(input.sample().boost).toBe(true);
  input.key("KeyS",true);
  expect(input.sample()).toMatchObject({ throttle:0, boost:false, brake:true });
});

it("saves the per-game layout and supports blocked or invalid storage", () => {
  const data = new Map<string,string>();
  try {
    vi.stubGlobal("localStorage",{
      getItem:(key:string)=>data.get(key),
      setItem:(key:string,value:string)=>data.set(key,value),
    });
    expect(loadFlightScheme()).toBe("squadrons");
    saveFlightScheme("legacy");
    expect(loadFlightScheme()).toBe("legacy");
    for (const key of data.keys()) data.set(key,"unknown");
    expect(loadFlightScheme()).toBe("squadrons");
    vi.stubGlobal("localStorage",null);
    expect(()=>saveFlightScheme("legacy")).not.toThrow();
    expect(loadFlightScheme()).toBe("squadrons");
  } finally {
    vi.unstubAllGlobals();
  }
});

const step = 1 / 120;
const pilot = {
  id: "player", position: { x: 0, y: 0, z: 0 }, half: { x: 2, y: 1, z: 5 },
  profile: { thrust: 80, speedLimit: 140, turnRate: 1.5, mass: 1, emission: { period: 0.1 } },
};

/** @returns A real key buffer, fixed-step world and replay helper for one pilot.
 * @param legacy - Use Classic bindings for this input buffer only. */
function harness(legacy = false) {
  const keys = new FlightInputs(legacy ? "legacy" : "squadrons");
  const world = new SpaceFlight([pilot]);
  function advance(ticks: number, turn = false) {
    for (let i = 0; i < ticks; i++) {
      if (turn) keys.steer(-0.004, 0);
      world.step(step, keys.sample(step, pilot.profile.turnRate));
    }
    const p = world.sample()[0];
    if (!p?.drive) throw Error("Missing drive");
    return { ...p, drive: p.drive };
  }
  function tap(code: string) {
    keys.key(code, true);
    keys.key(code, false);
  }
  return { keys, world, advance, tap };
}

it("replays both layouts identically through partial power, release, coast, turn, boost, slide and stop", () => {
  const a = harness(), b = harness(true);
  function replay(ticks: number, left?: string, right = left, turn = false) {
    if (left) a.keys.key(left, true);
    if (right) b.keys.key(right, true);
    const first = a.advance(ticks, turn);
    const second = b.advance(ticks, turn);
    if (left) a.keys.key(left, false);
    if (right) b.keys.key(right, false);
    // Compare the complete pose, not rounded HUD text or just the speed.
    expect(second).toEqual(first);
    return first;
  }
  expect(replay(36, "KeyW").drive.throttle).toBeCloseTo(0.5, 10);
  const cruise = replay(220);
  expect(cruise.speed).toBeCloseTo(70, 9);
  const bank = replay(55, "KeyA", "KeyA", true);
  expect(bank.position.x).toBeGreaterThan(0);
  expect(bank.rotation).not.toEqual(cruise.rotation);
  replay(40);
  const boost = replay(80, "Space", "ShiftRight");
  expect(boost.drive.mode).toBe("boost");
  expect(boost.drive.charge).toBeLessThan(1);
  const slide = replay(78, "ShiftLeft", "KeyX", true);
  expect(slide.drive.mode).toBe("drift");
  expect(slide.speed).toBeLessThan(boost.speed);
  expect(slide.drive.charge).toBe(boost.drive.charge);
  const catchUp = replay(5);
  expect(catchUp.drive.mode).toBe("recover");
  expect(replay(480, "KeyS", "Space").speed).toBe(0);
  const still = replay(60);
  expect(replay(120, undefined, undefined, true).position).toEqual(still.position);
});

it("a remap with held keys neither changes the ongoing state nor reinterprets the old key", () => {
  const changed = harness(), control = harness();
  for (const sim of [changed, control]) {
    sim.keys.key("KeyW", true);
    sim.advance(30);
    sim.keys.key("KeyW", false);
    sim.keys.key("Space", true);
    sim.advance(60, true);
  }
  const before = changed.world.sample();
  changed.keys.setScheme("legacy");
  // Pausing both flights clears pending screen deltas and all held controls.
  // Only the first flight changes bindings; neither solver is reset.
  control.keys.clear();
  expect(changed.world.sample()).toEqual(before);
  expect(changed.keys.sample()).toMatchObject({ boost: false, brake: false, drift: false });
  expect(changed.advance(35)).toEqual(control.advance(35));
  changed.keys.key("Space", false);
  changed.keys.key("KeyX", true);
  control.keys.key("ShiftRight", true);
  expect(changed.advance(80, true)).toEqual(control.advance(80, true));
});

it("preserves the pre-turn chord through a drift, even in interpolated samples, then rejoins smoothly", () => {
  const { keys, advance, tap, world } = harness();
  keys.key("KeyW", true);
  advance(36);
  keys.key("KeyW", false);
  tap("Space");
  expect(keys.sample().boost).toBe(true); // render peek must not swallow a tap
  const fast = advance(120);
  expect(fast.drive.mode).toBe("boost");
  keys.key("ShiftLeft", true);
  const drift = advance(100, true);
  expect(drift.rotation.y).toBeGreaterThan(0.5);
  expect(drift.position.x).toBe(0);
  expect(drift.position.z).toBeGreaterThan(fast.position.z + 100);
  expect(drift.velocity.x).toBe(0);
  expect(world.sample(0.5)[0]?.velocity.x).toBe(0);
  keys.key("ShiftLeft", false);
  const joined = advance(1);
  expect(joined.velocity.x).toBeGreaterThan(0);
  expect(joined.velocity.x).toBeLessThan(drift.speed * 0.02);
  const aligned = advance(420);
  expect(aligned.speed).toBeCloseTo(70, 5);
  expect(aligned.velocity.x / aligned.speed).toBeCloseTo(2 * aligned.rotation.y * aligned.rotation.w, 8);
});

it("turns fastest at the centre, slower at high throttle and much slower at rest", () => {
  function turn(ticks: number, boost = false) {
    const { keys, advance, tap } = harness();
    keys.key("KeyW", true);
    advance(ticks);
    keys.key("KeyW", false);
    advance(300);
    if (boost) tap("Space");
    const pose = advance(100, true);
    return 2 * Math.atan2(pose.rotation.y, pose.rotation.w);
  }
  const rest = turn(0), middle = turn(36), high = turn(72), boosted = turn(72, true);
  expect(rest).toBeGreaterThan(0);
  expect(rest).toBeLessThan(0.45 * middle);
  expect(high).toBeLessThan(0.9 * middle);
  expect(boosted).toBeLessThan(high);
});

it("requires engine priority to replenish a finite burst and a fresh press to spend it", () => {
  const { keys, advance, tap, world } = harness();
  keys.key("ShiftLeft", true);
  expect(advance(45).drive.mode).toBe("stopped");
  keys.key("ShiftLeft", false);
  keys.key("Space", true);
  const spent = advance(1100);
  expect(spent.drive.charge).toBe(0);
  expect(spent.drive.mode).not.toBe("boost");
  expect(advance(500).drive.charge).toBe(0);
  tap("Numpad1");
  const charging = advance(360);
  expect(charging.drive.power).toBe("engines");
  expect(charging.drive.charge).toBeCloseTo(0.25, 6);
  expect(charging.drive.mode).not.toBe("boost");
  tap("Digit4");
  expect(advance(120).drive.charge).toBe(charging.drive.charge);
  keys.key("Space", false);
  tap("Space");
  const burst = advance(40);
  expect(burst.drive.mode).toBe("boost");
  expect(burst.drive.charge).toBeLessThan(charging.drive.charge);
  tap("Space");
  expect(advance(1).drive.mode).not.toBe("boost");
  world.reset();
  expect(advance(1).drive).toEqual({ throttle: 0, charge: 1, mode: "stopped", power: "balanced" });
});

it("expires a held drift, and a short decrease changes the persistent setting without stopping", () => {
  const { keys, advance, tap } = harness();
  keys.key("KeyW", true);
  advance(255);
  keys.key("KeyW", false);
  keys.key("KeyS", true);
  advance(36);
  keys.key("KeyS", false);
  expect(advance(460).speed).toBeCloseTo(70, 5);
  tap("Space");
  advance(60);
  keys.key("ShiftRight", true);
  expect(advance(100).drive.mode).toBe("drift");
  expect(advance(420).drive.mode).not.toBe("drift");
});
