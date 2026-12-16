import { expect, it } from "vitest";
import {
  exhaustTarget,
  idleExhaust,
  runningExhaust,
  spoolExhaust,
} from "../../apps/client/games/space/propulsion-light";

it("begins at idle, rises gradually with forward power and keeps boost distinct", () => {
  expect(exhaustTarget(0, false, false)).toBe(idleExhaust);
  expect(exhaustTarget(-1, false, false)).toBe(idleExhaust);
  expect(exhaustTarget(1, true, true)).toBe(idleExhaust);
  const regular = exhaustTarget(1, false, false);
  expect(exhaustTarget(0.5, false, false)).toBeLessThan(regular);
  expect(regular).toBeLessThan(exhaustTarget(1, true, false));
  const first = spoolExhaust(idleExhaust, regular, 1 / 60);
  expect(first).toBeGreaterThan(idleExhaust);
  expect(first - idleExhaust).toBeLessThan(0.09);
  expect(spoolExhaust(first, regular, 0.4)).toBeCloseTo(regular, 1);
});

it("uses the same light envelope at different frame rates and fades rather than snapping", () => {
  const target = exhaustTarget(1, true, false);
  for (const hz of [30, 60, 120]) {
    let now = idleExhaust;
    for (let i = 0; i < 0.5 * hz; i++) now = spoolExhaust(now, target, 1 / hz);
    expect(now).toBeCloseTo(spoolExhaust(idleExhaust, target, 0.5), 12);
  }
  expect(spoolExhaust(target, idleExhaust, 0)).toBe(target);
  let now = target;
  for (let i = 0; i < 30; i++) {
    const next = spoolExhaust(now, idleExhaust, 1 / 60);
    expect(next).toBeLessThan(now);
    expect(next).toBeGreaterThan(idleExhaust);
    now = next;
  }
  expect(now - idleExhaust).toBeLessThan(0.11);
});

it("lights the actual moving hull progressively without tying it to the player's controls", () => {
  expect(runningExhaust(0, 100)).toBe(idleExhaust);
  const heavy = runningExhaust(6, 100);
  const interceptor = runningExhaust(65, 300);
  expect(heavy).toBeGreaterThan(idleExhaust + 0.16);
  expect(interceptor).toBeGreaterThan(heavy);
  const afterQuarter = spoolExhaust(idleExhaust, heavy, 0.25);
  expect(afterQuarter).toBeGreaterThan(idleExhaust);
  expect(afterQuarter).toBeLessThan(heavy);
  expect(spoolExhaust(afterQuarter, idleExhaust, 1)).toBeCloseTo(idleExhaust, 2);
});
