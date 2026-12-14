import type { Telemetry } from "@scenurgy/telemetry";
import { isEchoReply, probeSeedDigest } from "../compute/echo-protocol";
import type { EchoRequest } from "../compute/echo-protocol";
import type { ComputePool } from "../compute/compute-pool";

/** Observations after a worker round trip; durations are diagnostic, not deterministic. */
export interface WorkerObservation {
  /** Original seed returned by worker. */
  readonly seed: number;
  /** Distributed trace identity. */
  readonly traceId: string;
  /** Shared logical digest verified in both main and worker realms. */
  readonly seedDigest: string;
  /** Actual round-trip transfer bytes (both directions). */
  readonly transferBytes: number;
  /** Round-trip elapsed milliseconds including startup. */
  readonly elapsedMs: number;
}

/**
 * Exercise real structured-clone transport and distributed trace propagation.
 * @param pool - Shared worker owner for the client entry point.
 * @param telemetry - Client telemetry realm.
 * @param seed - Unsigned 32-bit fixture seed.
 * @param signal - Client lifecycle cancellation fence.
 * @returns Validated worker response; rejects on error, timeout or lost correlation.
 */
export async function runWorkerProbe(
  pool: Pick<ComputePool, "submit">,
  telemetry: Telemetry,
  seed: number,
  signal: AbortSignal,
): Promise<WorkerObservation> {
  const span = telemetry.start("worker.probe");
  let outcome: "ok" | "error" | "cancelled" = "error";
  const started = performance.now();
  try {
    signal.throwIfAborted();
    const payload = new ArrayBuffer(4096);
    new DataView(payload).setUint32(0, seed);
    const request: EchoRequest = { kind: "echo", seed, trace: telemetry.inject(span), payload };
    const reply = await pool.submit({
      key: "foundation.echo",
      priority: 0,
      input: request,
      transfer: [payload],
      reserveBytes: 2 * payload.byteLength,
      signal,
      observe: () => telemetry.observe("compute.dispatch", telemetry.extract(request.trace)),
      decode: (value) => {
        if (!isEchoReply(value)) throw new Error("Invalid echo reply");
        return value;
      },
    });
    if (payload.byteLength !== 0) throw new Error("Transfer did not detach original buffer");
    const expected = span.spanContext();
    if (
      reply.seed !== seed ||
      reply.traceId !== expected.traceId ||
      reply.spanId === expected.spanId ||
      new DataView(reply.payload).getUint32(0) !== seed
    ) {
      throw new Error("Worker seed or trace correlation mismatch");
    }
    const expectedDigest = await probeSeedDigest(seed);
    signal.throwIfAborted();
    if (reply.seedDigest !== expectedDigest) throw new Error("Worker canonical digest mismatch");
    outcome = "ok";
    telemetry.log("debug", "worker.probe.correlated", span);
    return {
      seed: reply.seed,
      traceId: reply.traceId,
      seedDigest: reply.seedDigest,
      transferBytes: 2 * reply.payload.byteLength,
      elapsedMs: performance.now() - started,
    };
  } catch (error) {
    if (signal.aborted) outcome = "cancelled";
    throw error;
  } finally {
    telemetry.finish(span, outcome);
  }
}
