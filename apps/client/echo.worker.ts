import { Telemetry } from "@scenurgy/telemetry";
import { telemetryOptions } from "./telemetry-config";
import { isEchoRequest, probeSeedDigest } from "./echo-protocol";
import type { EchoReply } from "./echo-protocol";

// This module runs in a separate realm; no DOM or Babylon handles cross the wire.
declare const self: DedicatedWorkerGlobalScope;
const telemetry = new Telemetry("scenurgy.worker", import.meta.env.DEV, telemetryOptions());

/**
 * Process one probe and flush diagnostics before returning, so termination
 * cannot discard the initial worker span.
 * @param input - Structured clone from the client.
 */
async function handle(input: unknown): Promise<void> {
  if (!isEchoRequest(input)) {
    self.postMessage({ kind: "invalid-request" });
    return;
  }
  const span = telemetry.start("worker.echo", {}, telemetry.extract(input.trace));
  let outcome: "ok" | "error" = "error";
  let reply: EchoReply;
  try {
    const { traceId, spanId } = span.spanContext();
    const seedDigest = await probeSeedDigest(input.seed);
    reply = { kind: "echo-result", seed: input.seed, traceId, spanId, seedDigest, payload: input.payload };
    telemetry.log("debug", "worker.echo.completed", span);
    outcome = "ok";
  } finally {
    // Web Crypto rejection must still close the span and release the one-shot realm.
    telemetry.finish(span, outcome);
    await telemetry.shutdown();
  }
  self.postMessage(reply, [reply.payload]);
}

self.addEventListener("message", (event: MessageEvent<unknown>) => {
  void handle(event.data).catch(() => { self.postMessage({ kind: "worker-failed" }); });
}, { once: true });
