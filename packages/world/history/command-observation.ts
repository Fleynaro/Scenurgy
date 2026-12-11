import { WorldFault } from "../state/model";

/** Stable operation names for synchronous writer barriers. */
export type CommandPhase = "world.command.claim" | "world.command.commit" | "world.command.cancel" | "world.timeline.fork" | "world.reservation.check" | "world.asset.check";

/** Host observation independent of the World reducer and OpenTelemetry SDK. */
export interface CommandObservation {
  /**
   * @param outcome - Execution status of the operation.
   * @param reason - Stable classification. Any IDs or error text stay in World.
   * @param counts - Bounded aggregate resources after admission.
   */
  finish(outcome: "ok" | "error", reason: string, counts?: Readonly<Record<string, number>>): void;
}

/** Create an observation with the caller's explicit parent trace context. */
export interface CommandInstrumentation {
  /** @param phase - Stable operation name. @returns Caller-owned observation. */
  start(phase: CommandPhase): CommandObservation;
}

/**
 * Observe one synchronous writer operation. Diagnostics must not yield the
 * writer, expose request IDs, or change an accepted or rejected outcome.
 *
 * @param instrumentation - Optional host adapter.
 * @param phase - Operation whose writer time is measured.
 * @param run - Writer operation that executes exactly once.
 * @param describe - Terminal classification computed from its actual result.
 * @param counters - Bounded aggregate attributes after the operation.
 * @returns The original result or rethrows the original domain failure.
 */
export function observeCommand<T>(
  instrumentation: CommandInstrumentation | undefined,
  phase: CommandPhase,
  run: () => T,
  describe: (result: T) => string,
  counters: () => Readonly<Record<string, number>>,
): T {
  let observation: CommandObservation | undefined;
  try {
    observation = instrumentation?.start(phase);
  } catch {
    // Tracing is never an admission dependency.
  }
  let status: "ok" | "error" = "error";
  let reason = "InternalError";
  try {
    const result = run();
    status = "ok";
    // Diagnostics must never cause the caller to see a failure after a
    // successful command committed.
    try {
      if (observation !== undefined) reason = describe(result);
    } catch {
      /* Keep the actual writer result. */
    }
    return result;
  } catch (error) {
    if (error instanceof WorldFault) reason = error.code;
    throw error;
  } finally {
    try {
      observation?.finish(status, reason, counters());
    } catch {
      // The admission outcome is authoritative even if export fails.
    }
  }
}
