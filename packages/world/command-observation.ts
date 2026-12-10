import { WorldFault } from "./model";

/** Stable operation name for the synchronous command-claim barrier. */
export type CommandPhase = "world.command.claim";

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
 * Observe one synchronous command-claim operation. Diagnostics must not yield
 * the writer, expose request IDs, or change an accepted or rejected claim.
 *
 * @param instrumentation - Optional host adapter.
 * @param run - Command admission that executes exactly once.
 * @param activeClaims - Number of outstanding command keys after the operation.
 * @returns The original result or rethrows the original domain failure.
 */
export function observeClaim<T extends { readonly kind: string }>(
  instrumentation: CommandInstrumentation | undefined,
  run: () => T,
  activeClaims: () => number,
): T {
  let observation: CommandObservation | undefined;
  try {
    observation = instrumentation?.start("world.command.claim");
  } catch {
    // Tracing is never an admission dependency.
  }
  let status: "ok" | "error" = "error";
  let reason = "InternalError";
  try {
    const result = run();
    reason = result.kind;
    status = "ok";
    return result;
  } catch (error) {
    if (error instanceof WorldFault) reason = error.code;
    throw error;
  } finally {
    try {
      observation?.finish(status, reason, { "scenurgy.world.active_claims": activeClaims() });
    } catch {
      // The admission outcome is authoritative even if export fails.
    }
  }
}
