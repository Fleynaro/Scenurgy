import { defaultInputLimits } from "@scenurgy/contracts";
import type { TraceCarrier } from "@scenurgy/telemetry";
import { isWorkerTrace } from "../compute-protocol";

/** Dedicated worker task. The worker owns the bounded packet after dispatch. */
export interface LogicalWork {
  /** Versioned task selector. */ readonly kind: "logic.solve";
  /** Exact packet schema version. */ readonly version: 1;
  /** Explicit parent retained across structured-clone transfer. */ readonly trace: TraceCarrier;
  /** Transferable UTF-8 input released when the attempt settles. */ readonly packet: ArrayBuffer;
}

/** @param value - Task input from the host realm. @returns Whether bounded logical bytes can be decoded. */
export function isLogicalWork(value: unknown): value is LogicalWork {
  return (
    typeof value === "object" &&
    value !== null &&
    "kind" in value &&
    value.kind === "logic.solve" &&
    "version" in value &&
    value.version === 1 &&
    "trace" in value &&
    isWorkerTrace(value.trace) &&
    "packet" in value &&
    value.packet instanceof ArrayBuffer &&
    value.packet.byteLength > 0 &&
    value.packet.byteLength <= defaultInputLimits.maxBytes
  );
}
