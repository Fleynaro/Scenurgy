import { deriveSeedDigest, parseWorldSeed } from "@scenurgy/contracts";
import type { TraceCarrier } from "@scenurgy/telemetry";

/** Single-flight smoke request; not the future generation job schema. */
export interface EchoRequest {
  /** Stable discriminant. */
  readonly kind: "echo";
  /** Unsigned 32-bit value. */
  readonly seed: number;
  /** Explicit distributed tracing parent. */
  readonly trace: TraceCarrier;
  /** Transferred payload, owned by worker until returned. */
  readonly payload: ArrayBuffer;
}

/** Successful worker reply with diagnostic correlation. */
export interface EchoReply {
  /** Stable discriminant. */
  readonly kind: "echo-result";
  /** Exact value echoed without interpretation. */
  readonly seed: number;
  /** Trace ID of the worker operation. */
  readonly traceId: string;
  /** Worker operation's own span ID. */
  readonly spanId: string;
  /** Full canonical digest calculated in the worker from the same logical fixture key. */
  readonly seedDigest: string;
  /** Returned payload; client owns the buffer after reply. */
  readonly payload: ArrayBuffer;
}

/**
 * Validate a worker message without casting untrusted payloads.
 * @param value - Structured-cloned input.
 * @returns Whether the message matches the bounded smoke protocol.
 */
export function isEchoRequest(value: unknown): value is EchoRequest {
  if (typeof value !== "object" || value === null || !("kind" in value) || !("seed" in value) || !("trace" in value) || !("payload" in value) || !(value.payload instanceof ArrayBuffer) || value.payload.byteLength !== 4096) return false;
  const { kind, seed, trace } = value;
  if (kind !== "echo" || typeof seed !== "number" || !Number.isInteger(seed) || seed < 0 || seed > 0xffffffff ||
      typeof trace !== "object" || trace === null) return false;
  return "traceparent" in trace && typeof trace.traceparent === "string" && /^00-[a-f0-9]{32}-[a-f0-9]{16}-[a-f0-9]{2}$/.test(trace.traceparent) &&
    (!("tracestate" in trace) || typeof trace.tracestate === "string");
}

/**
 * Validate the reply before allowing it to establish readiness.
 * @param value - Untrusted worker response.
 * @returns Whether the expected fields are present and valid.
 */
export function isEchoReply(value: unknown): value is EchoReply {
  return typeof value === "object" && value !== null && "payload" in value && value.payload instanceof ArrayBuffer && value.payload.byteLength === 4096 && "kind" in value && value.kind === "echo-result" &&
    "seed" in value && typeof value.seed === "number" && Number.isInteger(value.seed) &&
    value.seed >= 0 && value.seed <= 0xffffffff &&
    "traceId" in value && typeof value.traceId === "string" && /^[a-f0-9]{32}$/.test(value.traceId) &&
    "spanId" in value && typeof value.spanId === "string" && /^[a-f0-9]{16}$/.test(value.spanId) &&
    "seedDigest" in value && typeof value.seedDigest === "string" && /^[a-f0-9]{64}$/.test(value.seedDigest);
}

/**
 * Exercise the production contract with a versioned fixture key in both realms.
 * @param seed - Unsigned smoke-fixture seed (not the World seed representation).
 * @returns Canonical logical seed digest computed through the shared package.
 */
export function probeSeedDigest(seed: number): Promise<string> {
  return deriveSeedDigest(parseWorldSeed(seed), {
    feature: "foundation/echo", providerVersion: "scenurgy:echo@1",
    purpose: "transport", candidate: "reference",
  });
}
