import { expect, it } from "vitest";
import { Telemetry } from "@scenurgy/telemetry";

it("propagates a remote parent between independent telemetry providers", async () => {
  const client = new Telemetry("test.client", false);
  const worker = new Telemetry("test.worker", false);
  const parent = client.start("probe");
  const child = worker.start("echo", {}, worker.extract(client.inject(parent)));
  try {
    // A different span ID proves this is a child operation, not a copied span.
    expect(child.spanContext().traceId).toBe(parent.spanContext().traceId);
    expect(child.spanContext().spanId).not.toBe(parent.spanContext().spanId);
  } finally {
    worker.finish(child, "ok");
    client.finish(parent, "ok");
    await Promise.all([worker.shutdown(), client.shutdown()]);
  }
});
