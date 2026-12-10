import type { Telemetry } from "@scenurgy/telemetry";
import { isEchoReply, probeSeedDigest } from "./echo-protocol";
import type { EchoReply, EchoRequest } from "./echo-protocol";

/** Observations after worker termination; durations are diagnostic, not deterministic. */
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
 * @param telemetry - Client telemetry realm.
 * @param seed - Unsigned 32-bit fixture seed.
 * @param signal - Client lifecycle cancellation fence.
 * @returns Validated worker response; rejects on error, timeout or lost correlation.
 */
export async function runWorkerProbe(telemetry: Telemetry, seed: number, signal: AbortSignal): Promise<WorkerObservation> {
  const span = telemetry.start("worker.probe");
  let worker: Worker | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let outcome: "ok" | "error" | "cancelled" = "error";
  const started = performance.now();
  let abortListener: (() => void) | undefined;
  try {
    signal.throwIfAborted();
    worker = new Worker(new URL("./echo.worker.ts", import.meta.url), { type: "module" });
    const activeWorker = worker;
    const payload = new ArrayBuffer(4096);
    new DataView(payload).setUint32(0, seed);
    const request: EchoRequest = { kind: "echo", seed, trace: telemetry.inject(span), payload };
    const reply = await new Promise<EchoReply>((resolve, reject) => {
      abortListener = () => { reject(new DOMException("Worker probe cancelled", "AbortError")); };
      signal.addEventListener("abort", abortListener, { once: true });
      timer = setTimeout(() => { reject(new Error("Worker probe timed out")); }, 15_000);
      activeWorker.addEventListener("error", () => { reject(new Error("Worker execution failed")); }, { once: true });
      activeWorker.addEventListener("messageerror", () => { reject(new Error("Worker message decoding failed")); }, { once: true });
      activeWorker.addEventListener("message", (event: MessageEvent<unknown>) => {
        if (isEchoReply(event.data)) resolve(event.data);
        else reject(new Error("Invalid worker reply"));
      }, { once: true });
      activeWorker.postMessage(request, [payload]);
      if (payload.byteLength !== 0) reject(new Error("Transfer did not detach original buffer"));
    });
    const expected = span.spanContext();
    if (reply.seed !== seed || reply.traceId !== expected.traceId || reply.spanId === expected.spanId || new DataView(reply.payload).getUint32(0) !== seed) {
      throw new Error("Worker seed or trace correlation mismatch");
    }
    const expectedDigest = await probeSeedDigest(seed);
    signal.throwIfAborted();
    if (reply.seedDigest !== expectedDigest) throw new Error("Worker canonical digest mismatch");
    outcome = "ok";
    telemetry.log("debug", "worker.probe.correlated", span);
    return { seed: reply.seed, traceId: reply.traceId, seedDigest: reply.seedDigest, transferBytes: 2 * reply.payload.byteLength, elapsedMs: performance.now() - started };
  } catch (error) {
    if (signal.aborted) outcome = "cancelled";
    throw error;
  } finally {
    if (abortListener !== undefined) signal.removeEventListener("abort", abortListener);
    if (timer !== undefined) clearTimeout(timer);
    worker?.terminate();
    telemetry.finish(span, outcome);
  }
}
