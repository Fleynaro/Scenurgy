import type { ProviderInput, ProviderData } from "@scenurgy/asset-sdk";
import {
  canonicalHash,
  canonicalJson,
  loadCatalog,
  parseDurableId,
  parseLocalId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import { interiorManifest } from "@scenurgy/interior-pack";
import type { Telemetry } from "@scenurgy/telemetry";
import { linkWorkerAssetRegistry } from "./worker-asset-registry";
import { previewByteLimit } from "./asset-preview-protocol";
import type { AssetPreviewReply, AssetPreviewWork } from "./asset-preview-protocol";
import { projectPreview } from "./preview-projection";

/** @param value - Stable isolated-preview ID. @returns Branded frame or fence identity. */
const id = (value: string) => parseDurableId(value, "");

/**
 * Build real furniture through the selected pinned provider operation. The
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
    const pin = {
      namespace: interiorManifest.namespace,
      version: interiorManifest.version,
      digest: await canonicalHash(interiorManifest),
    };
    const staging = {
      schemaVersion: 1,
      namespace: "studio",
      version: "1.0.0",
      dependencies: [pin],
      symbols: [{ id: "studio:workshop", kind: "setting", label: "Studio workshop" }],
    };
    const stagingPin = {
      namespace: staging.namespace,
      version: staging.version,
      digest: await canonicalHash(staging),
    };
    const manifestText = new Map([
      [pin.digest, canonicalJson(interiorManifest)],
      [stagingPin.digest, canonicalJson(staging)],
    ]);
    const catalog = await loadCatalog([pin, stagingPin], {
      read: (requested) => {
        signal.throwIfAborted();
        const text = manifestText.get(requested.digest);
        return Promise.resolve(text === undefined ? undefined : new TextEncoder().encode(text));
      },
    });
    signal.throwIfAborted();
    const registry = await linkWorkerAssetRegistry(catalog, signal);
    // The preview chooser selects a registered operation. Each versioned
    // provider performs its actual recipe codec and independent geometry.
    const type = input.object === "chair" ? "interior:Chair" : "interior:Table";
    const provider = input.object === "chair" ? "interior:joineryChair" : "interior:joineryTable";
    const operation = registry.open(type, provider, { setting: "studio:workshop" });
    const token = {
      world: id("studio:preview"),
      timeline: id("studio:pose"),
      writerEpoch: 1,
      revision: 0,
      session: id("studio:preview"),
      branch: parseLocalId("model", ""),
      job: parseLocalId("prepare", ""),
    };
    const budget = { bytes: previewByteLimit, triangles: 12000, work: 128 };
    const proposal: ProviderInput<ProviderData> = {
      params: { style: input.style, wood: input.wood },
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
      throw new Error("Furniture preview preparation returned " + prepared.kind);
    const built = await operation.build(
      { prepared: prepared.value, level: input.level, token, budget },
      control,
    );
    if (built.kind !== "Witness") throw new Error("Furniture preview build returned " + built.kind);
    const projection = projectPreview(prepared.value, built.value, span.spanContext().traceId);
    span.setAttribute("scenurgy.asset.triangles", projection.output.triangles);
    telemetry.log("debug", "worker.asset-preview.prepared", span);
    outcome = "ok";
    return projection;
  } finally {
    telemetry.finish(span, signal.aborted ? "cancelled" : outcome);
  }
}
