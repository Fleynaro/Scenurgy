import { describe, expect, it, vi } from "vitest";
import type { OperationObservation } from "@scenurgy/telemetry";
import {
  finishTraversalTimingObservation,
  TraversalTiming,
  type TraversalTimingProfile,
} from "../../apps/client/diagnostics/traversal-timing";

const profile: TraversalTimingProfile = {
  checkpoints: [
    { id: "start", distanceM: 0 },
    { id: "outside", distanceM: 2 },
    { id: "inside", distanceM: 4 },
  ],
  commandedSpeedMps: 2,
  minEffectiveMps: 1,
  maxEntryMs: 600,
  maxRouteMs: 3800,
  maxSingleHoldMs: 500,
  maxTotalHoldMs: 750,
};

/** Establish a usable presentation and actual commanded travel, not just worker success. */
function started(): TraversalTiming {
  const timing = new TraversalTiming(profile, 10, ["outside"]);
  timing.record(110, { kind: "firstUsableView" });
  timing.record(110, { kind: "input", speedMps: 2 });
  timing.record(110, { kind: "checkpoint", id: "start" });
  return timing;
}

describe("ordinary traversal measurements", () => {
  it("counts overlapping demands and their activation tail once, excludes only a scripted stop", () => {
    const timing = started();
    timing.record(310, { kind: "blocked", demand: "collision" });
    timing.record(360, { kind: "blocked", demand: "nav" });
    timing.record(361, { kind: "blocked", demand: "nav" }); // Redelivery isn't a separate wait.
    timing.record(570, { kind: "unblocked", demand: "collision" });
    timing.advanced(600); // Attempted too early while navigation remains blocked.
    timing.record(610, { kind: "unblocked", demand: "nav" });
    timing.advanced(710); // Readiness is reported 100ms before the first safe movement.
    timing.record(1610, { kind: "checkpoint", id: "outside" });
    timing.record(1610, { kind: "stopStarted", atCheckpoint: "outside" });
    timing.record(2810, { kind: "stopEnded", atCheckpoint: "outside" });
    timing.record(2810, { kind: "input", speedMps: 2 });
    timing.record(3810, { kind: "checkpoint", id: "inside" });
    const measured = timing.report();
    expect(measured).toEqual({
      entryMs: 100,
      elapsedMs: 2500,
      longestHoldMs: 400,
      totalHoldMs: 400,
      excludedMs: 1200,
      effectiveMps: 1.6,
      completedCheckpoints: 3,
      issues: [],
    });
    timing.record(5000, { kind: "foregroundLost" });
    expect(timing.report()).toEqual(measured);
  });

  it("rejects partial routes and reports holds still open instead of dropping them", () => {
    const timing = started();
    timing.record(250, { kind: "blocked", demand: "portal-support" });
    timing.record(850, { kind: "unblocked", demand: "portal-support" });
    // Activation/readiness no longer stalled, but the player has not made safe progress.
    expect(timing.report()).toMatchObject({
      longestHoldMs: 600,
      totalHoldMs: 600,
      effectiveMps: null,
      completedCheckpoints: 1,
      issues: ["incomplete", "hold-budget"],
    });
  });

  it("rejects hidden/excess pauses, skipped checkpoints, throttled input and clock discontinuities", () => {
    const timing = started();
    timing.record(200, { kind: "foregroundLost" });
    timing.record(300, { kind: "stopStarted", atCheckpoint: "start" });
    timing.record(400, { kind: "input", speedMps: 1 });
    timing.record(1000, { kind: "checkpoint", id: "inside" });
    expect(timing.report().issues).toEqual([
      "foreground-lost",
      "invalid-stop",
      "invalid-input",
      "out-of-order-checkpoint",
      "incomplete",
    ]);
    expect(() => {
      timing.record(999, { kind: "firstUsableView" });
    }).toThrow(RangeError);
    expect(
      () =>
        new TraversalTiming(
          {
            ...profile,
            checkpoints: [
              { id: "a", distanceM: 0 },
              { id: "a", distanceM: 2 },
            ],
          },
          1,
        ),
    ).toThrow(RangeError);
    expect(() => new TraversalTiming(profile, 1, ["not-a-checkpoint"])).toThrow(RangeError);
  });

  it("detects a teleported segment even when an earlier slowdown makes the whole route average legal", () => {
    const timing = started();
    timing.record(2160, { kind: "checkpoint", id: "outside" });
    timing.record(2260, { kind: "checkpoint", id: "inside" });
    expect(timing.report()).toMatchObject({
      completedCheckpoints: 3,
      effectiveMps: 4000 / 2150,
      issues: ["effective-speed"],
    });
  });

  it("reports only aggregate timing to diagnostics and preserves measurements if export fails", () => {
    const timing = started();
    const report = timing.report();
    const finish = vi.fn<OperationObservation["finish"]>(() => {
      throw new Error("disabled exporter");
    });
    const observation: OperationObservation = { child: () => observation, finish };
    expect(() => {
      finishTraversalTimingObservation(observation, report);
    }).not.toThrow();
    expect(finish).toHaveBeenCalledWith("cancelled", "incomplete", {
      "traversal.entry.ms": 100,
      "traversal.hold.longest.ms": 0,
      "traversal.hold.total.ms": 0,
      "traversal.checkpoints.count": 1,
    });
    expect(timing.report()).toEqual(report);
  });
});
