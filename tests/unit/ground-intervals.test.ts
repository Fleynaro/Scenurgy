import { expect, it } from "vitest";
import { groundIntervals } from "../../apps/client/diagnostics/ground-intervals";
import type { GroundFrame } from "../../apps/client/diagnostics/ground-samples";

const route = { direction: [1, 0], maxStepM: 0.125, checkpointsM: [0.25, 0.5] } as const;
const idle = (at: number, tick = 0, x = 0): GroundFrame => ({
  submittedMs: at,
  tick,
  centre: [x, 1, 0],
  support: "survey:land",
  covered: true,
  attempts: [],
});
const step = (ms: number, tick: number, x: number, blocked = false): GroundFrame => ({
  ...idle(ms, tick, x),
  attempts: [
    {
      tick,
      axes: [1, 0],
      centre: [x, 1, 0],
      support: "survey:land",
      ...(blocked ? { result: "Blocked", reason: "unsupported" } : { result: "Moved" }),
    },
  ],
});

it("does not confuse a thousand smooth submissions and one early stall with signed progress", () => {
  const run = groundIntervals(route);
  run.observe(idle(0), true, 0);
  run.observe(step(40, 1, 0.125), true, 1);
  run.observe(step(80, 2, 0.25), true, 1);
  for (let i = 3; i <= 1002; i++) run.observe(step(80 + (i - 2) * 16, i, 0.25, true), true, 1);
  run.observe(idle(16096, 1003, 0.25), true, 0);
  const report = run.snapshot();
  expect(report.complete).toBe(false);
  expect(report.issue).toBeUndefined();
  expect(report.firstHold).toMatchObject({ atMs: 96, reason: "Blocked:unsupported" });
  expect(report.held).toBe(true);
  expect(report.visitsMs).toEqual([80]);
  expect(report.longestHoldMs).toBe(16000);
  expect(report.intervals.whole).toMatchObject({ count: 1003, p99CeilMs: 16, maxMs: 40 });
  expect(report.intervals.hold).toMatchObject({ count: 1000, p99CeilMs: 16 });
});

it("keeps early tail samples after the last 240 frames and a refusal until the first legal advance", () => {
  const run = groundIntervals(route);
  run.observe(idle(0), true, 0);
  run.observe(step(4100, 1, 0.125), true, 1);
  expect(run.snapshot().intervals.whole).toMatchObject({
    p99CeilMs: null,
    maxMs: 4100,
    overflow: 1,
  });
  run.observe(step(4120, 2, 0.125, true), true, 1);
  run.observe(idle(4150, 3, 0.125), true, 0);
  for (let i = 4; i <= 503; i++) run.observe(step(4150 + (i - 3) * 10, i, 0.125, true), true, 1);
  run.observe(step(9180, 504, 0.25), true, 1);
  run.observe(step(9200, 505, 0.375), true, 1);
  run.observe(step(9220, 506, 0.5), true, 1);
  const report = run.snapshot();
  expect(report).toMatchObject({
    complete: true,
    held: false,
    longestHoldMs: 5060,
    totalHoldMs: 5060,
    visitsMs: [9180, 9220],
  });
  expect(report.intervals.whole).toMatchObject({ count: 506, maxMs: 4100, overflow: 1 });
  const { idle: waiting, hold, travel, retreat } = report.intervals;
  expect(waiting.totalMs + hold.totalMs + travel.totalMs + retreat.totalMs).toBe(9220);
});

it("fails closed on a shortcut, lost coverage, untrusted direction or a background interval", () => {
  for (const fault of ["skip", "coverage", "command", "foreground", "unobserved"]) {
    const run = groundIntervals(route);
    run.observe(idle(0), true, 0);
    if (fault === "foreground") run.interrupted();
    if (fault === "unobserved") run.observe(idle(5, 0, 0.01), true, 0);
    run.observe(
      step(10, 1, fault === "skip" ? 0.5 : 0.125),
      fault !== "coverage",
      fault === "command" ? 0 : 1,
    );
    run.observe(step(20, 2, 0.25), true, 1);
    run.observe(step(30, 3, 0.375), true, 1);
    run.observe(step(40, 4, 0.5), true, 1);
    expect(run.snapshot().issue).toBeTruthy();
    expect(run.snapshot().complete).toBe(false);
  }
  expect(() => groundIntervals({ ...route, checkpointsM: [0.15, 0.14] })).toThrow();
});

it("caps tracked checkpoints and rejects a fourth hidden substep", () => {
  const boundary = Array.from({ length: 128 }, (_, i) => i + 1);
  expect(() => groundIntervals({ ...route, checkpointsM: [...boundary, 129] })).toThrow();
  const run = groundIntervals({ ...route, checkpointsM: boundary });
  run.observe(idle(0), true, 0);
  run.observe(
    { ...idle(20, 4, 0.5), attempts: [1, 2, 3, 4].flatMap((i) => step(20, i, i * 0.125).attempts) },
    true,
    1,
  );
  expect(run.snapshot()).toMatchObject({ complete: false, issue: "invalid cadence" });
});
