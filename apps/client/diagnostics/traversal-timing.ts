import type { OperationObservation } from "@scenurgy/telemetry";

/** One pinned boundary along a measured route. The ID authenticates neither a pose nor a distance. */
export interface TimingCheckpoint {
  /** Stable evidence ID supplied by the route's independent spatial observer. */
  readonly id: string;
  /** Cumulative verified route distance at this boundary, in metres. */
  readonly distanceM: number;
}

/** Thresholds fixed independently of the samples; observations cannot supply their own success limits. */
export interface TraversalTimingProfile {
  /** Ordered mandatory boundaries, from zero-distance start to the final gate. */
  readonly checkpoints: readonly TimingCheckpoint[];
  /** Expected commanded speed in metres per second. Slower test input invalidates the run. */
  readonly commandedSpeedMps: number;
  /** Wall clock budget from accepted Generate to the first usable presented view. */
  readonly maxEntryMs: number;
  /** Route elapsed budget, including readiness holds but excluding predefined stops. */
  readonly maxRouteMs: number;
  /** Maximum duration of any continuous readiness hold. */
  readonly maxSingleHoldMs: number;
  /** Maximum union duration of all readiness holds on the route. */
  readonly maxTotalHoldMs: number;
  /** Minimum sustained speed on the whole route, including readiness holds. */
  readonly minEffectiveMps: number;
}

/** Events from an ordinary player journey, on one monotonic foreground clock. */
export type TimingEvent =
  | { readonly kind: "firstUsableView" }
  | { readonly kind: "checkpoint"; readonly id: string }
  | { readonly kind: "input"; readonly speedMps: number }
  | { readonly kind: "blocked"; readonly demand: string }
  | { readonly kind: "unblocked"; readonly demand: string }
  | { readonly kind: "foregroundLost" }
  | { readonly kind: "stopStarted"; readonly atCheckpoint: string }
  | { readonly kind: "stopEnded"; readonly atCheckpoint: string };

/** Machine-readable reasons; a preview that never traverses is incomplete, not fast. */
export type TimingIssue =
  | "incomplete"
  | "out-of-order-checkpoint"
  | "foreground-lost"
  | "invalid-input"
  | "invalid-hold"
  | "invalid-stop"
  | "entry-budget"
  | "route-budget"
  | "hold-budget"
  | "effective-speed";

/** Measurements for one already pinned timing trial, never a device/release attestation. */
export interface TraversalTimingReport {
  readonly entryMs: number | null;
  readonly elapsedMs: number | null;
  readonly longestHoldMs: number;
  readonly totalHoldMs: number;
  readonly excludedMs: number;
  readonly effectiveMps: number | null;
  readonly completedCheckpoints: number;
  readonly issues: readonly TimingIssue[];
}

const maxCheckpoints = 256;
const maxDemands = 128;
const boundedId = /^[A-Za-z0-9:_./-]{1,80}$/u;

/**
 * Account for intervals in O(1) space relative to duration. Independent camera/collision/navigation
 * demands can overlap in a readiness hold. Count the union, never sum each stalled producer.
 * This recorder cannot tell whether a submitted checkpoint was reached; use real spatial and
 * input observers, not renderer metadata, and separately verify device and profile provenance.
 */
export class TraversalTiming {
  private readonly profile: TraversalTimingProfile;
  private readonly allowedStops: ReadonlySet<string>;
  private readonly pending = new Set<string>();
  private readonly faults = new Set<TimingIssue>();
  private now: number;
  private entryMs: number | null = null;
  private startAt: number | undefined;
  private endAt: number | undefined;
  private excludedMs = 0;
  private stop: { readonly checkpoint: string; readonly since: number } | undefined;
  private readonly usedStops = new Set<string>();
  private blockedAt: number | undefined;
  private longestHoldMs = 0;
  private totalHoldMs = 0;
  private clearedThisHold = false;
  private inputKnown = false;
  private index = 0;
  private previousBoundaryActiveMs: number | undefined;

  /**
   * @param profile - Immutable timing definition; caller owns its hardware, seed and lock attestations.
   * @param acceptedAtMs - Timestamp of the actual accepted Generate input, not GPU start.
   * @param scriptedStops - Predeclared interior checkpoints at which a deliberate save/restore may pause.
   */
  public constructor(
    profile: TraversalTimingProfile,
    private readonly acceptedAtMs: number,
    scriptedStops: readonly string[] = [],
  ) {
    const ids = new Set<string>();
    let lastM = -1;
    if (
      !Number.isFinite(acceptedAtMs) ||
      acceptedAtMs < 0 ||
      profile.checkpoints.length < 2 ||
      profile.checkpoints.length > maxCheckpoints ||
      [
        profile.commandedSpeedMps,
        profile.minEffectiveMps,
        profile.maxEntryMs,
        profile.maxRouteMs,
        profile.maxSingleHoldMs,
        profile.maxTotalHoldMs,
      ].some((n) => !Number.isFinite(n) || n <= 0) ||
      profile.minEffectiveMps > profile.commandedSpeedMps ||
      profile.maxSingleHoldMs > profile.maxTotalHoldMs ||
      profile.maxTotalHoldMs > profile.maxRouteMs
    ) {
      throw new RangeError("Invalid traversal timing profile");
    }
    for (const point of profile.checkpoints) {
      if (
        !boundedId.test(point.id) ||
        ids.has(point.id) ||
        !Number.isFinite(point.distanceM) ||
        (ids.size === 0 ? point.distanceM !== 0 : point.distanceM <= lastM)
      ) {
        throw new RangeError("Invalid ordered traversal route");
      }
      ids.add(point.id);
      lastM = point.distanceM;
    }
    const stops = new Set(scriptedStops);
    if (
      stops.size !== scriptedStops.length ||
      [...stops].some(
        (id) =>
          !ids.has(id) ||
          id === profile.checkpoints[0]?.id ||
          id === profile.checkpoints.at(-1)?.id,
      )
    ) {
      throw new RangeError("Invalid scripted stops");
    }
    this.profile = { ...profile, checkpoints: profile.checkpoints.map((p) => ({ ...p })) };
    this.allowedStops = stops;
    this.now = acceptedAtMs;
  }

  /**
   * @param nowMs - Occurrence time in milliseconds from the same foreground clock.
   * @param event - Readiness, input or position evidence; unknown ordering cannot reduce elapsed time.
   */
  public record(nowMs: number, event: TimingEvent): void {
    if (!Number.isFinite(nowMs) || nowMs < this.now)
      throw new RangeError("Non-monotonic timing sample");
    this.now = nowMs;
    // After arrival the report is immutable; later menu activity is another trial.
    if (this.endAt !== undefined) return;
    switch (event.kind) {
      case "firstUsableView":
        this.entryMs ??= nowMs - this.acceptedAtMs;
        return;
      case "foregroundLost":
        // Background throttling isn't a declared scripted pause and cannot be excluded.
        this.faults.add("foreground-lost");
        return;
      case "input":
        if (this.stop !== undefined) return;
        this.inputKnown = event.speedMps === this.profile.commandedSpeedMps;
        if (!this.inputKnown) this.faults.add("invalid-input");
        return;
      case "checkpoint":
        this.observeCheckpoint(event.id);
        return;
      case "blocked":
      case "unblocked":
        this.observeHold(event);
        return;
      case "stopStarted":
      case "stopEnded":
        this.observeStop(event);
    }
  }

  /** @param id - Spatially witnessed checkpoint. Unknown, repeated or skipped points can't advance the run. */
  private observeCheckpoint(id: string): void {
    if (
      this.entryMs === null ||
      this.stop !== undefined ||
      this.pending.size !== 0 ||
      !this.inputKnown ||
      this.profile.checkpoints[this.index]?.id !== id
    ) {
      this.faults.add("out-of-order-checkpoint");
      return;
    }
    const current = this.profile.checkpoints[this.index];
    const previous = this.profile.checkpoints[this.index - 1];
    const activeMs = this.now - this.excludedMs;
    // Checking only route-average speed would miss a teleport whose time was hidden by an
    // earlier wait. Allow one millisecond of measurement quantization at each boundary.
    if (
      current !== undefined &&
      previous !== undefined &&
      this.previousBoundaryActiveMs !== undefined &&
      activeMs - this.previousBoundaryActiveMs + 1 <
        (1000 * (current.distanceM - previous.distanceM)) / this.profile.commandedSpeedMps
    ) {
      this.faults.add("effective-speed");
    }
    this.previousBoundaryActiveMs = activeMs;
    this.closeHold();
    this.startAt ??= this.now;
    this.index++;
    if (this.index === this.profile.checkpoints.length) this.endAt = this.now;
  }

  /**
   * @param event - Stable wait identifier, usually a bounded readiness lease key.
   * Completion of the last lease is not movement. Keep the hold open until actual safe progress.
   */
  private observeHold(event: Extract<TimingEvent, { kind: "blocked" | "unblocked" }>): void {
    if (this.startAt === undefined || this.stop !== undefined || !boundedId.test(event.demand)) {
      this.faults.add("invalid-hold");
      return;
    }
    if (event.kind === "blocked") {
      if (this.pending.has(event.demand)) return; // Retried notices don't open a second interval.
      if (this.pending.size >= maxDemands) {
        this.faults.add("invalid-hold");
        return;
      }
      this.pending.add(event.demand);
      this.blockedAt ??= this.now;
      this.clearedThisHold = false;
      return;
    }
    if (!this.pending.delete(event.demand)) {
      this.faults.add("invalid-hold");
      return;
    }
    this.clearedThisHold = this.pending.size === 0;
  }

  /**
   * @param event - Explicit start or end of a predeclared pause at the just-crossed checkpoint.
   * Don't let retrying an interruption or pausing in a blocked interval trim the evidence.
   */
  private observeStop(event: Extract<TimingEvent, { kind: "stopStarted" | "stopEnded" }>): void {
    const id = event.atCheckpoint;
    if (
      event.kind === "stopStarted" &&
      this.stop === undefined &&
      this.blockedAt === undefined &&
      this.allowedStops.has(id) &&
      !this.usedStops.has(id) &&
      this.profile.checkpoints[this.index - 1]?.id === id
    ) {
      this.stop = { checkpoint: id, since: this.now };
      this.usedStops.add(id);
      return;
    }
    if (event.kind === "stopEnded" && this.stop?.checkpoint === id) {
      this.excludedMs += this.now - this.stop.since;
      this.stop = undefined;
      this.inputKnown = false; // A restored session must witness resumed prescribed input.
      return;
    }
    this.faults.add("invalid-stop");
  }

  /**
   * Recognize ordinary verified progress between major checkpoints. A drop in pending work alone
   * might precede GPU/collision activation and cannot start reducing the hold time.
   * @param nowMs - Time at which the movement observer measured a safe advance.
   */
  public advanced(nowMs: number): void {
    if (!Number.isFinite(nowMs) || nowMs < this.now)
      throw new RangeError("Non-monotonic timing sample");
    this.now = nowMs;
    if (this.endAt === undefined && this.inputKnown && this.clearedThisHold) this.closeHold();
  }

  /** Consume a complete interval exactly once, on actual movement or a witnessed checkpoint. */
  private closeHold(): void {
    if (this.blockedAt === undefined) return;
    const duration = this.now - this.blockedAt;
    this.longestHoldMs = Math.max(this.longestHoldMs, duration);
    this.totalHoldMs += duration;
    this.blockedAt = undefined;
    this.clearedThisHold = false;
  }

  /** @returns Current evidence and failures, including censored holds in unfinished traces. */
  public report(): TraversalTimingReport {
    const issues = new Set(this.faults);
    const openHoldMs = this.blockedAt === undefined ? 0 : this.now - this.blockedAt;
    const longestHoldMs = Math.max(this.longestHoldMs, openHoldMs);
    const totalHoldMs = this.totalHoldMs + openHoldMs;
    const elapsedMs =
      this.startAt === undefined || this.endAt === undefined
        ? null
        : this.endAt - this.startAt - this.excludedMs;
    const finish = this.profile.checkpoints.at(-1);
    const effectiveMps =
      elapsedMs !== null && elapsedMs > 0 && finish !== undefined
        ? (1000 * finish.distanceM) / elapsedMs
        : null;
    if (elapsedMs === null || this.entryMs === null) issues.add("incomplete");
    if (this.entryMs !== null && this.entryMs > this.profile.maxEntryMs) issues.add("entry-budget");
    if (elapsedMs !== null && elapsedMs > this.profile.maxRouteMs) issues.add("route-budget");
    if (longestHoldMs > this.profile.maxSingleHoldMs || totalHoldMs > this.profile.maxTotalHoldMs)
      issues.add("hold-budget");
    // Reject zero-time arrival and impossible effective speed, even if all IDs were emitted.
    if (
      elapsedMs !== null &&
      (effectiveMps === null ||
        effectiveMps < this.profile.minEffectiveMps ||
        (1000 * (finish?.distanceM ?? 0)) / this.profile.commandedSpeedMps > elapsedMs + 1)
    )
      issues.add("effective-speed");
    return {
      entryMs: this.entryMs,
      elapsedMs,
      longestHoldMs,
      totalHoldMs,
      excludedMs: this.excludedMs,
      effectiveMps,
      completedCheckpoints: this.index,
      issues: [...issues],
    };
  }
}

/**
 * Finish the trial's OpenTelemetry observation once at its owning boundary.
 * Omit checkpoint IDs, prompt/context and high-cardinality device identifiers; metrics
 * only need stable operation/outcome labels and bounded aggregate values.
 * @param observation - Caller-owned operation, parented to its trial/activation trace.
 * @param report - Evidence from a complete or explicitly abandoned trial.
 */
export function finishTraversalTimingObservation(
  observation: OperationObservation,
  report: TraversalTimingReport,
): void {
  const { issues, entryMs, elapsedMs, longestHoldMs, totalHoldMs, completedCheckpoints } = report;
  try {
    observation.finish(
      issues.length === 0 ? "ok" : issues.includes("incomplete") ? "cancelled" : "error",
      issues[0],
      {
        ...(entryMs !== null && { "traversal.entry.ms": entryMs }),
        ...(elapsedMs !== null && { "traversal.route.ms": elapsedMs }),
        "traversal.hold.longest.ms": longestHoldMs,
        "traversal.hold.total.ms": totalHoldMs,
        "traversal.checkpoints.count": completedCheckpoints,
      },
    );
  } catch {
    // A failed telemetry adapter must not invalidate the trusted clock or route evidence.
  }
}
