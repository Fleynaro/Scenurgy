import { isFloorWork, executeFloorWork } from "../assets/committed/floor-work";
import { Telemetry } from "@scenurgy/telemetry";
import { telemetryOptions } from "../diagnostics/telemetry-config";
import { isEchoRequest, probeSeedDigest } from "./echo-protocol";
import type { EchoReply } from "./echo-protocol";
import { isLandscapeWork } from "../terrain/generation/landscape-wire";
import { isCanopyWork, isCoverWork } from "../terrain/generation/stock-wire";
import { isTerrainWork } from "../terrain/generation/terrain-work";
import { isComputeCommand } from "./compute-protocol";
import type { ComputeReply } from "./compute-protocol";
import { isSiteJob } from "./site/wire";
import { isRoadSeatWork } from "./road-seats/wire";
import { isWalkWork } from "./walk-approach/wire";
import { isOpticalWork } from "../perception/worker/wire";
import { isLogicalWork } from "./logic/logic-protocol";
import { isAssetPreviewWork } from "../assets/preview/asset-preview-protocol";
import { isStaticAssetWork } from "../assets/committed/static-asset-protocol";
import { isAssetViewWork } from "../assets/committed/asset-view-protocol";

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
    let output: unknown;
    if (isLogicalWork(input)) {
      // Keep the probe path lightweight. The solver loads only when the
      // persistent compute realm receives a task that needs it.
      const { executeLogicalWork } = await import("./logic/logic-worker");
      output = await executeLogicalWork(input, telemetry, controller.signal);
    } else if (isSiteJob(input)) {
      const { executeSiteWork } = await import("./site/worker");
      ({ output, transfer } = await executeSiteWork(input, telemetry, controller.signal));
    } else if (isWalkWork(input)) {
      const { executeWalkWork } = await import("./walk-approach/worker");
      ({ output, transfer } = await executeWalkWork(input, telemetry, controller.signal));
    } else if (isRoadSeatWork(input)) {
      const { executeRoadSeatWork } = await import("./road-seats/worker");
      output = await executeRoadSeatWork(input, telemetry, controller.signal);
    } else if (isOpticalWork(input)) {
      const { executeOpticalWork } = await import("../perception/worker/kernel");
      output = await executeOpticalWork(input, telemetry, controller.signal);
    } else if (isCanopyWork(input)) {
      const { runCanopyWork } = await import("../terrain/generation/stock-work");
      ({ output, transfer } = await runCanopyWork(input, telemetry, controller.signal));
    } else if (isCoverWork(input)) {
      const { runCoverWork } = await import("../terrain/generation/stock-work");
      ({ output, transfer } = await runCoverWork(input, telemetry, controller.signal));
    } else if (isLandscapeWork(input)) {
      const { runLandscapeWork } = await import("../terrain/generation/landscape-work");
      ({ output, transfer } = await runLandscapeWork(input, telemetry, controller.signal));
    } else if (isTerrainWork(input)) {
      const { runTerrainWork } = await import("../terrain/generation/terrain-work");
      ({ output, transfer } = await runTerrainWork(input, telemetry, controller.signal));
    } else if (isAssetPreviewWork(input)) {
      const { executeAssetPreview } = await import("../assets/preview/asset-preview-worker");
      ({ output, transfer } = await executeAssetPreview(input, telemetry, controller.signal));
    } else if (isFloorWork(input)) {
      output = await executeFloorWork(input, telemetry, controller.signal);
    } else if (isStaticAssetWork(input)) {
      const { executeStaticAsset } = await import("../assets/committed/static-asset-worker");
      output = await executeStaticAsset(input, telemetry, controller.signal);
    } else if (isAssetViewWork(input)) {
      const { executeAssetView } = await import("../assets/committed/asset-view-worker");
      ({ output, transfer } = await executeAssetView(input, telemetry, controller.signal));
    } else {
      const echoed = await echo(input, controller.signal);
      output = echoed;
      transfer = [echoed.payload];
    }
    // Tasks may await initialization, hashing or cooperative budget slices.
    controller.signal.throwIfAborted();
    reply = { kind: "compute.completed", version: 1, id, output };
  } catch {
    // A cancelled echo may still own its buffer; drop it here when no
    // output is authorized to transfer it to the caller.
    transfer = [];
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
