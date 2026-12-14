/** Stable span names shared with the host telemetry facade. */
export type LogicalPhase = "solver.logical.prepare" | "solver.logical.slice" | "solver.logical.cancel" |
  "solver.roles.capture" | "solver.roles.open" | "solver.goals.expand";

/** Classifies completion of a bounded solver operation without exporting its inputs. */
export type LogicalOutcome =
  | "Prepared"
  | "Running"
  | "Witness"
  | "Refuted"
  | "Unresolved"
  | "Cancelled"
  | "InternalError";

/** A host-owned observation uses explicit trace context supplied when the host opens it. */
export interface LogicalObservation {
  /**
   * @param outcome - Execution status. A contradiction or budget stop is a valid operation result.
   * @param reason - Stable solver outcome, independent of request data.
   * @param attributes - Bounded numeric counters for the span.
   */
  finish(
    outcome: "ok" | "error" | "cancelled",
    reason: LogicalOutcome,
    attributes?: Readonly<Record<string, number>>,
  ): void;
}

/** Host adapter for optional instrumentation, independent of the OpenTelemetry SDK. */
export interface LogicalInstrumentation {
  /** @param phase - Stable operation name. @returns The observation for this invocation. */
  start(phase: LogicalPhase): LogicalObservation;
}

/**
 * Run one synchronous solver operation. A session can yield between slices, so
 * each invocation owns its own span and closes it before returning control.
 *
 * @param instrumentation - Optional host adapter.
 * @param phase - Operation being measured.
 * @param action - Solver work to execute once.
 * @param describe - Bounded outcome and counters, evaluated only when tracing is active.
 * @returns The original solver result, or throws the original error.
 */
export function observeLogical<T>(
  instrumentation: LogicalInstrumentation | undefined,
  phase: LogicalPhase,
  action: () => T,
  describe: (result: T) => {
    readonly reason: LogicalOutcome;
    readonly attributes: Readonly<Record<string, number>>;
  },
): T {
  let observation: LogicalObservation | undefined;
  try {
    observation = instrumentation?.start(phase);
  } catch {
    // Export or adapter failures cannot alter the search or its proof status.
  }
  let status: "ok" | "error" = "error";
  let description: ReturnType<typeof describe> | undefined;
  try {
    const result = action();
    status = "ok";
    if (observation !== undefined) {
      try {
        description = describe(result);
      } catch {
        // Building diagnostics must preserve an already computed result.
      }
    }
    return result;
  } finally {
    try {
      observation?.finish(
        description?.reason === "Cancelled" ? "cancelled" : status,
        description?.reason ?? "InternalError",
        description?.attributes,
      );
    } catch {
      // Preserve the original return value or exception even if finishing fails.
    }
  }
}
