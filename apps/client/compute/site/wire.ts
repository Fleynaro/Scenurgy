import { defaultInputLimits } from "@scenurgy/contracts";
import type { TraceCarrier } from "@scenurgy/telemetry";
import { isWorkerTrace } from "../compute-protocol";

/** A separate terrain-only profile on the ordinary Site queue, never a writer. */
export const regionalPageProfile = "site:regional-page/v1";
export const regionalWindowProfile = "site:regional-window/v1";
export type PortableSiteProfile = typeof regionalPageProfile | typeof regionalWindowProfile;
/** Bounds the raw UTF-8 packet and its decoded object graph before validation. */
export const regionalPageInputLimits = Object.freeze({
  ...defaultInputLimits,
  maxBytes: 192 * 1024,
  maxDepth: 32,
  maxNodes: 12_288,
  maxArrayItems: 1024,
  maxObjectFields: 128,
});
/** Maximum original carrier work in either portable Site inspection mode. */
export const regionalPageSourceLimits = Object.freeze({ size: 32, samples: 2048 });
/** A single ownerless native page, including its reply envelope. */
export const regionalPageOutputBytes = 128 * 1024;
// Two encoded source copies, bounded cold field verification/halo scratch,
// packed output, and four output shares for the numeric writers and comparison.
// This is the common logical reserve, not a guarantee about V8 process heap.
export const regionalPageCredit =
  2 * regionalPageInputLimits.maxBytes + 2 * 1024 * 1024 + 5 * regionalPageOutputBytes;

export interface SiteJob {
  readonly kind: "site.work";
  readonly version: 1;
  /** A narrow profile must be selected before any byte decoding. */
  readonly profile?: PortableSiteProfile;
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
    (v.profile === undefined ||
      v.profile === regionalPageProfile ||
      v.profile === regionalWindowProfile) &&
    v.packet.byteLength <=
      (v.profile === undefined ? defaultInputLimits.maxBytes : regionalPageInputLimits.maxBytes) &&
    typeof v.hash === "string" &&
    /^[0-9a-f]{64}$/.test(v.hash) &&
    isWorkerTrace(v.trace)
  );
}
