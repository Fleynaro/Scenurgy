import type { Telemetry } from "@scenurgy/telemetry";
import { isEchoReply } from "./echo-protocol";
import type { EchoReply, EchoRequest } from "./echo-protocol";

/**
 * Exercise real structured-clone transport and distributed trace propagation.
 * @param telemetry - Client telemetry realm.
 * @param seed - Unsigned 32-bit fixture seed.
 * @returns Validated worker response; rejects on error, timeout or lost correlation.
 */
export async function runWorkerProbe(telemetry: Telemetry, seed: number): Promise<EchoReply> {
  const span = telemetry.start("worker.probe");
  let worker: Worker | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let outcome: "ok" | "error" = "error";
  try {
    worker = new Worker(new URL("./echo.worker.ts", import.meta.url), { type: "module" });
    const activeWorker = worker;
    const request: EchoRequest = { kind: "echo", seed, trace: telemetry.inject(span) };
    const reply = await new Promise<EchoReply>((resolve, reject) => {
      timer = setTimeout(() => { reject(new Error("Worker probe timed out")); }, 15_000);
      activeWorker.addEventListener("error", () => { reject(new Error("Worker execution failed")); }, { once: true });
      activeWorker.addEventListener("messageerror", () => { reject(new Error("Worker message decoding failed")); }, { once: true });
      activeWorker.addEventListener("message", (event: MessageEvent<unknown>) => {
        if (isEchoReply(event.data)) resolve(event.data);
        else reject(new Error("Invalid worker reply"));
      }, { once: true });
      activeWorker.postMessage(request);
    });
    const expected = span.spanContext();
    if (reply.seed !== seed || reply.traceId !== expected.traceId || reply.spanId === expected.spanId) {
      throw new Error("Worker seed or trace correlation mismatch");
    }
    outcome = "ok";
    telemetry.log("debug", "worker.probe.correlated", span);
    return reply;
  } finally {
    if (timer !== undefined) clearTimeout(timer);
    worker?.terminate();
    telemetry.finish(span, outcome);
  }
}
