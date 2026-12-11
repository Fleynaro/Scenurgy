import type { TraceCarrier } from "@scenurgy/telemetry";

/** @param trace - Structured input. @returns Whether this is a bounded explicit worker trace carrier. */
export function isWorkerTrace(trace:unknown):trace is TraceCarrier {
  return typeof trace==="object"&&trace!==null&&"traceparent" in trace&&typeof trace.traceparent==="string"&&
    /^00-[a-f0-9]{32}-[a-f0-9]{16}-[a-f0-9]{2}$/.test(trace.traceparent)&&
    (!("tracestate" in trace)||(typeof trace.tracestate==="string"&&trace.tracestate.length<=512));
}

/** Host-to-worker envelope for one bounded execution slice. */
export type ComputeCommand =
  | {
      readonly kind: "compute.run";
      readonly version: 1;
      readonly id: number;
      readonly input: unknown;
    }
  | { readonly kind: "compute.cancel"; readonly version: 1; readonly id: number };

/** Terminal worker-to-host envelope. Every dispatched slice has one terminal reply. */
export type ComputeReply =
  | {
      readonly kind: "compute.completed";
      readonly version: 1;
      readonly id: number;
      readonly output: unknown;
    }
  | { readonly kind: "compute.failed"; readonly version: 1; readonly id: number }
  | { readonly kind: "compute.cancelled"; readonly version: 1; readonly id: number };

/**
 * @param value - Value received across the worker boundary.
 * @returns Whether the common version and monotonically allocated ID have the expected shape.
 */
function isHeader(
  value: unknown,
): value is { readonly version: 1; readonly id: number; readonly kind: unknown } {
  return (
    typeof value === "object" &&
    value !== null &&
    "version" in value &&
    value.version === 1 &&
    "id" in value &&
    typeof value.id === "number" &&
    Number.isSafeInteger(value.id) &&
    value.id > 0 &&
    "kind" in value
  );
}

/**
 * @param value - Structured-cloned command.
 * @returns Whether this is a control command or an envelope whose input still needs task validation.
 */
export function isComputeCommand(value: unknown): value is ComputeCommand {
  return (
    isHeader(value) &&
    (value.kind === "compute.cancel" || (value.kind === "compute.run" && "input" in value))
  );
}

/**
 * @param value - Structured-cloned worker result.
 * @returns Whether this is a terminal envelope. An output still needs its registered result decoder.
 */
export function isComputeReply(value: unknown): value is ComputeReply {
  return (
    isHeader(value) &&
    (value.kind === "compute.failed" ||
      value.kind === "compute.cancelled" ||
      (value.kind === "compute.completed" && "output" in value))
  );
}
