import { expect, it } from "vitest";
import { groundIntervals } from "../../apps/client/diagnostics/ground-intervals";
import type { GroundFrame } from "../../apps/client/diagnostics/ground-samples";

const route = { direction: [1, 0], maxStepM: 0.125, checkpointsM: [0.25, 0.5] } as const;
const idle = (at: number, tick = 0, x = 0): GroundFrame => ({
  submittedMs: at,
  tick,
  centre: [x, 1, 0],
  frame: "survey",
  epoch: 1,
  local: [x, 1, 0],
  eye: [x, 1.62, 0],
  origin: [0, 0],
  phase: "survey",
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
  expect(report.intervals.whole).toMatchObject({
    count: 1003,
    p50CeilMs: 16,
    p99CeilMs: 16,
    maxMs: 40,
  });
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

it("reconstructs only an exact signed rebase, and verifies the actual eye", () => {
  const x = -21.5,
    ox = 4.5 * 4.3;
  const rebase = (lift = 0, slide = 0): GroundFrame => {
    const local = x - ox + slide;
    return {
      ...idle(10, 1, local + ox),
      frame: "site:continuation",
      origin: [ox, 0],
      centre: [local + ox, 1 + lift, 0],
      local: [local, 1 + lift, 0],
      eye: [local, 1 + lift + 0.62, 0],
    };
  };
  const check = (target: GroundFrame) => {
    const run = groundIntervals(route);
    run.observe(idle(0, 0, x), true, 0);
    run.observe(target, true, 0);
    return run.snapshot();
  };
  expect(rebase().centre[0]).not.toBe(x);
  expect(check(rebase())).toMatchObject({ rebases: 1, distanceM: 0, progressM: 0 });
  expect(check(rebase()).issue).toBeUndefined();
  // One representable horizontal step is still a fault. No general
  // floating-point slack is available for sideways movement.
  expect(check(rebase(0, 2 ** -47)).issue).toBe("unobserved displacement");
  expect(check(rebase(0.000011)).issue).toBe("vertical displacement on rebase");
  expect(check({ ...rebase(), frame: "survey" }).issue).toBe("unstamped rebase");
  expect(check({ ...rebase(), support: "frontier:-1:0" }).issue).toBe("unobserved displacement");
  expect(check({ ...rebase(), eye: [x - ox, 1.62, 0.001] }).issue).toBe("detached camera");
});
it("partitions an input hold between worker, explicit consent and idle intervals", () => {
  const run = groundIntervals(route);
  run.observe(idle(0), true, 0);
  run.observe({ ...step(10, 1, 0, true), phase: "preparing" }, true, 1);
  run.observe({ ...idle(20, 2), phase: "ready" }, true, 0);
  run.observe({ ...step(32, 3, 0, true), phase: "waiting" }, true, 1);
  run.observe({ ...idle(76, 4), phase: "walking" }, true, 0);
  run.observe({ ...step(90, 5, 0.125), phase: "walking" }, true, 1);
  expect(run.snapshot()).toMatchObject({
    totalHoldMs: 80,
    heldPhaseMs: { preparing: 10, awaitContinue: 12, window: 44, noInput: 14, other: 0 },
  });
  expect(run.snapshot().issue).toBeUndefined();
});
