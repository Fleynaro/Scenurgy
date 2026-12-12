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
          p50CeilMs: percentile(0.5),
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
  // Holds include key release and delay to the first legal step. Account
  // for which fence was actually visible during each held wall interval.
  const waits = { preparing: 0, awaitContinue: 0, window: 0, noInput: 0, other: 0 };
  let waiting: keyof typeof waits = "other",
    previous: GroundFrame | undefined;
  let rebases = 0,
    maxCarryHeightM = 0;
  const crossings: { from: string; to: string; centre: Vec3; tick: number }[] = [];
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
      if (
        !s.local.every(Number.isFinite) ||
        !s.origin.every(Number.isFinite) ||
        !s.frame ||
        !Number.isSafeInteger(s.epoch) ||
        s.epoch < 1
      )
        fail("invalid projection");
      const [u, v, w] = s.local;
      if (u + s.origin[0] !== s.centre[0] || w + s.origin[1] !== s.centre[2] || v !== s.centre[1])
        fail("wrong origin");
      if (s.eye[0] !== u || s.eye[2] !== w || s.eye[1] !== v + 0.62) fail("detached camera");
      let support = previous?.support ?? s.support;
      if (previous) {
        const prior = previous;
        if (s.frame !== prior.frame || s.epoch !== prior.epoch) {
          rebases++;
          // Independently reconstruct the actual order of binary64
          // translations: -21.5 may read back as -21.499999999999996.
          // Do NOT tolerate an arbitrary horizontal epsilon, or credit
          // this round trip as distance travelled. Verify the stationary
          // native height against its existing 10 micrometre budget.
          const a = s.attempts[0];
          const y = a?.result === "Moved" ? position[1] : (a?.centre[1] ?? s.centre[1]);
          maxCarryHeightM = Math.max(maxCarryHeightM, Math.abs(position[1] - y));
          if (maxCarryHeightM > 1e-5) fail("vertical displacement on rebase");
          position = [
            prior.local[0] + (prior.origin[0] - s.origin[0]) + s.origin[0],
            y,
            prior.local[2] + (prior.origin[1] - s.origin[1]) + s.origin[1],
          ];
        } else if (s.origin[0] !== prior.origin[0] || s.origin[1] !== prior.origin[1])
          fail("unstamped rebase");
      }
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
          if (support !== step.support && crossings.length < 8)
            crossings.push({
              from: support,
              to: step.support,
              centre: step.centre,
              tick: step.tick,
            });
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
          if (
            increment !== 0 ||
            step.result === "Placed" ||
            step.centre[1] !== position[1] ||
            step.support !== support
          )
            fail("unverified movement");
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
        support = step.support;
      }
      if (refused) refusedFrames++;
      if (s.support !== support || s.centre.some((v, i) => v !== position?.[i]))
        fail("unobserved displacement");
      // The interval ending in a refusal counts against the preceding
      // phase; a stall ends only on a measured legal step, never on keyup.
      if (last !== undefined) {
        whole.add(at - last);
        phases[phase].add(at - last);
        if (phase === "hold") waits[waiting] += at - last;
      }
      phase =
        heldSince !== undefined
          ? "hold"
          : command === 1
            ? "travel"
            : command === -1
              ? "return"
              : "idle";
      waiting =
        s.phase === "preparing"
          ? "preparing"
          : s.phase === "ready"
            ? "awaitContinue"
            : s.phase === "waiting"
              ? "window"
              : command === 0
                ? "noInput"
                : "other";
      previous = s;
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
        handoffs: [...crossings],
        rebases,
        maxCarryHeightM,
        heldPhaseMs: { ...waits },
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
