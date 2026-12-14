import { AssetRegistry } from "@scenurgy/asset-runtime";
import { furniture, furnitureManifest } from "@scenurgy/furniture-pack";
import { furnitureSelection } from "./furniture-selection";
import type { ProviderInput, ProviderData } from "@scenurgy/asset-sdk";
import {
  canonicalHash,
  canonicalJson,
  loadCatalog,
  parseDurableId,
  parseLocalId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import type { Telemetry } from "@scenurgy/telemetry";
import { previewByteLimit, studioPreviewBuildBudget } from "./asset-preview-protocol";
import type { AssetPreviewReply, AssetPreviewWork } from "./asset-preview-protocol";
import { projectPreview } from "../../rendering/preview-projection";

/** @param value - Stable isolated-preview ID. @returns Branded frame or fence identity. */
const id = (value: string) => parseDurableId(value, "");

/**
 * Build the selected pinned provider operation for an isolated preview. The
 * preview owns no World state and receives only construction-validated CPU
 * buffers, so switching viewpoints cannot mutate a live entity.
 * @param input - Validated Studio preview choice.
 * @param telemetry - Worker-local facade for this execution.
 * @param signal - Active shared worker lease cancellation.
 * @returns A validated render projection and its transferable buffers.
 */
export async function executeAssetPreview(
  input: AssetPreviewWork,
  telemetry: Telemetry,
  signal: AbortSignal,
): Promise<{
  readonly output: AssetPreviewReply;
  readonly transfer: ArrayBuffer[];
}> {
  const span = telemetry.start("worker.asset.preview", {}, telemetry.extract(input.trace));
  let outcome: "ok" | "error" = "error";
  try {
    const manifest = furnitureManifest;
    const pin = {
      namespace: manifest.namespace,
      version: manifest.version,
      digest: await canonicalHash(manifest),
    };
    const workshop = {
      schemaVersion: 1,
      namespace: "studio",
      version: "1.0.0",
      dependencies: [pin],
      symbols: [{ id: "studio:workshop", kind: "setting", label: "Studio workshop" }],
    };
    const workshopPin = {
      namespace: workshop.namespace,
      version: workshop.version,
      digest: await canonicalHash(workshop),
    };
    const encoder = new TextEncoder();
    const texts = new Map([
      [pin.digest, encoder.encode(canonicalJson(manifest))],
      [workshopPin.digest, encoder.encode(canonicalJson(workshop))],
    ]);
    const catalog = await loadCatalog([pin, workshopPin], {
      read(requested) {
        signal.throwIfAborted();
        return Promise.resolve(texts.get(requested.digest));
      },
    });
    const registry = new AssetRegistry(catalog, furniture.current.link(pin));
    const { params } = furnitureSelection(input);
    const operation = registry.open(
      "furniture:kind." + input.object,
      "furniture:make." + input.object,
      {
        setting: "studio:workshop",
      },
    );
    const token = {
      world: id("studio:preview"),
      timeline: id("studio:pose"),
      writerEpoch: 1,
      revision: 0,
      session: id("studio:preview"),
      branch: parseLocalId("model", ""),
      job: parseLocalId("prepare", ""),
    };
    // Admission declares a conservative furniture lease. The stricter view
    // decoder still caps transferred allocations to previewByteLimit.
    const budget = studioPreviewBuildBudget;
    const proposal: ProviderInput<ProviderData> = {
      params,
      frame: id("studio:origin"),
      scope: { min: [-2, 0, -2], max: [2, 2, 2] },
      reads: [],
      dependencyFingerprint: await canonicalHash([]),
      catalog: catalog.lock,
      seed: parseWorldSeed(1729),
      feature: "preview/" + input.object,
      token,
      budget,
    };
    const context = telemetry.extract(telemetry.inject(span));
    const control = {
      signal,
      observe: (operation: string) => telemetry.observe(operation, context),
    };
    const prepared = await operation.prepare(proposal, control);
    if (prepared.kind !== "Witness")
      throw new Error("Asset preview preparation returned " + prepared.kind);
    const built = await operation.build(
      { prepared: prepared.value, level: input.level, token, budget },
      control,
    );
    if (built.kind !== "Witness") throw new Error("Asset preview build returned " + built.kind);
    const projection = projectPreview(
      prepared.value,
      built.value,
      span.spanContext().traceId,
      previewByteLimit,
    );
    span.setAttribute("scenurgy.asset.triangles", projection.output.triangles);
    telemetry.log("debug", "worker.asset-preview.prepared", span);
    outcome = "ok";
    return projection;
  } finally {
    telemetry.finish(span, signal.aborted ? "cancelled" : outcome);
  }
}
