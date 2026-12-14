import { ContractFault } from "../values/fault";
import type { FaultCode } from "../values/fault";

/** Stable low-cardinality phase names; no caller data becomes an operation name. */
export type AdmissionPhase = "gateway.admit" | "gateway.decode" | "gateway.normalize" | "gateway.hash" | "gateway.discover";

/** Diagnostic scope port. The pure contracts workspace does not import an SDK. */
export interface AdmissionSpan {
  /** @param phase - Child phase. @returns Child handle, with inherited tracing context. */
  child(phase: AdmissionPhase): AdmissionSpan;
  /** @param outcome - Terminal outcome. @param reason - Bounded failure classification, not input or error text. */
  finish(outcome: "ok" | "error", reason?: FaultCode | "InternalError"): void;
}

/** Host-supplied diagnostic adapter; not part of canonical request semantics. */
export interface AdmissionInstrumentation {
  /** @param phase - Stable root phase. @returns Root diagnostic handle. */
  start(phase: AdmissionPhase): AdmissionSpan;
}

/**
 * Instrument one operation without allowing a diagnostic adapter to change
 * admission semantics. Never pass raw request text, IDs, paths or exceptions
 * into this port. Preserve the original thrown error even if finishing fails.
 * @param start - Optional diagnostic handle factory.
 * @param action - Actual operation; executes exactly once.
 * @returns Actual result or original rejection.
 */
export async function observed<T>(start: (() => AdmissionSpan) | undefined,
  action: (span: AdmissionSpan | undefined) => T | Promise<T>): Promise<T> {
  let span: AdmissionSpan | undefined;
  try { span = start?.(); } catch { /* Diagnostics must not block admission. */ }
  let outcome: "ok" | "error" = "error";
  let reason: FaultCode | "InternalError" | undefined;
  try {
    const result = await action(span);
    outcome = "ok";
    return result;
  } catch (error) {
    reason = error instanceof ContractFault ? error.code : "InternalError";
    throw error;
  } finally {
    try { span?.finish(outcome, reason); } catch { /* Preserve actual result or error. */ }
  }
}

/**
 * Open one phase below its explicit parent, including asynchronous hash/export
 * boundaries. No implicit global context manager is required.
 * @param parent - Current diagnostic handle, if enabled.
 * @param phase - Stable child phase.
 * @param action - Actual operation.
 * @returns Original result or rejection.
 */
export function phase<T>(parent: AdmissionSpan | undefined, phase: AdmissionPhase, action: () => T | Promise<T>): Promise<T> {
  return observed(parent === undefined ? undefined : () => parent.child(phase), action);
}
