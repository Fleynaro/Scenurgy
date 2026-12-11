import { defaultInputLimits } from "@scenurgy/contracts";
import type { TraceCarrier } from "@scenurgy/telemetry";
import { isWorkerTrace } from "../compute-protocol";

export interface SiteJob {
  readonly kind: "site.work";
  readonly version: 1;
  readonly packet: ArrayBuffer;
  readonly hash: string;
  readonly trace: TraceCarrier;
}
/** @param v - Structured-cloned candidate. @returns Whether named fields may be read. */
export function record(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
/** @param v - Untrusted envelope. @returns Whether input ownership, trace and digest are bounded. */
export function isSiteJob(v: unknown): v is SiteJob {
  return (
    record(v) &&
    v.kind === "site.work" &&
    v.version === 1 &&
    v.packet instanceof ArrayBuffer &&
    v.packet.byteLength > 0 &&
    v.packet.byteLength <= defaultInputLimits.maxBytes &&
    typeof v.hash === "string" &&
    /^[0-9a-f]{64}$/.test(v.hash) &&
    isWorkerTrace(v.trace)
  );
}
