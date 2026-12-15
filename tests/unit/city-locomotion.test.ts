import { expect, it } from "vitest";
import {
  easeUnit,
  JumpTrack,
  jumpTiming,
  sprintBlend,
} from "../../apps/client/games/city/locomotion";

it("eases into and out of sprint without changing speed immediately on Shift", () => {
  let phase = 0;
  const dt = 1 / 120;
  const speeds = [1.65];
  for (let i = 0; i < 145; i++) {
    phase = sprintBlend(phase, i < 70, dt);
    speeds.push(1.65 + 3.75 * easeUnit(phase));
  }
  expect(speeds[1]).toBeLessThan(1.66);
  expect(speeds[70]).toBe(5.4);
  expect(speeds[71]).toBeGreaterThan(5.39);
  expect(speeds.at(-1)).toBe(1.65);
  for (let i = 1; i < speeds.length; i++) {
    expect(Math.abs(Number(speeds[i]) - Number(speeds[i - 1]))).toBeLessThan(0.125);
  }
});

it("plays a short grounded windup then recovers from actual contact, never input repeats in flight", () => {
  const jump = new JumpTrack();
  expect(jump.step(true, false, 1, 0.025)).toBe(false);
  expect(jump.cue?.stage).toBe("prepare");
  expect(jump.step(false, false, 1, jumpTiming.prepare)).toBe(true);
  jump.landed(true);
  expect(jump.cue).toEqual({ stage: "flight", time: 0, forward: 1 });
  expect(jump.step(true, true, 0, jumpTiming.prepare)).toBe(false);
  jump.landed(false);
  expect(jump.cue).toEqual({ stage: "recover", time: 0, forward: 1 });
  jump.step(false, false, 0, jumpTiming.absorb + jumpTiming.recover + 0.01);
  expect(jump.cue).toBeUndefined();
  jump.reset();
  expect(jump.preparing).toBe(false);
});
