import { defaultInputLimits } from "@scenurgy/contracts";
import type { TraceCarrier } from "@scenurgy/telemetry";
import { isWorkerTrace } from "../compute-protocol";
import { record } from "../site/wire";

export const walkProfile = "site:walk-approach/v1";
export const walkInput = Object.freeze({
  ...defaultInputLimits,
  maxBytes: 192 * 1024,
  maxDepth: 32,
  maxNodes: 15_000,
  maxArrayItems: 1024,
  maxObjectFields: 128,
});
/** The combined receipt is bounded before either draw is exposed.
 * The distant measurement does not need the near tier's feature allowance. */
export const walkGeometryBytes = Object.freeze({ near: 2 * 1024 * 1024, far: 1280 * 1024 });
export const walkContactBytes = 640 * 1024;
export const walkReadbackBytes = 512 * 1024;
export const walkTransferLimit = 64;
/** One logical bound on wire copies, two draws, contact output, slot
 * observation tables and temporary numeric mesh construction. */
export const walkCredit =
  2 * walkInput.maxBytes +
  walkGeometryBytes.near +
  walkGeometryBytes.far +
  walkContactBytes +
  2 * walkReadbackBytes +
  2 * 1024 * 1024;

export interface WalkWork {
  readonly kind: "site.walk-approach";
  readonly version: 1;
  readonly profile: typeof walkProfile;
  readonly trace: TraceCarrier;
  readonly hash: string;
  readonly packet: ArrayBuffer;
}

export function isWalkWork(v: unknown): v is WalkWork {
  return (
    record(v) &&
    Object.keys(v).length === 6 &&
    v.kind === "site.walk-approach" &&
    v.version === 1 &&
    v.profile === walkProfile &&
    v.packet instanceof ArrayBuffer &&
    v.packet.byteLength > 0 &&
    v.packet.byteLength <= walkInput.maxBytes &&
    typeof v.hash === "string" &&
    /^[a-f0-9]{64}$/u.test(v.hash) &&
    isWorkerTrace(v.trace)
  );
}
