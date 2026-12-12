import type { Vec2, Vec3 } from "@scenurgy/contracts";
import type { GroundFrame } from "./ground-samples";

interface Rehearsal {
  /** Unit axis of an independently declared straight route. */
  readonly direction: Vec2;
  /** Projected distances from the first supported pose (strictly increasing). */
  readonly checkpointsM: readonly number[];
  readonly maxStepM: number;
}

/** @param profile - Desktop rehearsal route, fixed before input. Not a
 * performance threshold or a device attestation. @returns An in-page
 * foreground observer. Keep it self-contained: the same pure reducer is
 * exercised by timing controls and by the browser at the observation site. */
export function groundIntervals(profile: Rehearsal) {
  const {
    direction: [dx, dz],
    checkpointsM,
    maxStepM,
  } = profile;
  if (
    !Number.isFinite(maxStepM) ||
    maxStepM <= 0 ||
    !Number.isFinite(dx + dz) ||
    Math.abs(Math.hypot(dx, dz) - 1) > 1e-9 ||
    !checkpointsM.length ||
    checkpointsM.length > 128 ||
    checkpointsM.some((v, i) => !Number.isFinite(v) || v <= (checkpointsM[i - 1] ?? 0))
  )
    throw RangeError("Invalid ground route");
  // Count every submitted interval, even across stalls. Nearest-rank tails
  // are conservative 1 ms bucket upper bounds. Report overflow as unknown
  // (never clip a 10 second stall into a 4 second 'success').
  const histogram = () => {
    const buckets = new Uint32Array(4097);
    let count = 0,
      totalMs = 0,
      maxMs = 0;
    return {
      add(dt: number) {
        if (count >= 0xffffffff) throw RangeError("Frame counter exhausted");
        const i = Math.min(buckets.length - 1, Math.ceil(dt));
        buckets[i] = (buckets[i] ?? 0) + 1;
        count++;
        totalMs += dt;
        maxMs = Math.max(dt, maxMs);
      },
      snapshot() {
        const percentile = (p: number) => {
          if (!count) return null;
          let n = Math.ceil(p * count);
          for (let i = 0; i < buckets.length - 1; i++) {
            n -= buckets[i] ?? 0;
            if (n <= 0) return i;
          }
          return null;
        };
        return {
          count,
          totalMs,
          maxMs,
          p95CeilMs: percentile(0.95),
          p99CeilMs: percentile(0.99),
          overflow: buckets.at(-1),
        };
      },
    };
  };
  const whole = histogram(),
    phases = { idle: histogram(), travel: histogram(), hold: histogram(), return: histogram() };
  let phase: keyof typeof phases = "idle";
  let opened: number | undefined,
    last: number | undefined,
    started: number | undefined,
    first: Vec3 | undefined,
    position: Vec3 | undefined,
    tick = -1,
    attemptTick = -1,
    distanceM = 0,
    progressM = 0,
    furthestM = 0,
    heldSince: number | undefined,
    totalHoldMs = 0,
    longestHoldMs = 0,
    refusedFrames = 0,
    firstHold: { atMs: number; centre: Vec3; reason: string; support: string } | undefined;
  const visitsMs: number[] = [];
  let issue: string | undefined;
  const fail = (why: string) => {
    issue ??= why;
  };
  return {
    /** Invalidates the entire observation, even after tab focus returns. */
    interrupted() {
      fail("foreground lost");
    },
    /** @param s - CPU submission. @param ready - Independent visible control
     * and collision status. @param command - Trusted axis input actually held. */
    observe(s: GroundFrame, ready: boolean, command: -1 | 0 | 1) {
      const at = s.submittedMs;
      if (!Number.isFinite(at) || at < 0 || at < (last ?? 0))
        throw RangeError("Invalid submission clock");
      if (!ready || !s.covered || !s.support || !s.centre.every(Number.isFinite))
        fail("lost support");
      if (!Number.isSafeInteger(s.tick) || s.tick < tick || s.attempts.length > 3)
        fail("invalid cadence");
      opened ??= at;
      first ??= s.centre;
      position ??= first;
      if (command !== 0) started ??= at;
      let refused = false;
      for (const step of s.attempts) {
        if (step.tick <= tick || step.tick <= attemptTick || step.tick > s.tick) fail("lost step");
        attemptTick = step.tick;
        const [x, , z] = step.centre;
        const increment = Math.hypot(x - position[0], z - position[2]);
        if (!step.support || !step.centre.every(Number.isFinite) || increment > maxStepM + 1e-6)
          fail("unverified stride");
        const along = step.axes[0] * dx + step.axes[1] * dz;
        if (!command || !Number.isFinite(along) || Math.abs(along - command) > 1e-6)
          fail("unexpected input");
        if (step.result === "Moved") {
          if (
            increment < 1e-7 ||
            Math.abs((x - position[0]) * dx + (z - position[2]) * dz - increment * command) > 1e-6
          )
            fail("incorrect advance");
          if (heldSince !== undefined) {
            const wait = at - heldSince;
            totalHoldMs += wait;
            longestHoldMs = Math.max(longestHoldMs, wait);
            heldSince = undefined;
          }
          distanceM += increment;
          progressM = (x - first[0]) * dx + (z - first[2]) * dz;
          furthestM = Math.max(progressM, furthestM);
          const next = checkpointsM[visitsMs.length];
          if (next !== undefined && progressM >= next) {
            if (command !== 1 || progressM >= (checkpointsM[visitsMs.length + 1] ?? Infinity))
              fail("skipped checkpoint");
            visitsMs.push(at);
          }
        } else {
          if (increment !== 0 || step.result === "Placed") fail("unverified movement");
          if (step.result === "Blocked" || step.result === "Incomplete") {
            refused = true;
            heldSince ??= at;
            firstHold ??= {
              atMs: at,
              centre: step.centre,
              reason: step.result + ":" + String(step.reason),
              support: step.support,
            };
          }
        }
        position = step.centre;
      }
      if (refused) refusedFrames++;
      if (s.centre.some((v, i) => v !== position?.[i])) fail("unobserved displacement");
      // The interval ending in a refusal counts against the preceding
      // phase; a stall ends only on a measured legal step, never on keyup.
      if (last !== undefined) {
        whole.add(at - last);
        phases[phase].add(at - last);
      }
      phase =
        heldSince !== undefined
          ? "hold"
          : command === 1
            ? "travel"
            : command === -1
              ? "return"
              : "idle";
      tick = s.tick;
      last = at;
    },
    /** Cheap in-page wait predicates need no histogram scan. */
    progress() {
      return { opened, last, refusedFrames, progressM, visits: visitsMs.length, issue };
    },
    snapshot() {
      const pending = heldSince === undefined || last === undefined ? 0 : last - heldSince;
      return {
        opened,
        started,
        last,
        first,
        position,
        issue,
        distanceM,
        progressM,
        furthestM,
        visitsMs: [...visitsMs],
        complete: visitsMs.length === checkpointsM.length && !issue,
        firstHold,
        refusedFrames,
        held: heldSince !== undefined,
        totalHoldMs: totalHoldMs + pending,
        longestHoldMs: Math.max(longestHoldMs, pending),
        intervals: {
          whole: whole.snapshot(),
          idle: phases.idle.snapshot(),
          travel: phases.travel.snapshot(),
          hold: phases.hold.snapshot(),
          retreat: phases.return.snapshot(),
        },
      };
    },
  };
}
