import { Telemetry } from "@scenurgy/telemetry";
import { telemetryOptions } from "./telemetry-config";
import { isEchoRequest, probeSeedDigest } from "./echo-protocol";
import type { EchoReply } from "./echo-protocol";
import { isComputeCommand } from "./compute-protocol";
import type { ComputeReply } from "./compute-protocol";

// This module runs in a separate realm; no DOM or Babylon handles cross the wire.
declare const self: DedicatedWorkerGlobalScope;
const telemetry = new Telemetry("scenurgy.worker", import.meta.env.DEV, telemetryOptions());

/** A persistent realm executes at most one active host slice. */
let active: { readonly id: number; readonly controller: AbortController } | undefined;

/**
 * Validate and execute the transport reference task in the owned worker.
 * @param input - Task payload from the client.
 * @param signal - Worker-local cancellation for the dispatched task.
 * @returns The echoed digest and transferable buffer.
 */
async function echo(input: unknown, signal: AbortSignal): Promise<EchoReply> {
  if (!isEchoRequest(input)) throw new Error("Invalid echo request");
  const span = telemetry.start("worker.echo", {}, telemetry.extract(input.trace));
  let outcome: "ok" | "error" = "error";
  try {
    const { traceId, spanId } = span.spanContext();
    const seedDigest = await probeSeedDigest(input.seed);
    signal.throwIfAborted();
    telemetry.log("debug", "worker.echo.completed", span);
    outcome = "ok";
    return {
      kind: "echo-result",
      seed: input.seed,
      traceId,
      spanId,
      seedDigest,
      payload: input.payload,
    };
  } finally {
    telemetry.finish(span, signal.aborted ? "cancelled" : outcome);
  }
}

/**
 * @param id - Host job correlation fence.
 * @param input - Validated envelope's task payload.
 * @param controller - Active job's cooperative cancellation owner.
 */
async function handle(id: number, input: unknown, controller: AbortController): Promise<void> {
  let reply: ComputeReply;
  let transfer: ArrayBuffer[] = [];
  try {
    const output = await echo(input, controller.signal);
    // Cancellation may arrive while digest calculation is suspended.
    controller.signal.throwIfAborted();
    transfer = [output.payload];
    reply = { kind: "compute.completed", version: 1, id, output };
  } catch {
    reply = {
      kind: controller.signal.aborted ? "compute.cancelled" : "compute.failed",
      version: 1,
      id,
    };
  } finally {
    active = undefined;
  }
  self.postMessage(reply, transfer);
}

self.addEventListener("message", (event: MessageEvent<unknown>) => {
  const command = event.data;
  if (!isComputeCommand(command)) {
    self.postMessage({ kind: "compute.invalid" });
    return;
  }
  if (command.kind === "compute.cancel") {
    if (active?.id === command.id) active.controller.abort();
    return;
  }
  if (active !== undefined) {
    // A second run would violate the one-slot ownership contract.
    self.postMessage({ kind: "compute.invalid" });
    return;
  }
  const controller = new AbortController();
  active = { id: command.id, controller };
  void handle(command.id, command.input, controller).catch(() => {
    self.postMessage({ kind: "compute.failed", version: 1, id: command.id } satisfies ComputeReply);
  });
});
