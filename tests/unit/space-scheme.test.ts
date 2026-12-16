import { afterEach, expect, it, vi } from "vitest";
import { FlightInputs } from "../../apps/client/games/space/controls";
import { clearRetiredFlightScheme, flightHints } from "../../apps/client/games/space/scheme";
import { createDrive, driveTick } from "../../apps/client/games/space/flight-motion";

const hull = { thrust: 70, speedLimit: 105, turnRate: 1.25, mass: 2, emission: { period: 0.2 } };
const dt = 1 / 120;

afterEach(() => vi.unstubAllGlobals());

it("uses only Classic keys under normal or stale browser storage", () => {
  const key = "scenurgy.games.space.controls.v1";
  const stored = new Map([[key, "squadrons"], ["other-preference", "keep"]]);
  vi.stubGlobal("localStorage", { removeItem: (item: string) => stored.delete(item) });
  clearRetiredFlightScheme();
  expect(stored.has(key)).toBe(false);
  expect(stored.get("other-preference")).toBe("keep");
  vi.stubGlobal("localStorage", { removeItem: () => { throw Error("blocked"); } });
  expect(clearRetiredFlightScheme).not.toThrow();
  const keys = new FlightInputs();
  expect(keys.lookKey).toBe("KeyZ");
  expect(keys.key("KeyX", true)).toBe(false);
  expect(keys.key("Digit1", true)).toBe(false);
  expect(keys.key("Space", true)).toBe(true);
  expect(keys.sample()).toMatchObject({ brake: true, throttle: 0, boost: false });
  keys.clear();
  expect(keys.key("ShiftRight", true)).toBe(true);
  expect(keys.sample()).toMatchObject({ brake: false, throttle: 0, boost: true });
  expect(flightHints().join(" ")).toMatch(/Hold Shift.*Boost/u);
});

it("preserves direct W acceleration and coasts immediately on release", () => {
  const keys = new FlightInputs(), drive = createDrive();
  const step = (count: number) => {
    for (let i = 0; i < count; i++) driveTick(drive, keys.sample(dt), hull, dt);
  };
  keys.key("KeyW", true);
  step(80);
  const speed = drive.speed;
  expect(speed).toBeGreaterThan(10);
  expect(speed).toBeLessThan(hull.speedLimit);
  keys.key("KeyW", false);
  step(150);
  expect(drive.speed).toBe(speed);
  expect(drive.mode).toBe("cruise");
  expect(drive.throttle).toBe(0);
  keys.key("KeyS", true);
  step(240);
  expect(drive.speed).toBe(0);
  expect(drive.mode).toBe("stopped");
});

it("drains a held Shift reserve, keeps overspeed momentum and never recharges while held", () => {
  const keys = new FlightInputs(), drive = createDrive();
  const step = (count: number) => {
    for (let i = 0; i < count; i++) driveTick(drive, keys.sample(dt), hull, dt);
  };
  keys.key("ShiftLeft", true);
  step(300);
  expect(drive.mode).toBe("boost");
  expect(drive.speed).toBeGreaterThan(hull.speedLimit);
  expect(drive.charge).toBeCloseTo(1 - 2.5 / 8, 9);
  const first = { ...drive };
  keys.key("ShiftLeft", false);
  step(72);
  expect(drive.charge).toBe(first.charge);
  expect(drive.speed).toBe(first.speed);
  expect(drive.mode).toBe("cruise");
  step(365);
  expect(drive.charge).toBeGreaterThan(first.charge);
  keys.key("ShiftLeft", true);
  step(1200);
  expect(drive.charge).toBe(0);
  expect(drive.speed).toBe(first.speed);
  expect(drive.mode).toBe("cruise");
  // Brake takes priority without interpreting the physically held Shift as
  // release, so neither power nor charging is available.
  keys.key("Space", true);
  step(480);
  expect(drive.speed).toBe(0);
  expect(drive.charge).toBe(0);
  keys.key("Space", false);
  step(240);
  expect(drive.charge).toBe(0);
  expect(drive.speed).toBe(0);
  keys.key("ShiftLeft", false);
  step(1440 + 72);
  expect(drive.charge).toBeCloseTo(1, 9);
  keys.press("boost", true);
  step(120);
  expect(drive.speed).toBeGreaterThan(50);
  expect(drive.charge).toBeCloseTo(0.875, 9);
});

it("drops held controls on pause, clears pointer motion and keeps A/D independent", () => {
  const keys = new FlightInputs();
  keys.key("KeyW", true);
  keys.key("KeyA", true);
  keys.key("ShiftLeft", true);
  keys.steer(-0.4, 0.12);
  const active = keys.sample(dt);
  expect(active).toMatchObject({ throttle: 1, boost: true, roll: -1 });
  expect(active.yaw).toBeGreaterThan(0);
  keys.clear();
  expect(keys.sample(dt)).toMatchObject({ throttle: 0, boost: false, brake: false, roll: 0, yaw: 0, pitch: 0 });
});

it("accepts Alt as a separate held input, including alongside brake or boost", () => {
  const keys = new FlightInputs();
  keys.key("AltLeft", true);
  keys.key("ShiftLeft", true);
  expect(keys.sample()).toMatchObject({ autoRoll: true, boost: true, throttle: 0 });
  keys.key("KeyS", true);
  expect(keys.sample()).toMatchObject({ autoRoll: true, boost: false, boostHeld: true, brake: true });
  keys.key("AltLeft", false);
  expect(keys.sample().autoRoll).toBe(false);
});
