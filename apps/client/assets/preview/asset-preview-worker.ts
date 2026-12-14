import { meridianSetting, meridianManifest, tidemarkDesign } from "@scenurgy/meridian-pack";
import type { ProviderInput, ProviderData } from "@scenurgy/asset-sdk";
import { atlasManifest, atlasSetting, kestrelDesign } from "@scenurgy/atlas-pack";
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
import { linkWorkerAssetRegistry } from "../committed/worker-asset-registry";
import { previewByteLimit } from "./asset-preview-protocol";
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
    const manifest =
      input.object === "courier"
        ? atlasManifest
        : input.object === "tidemark"
          ? meridianManifest
          : interiorManifest;
    const pin = {
      namespace: manifest.namespace,
      version: manifest.version,
      digest: await canonicalHash(manifest),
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
      [pin.digest, canonicalJson(manifest)],
      [stagingPin.digest, canonicalJson(staging)],
    ]);
    const catalog = await loadCatalog(manifest !== interiorManifest ? [pin] : [pin, stagingPin], {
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
    const selections = {
      chair: {
        type: "interior:Chair",
        provider: "interior:joineryChair",
        setting: "studio:workshop",
      },
      table: {
        type: "interior:Table",
        provider: "interior:joineryTable",
        setting: "studio:workshop",
      },
      tidemark: {
        type: "meridian:Courier",
        provider: "meridian:courierModel",
        setting: meridianSetting,
      },
      courier: { type: "atlas:Courier", provider: "atlas:courierModel", setting: atlasSetting },
    } as const;
    const selected = selections[input.object];
    const operation = registry.open(selected.type, selected.provider, selected);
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
      params:
        input.object === "courier"
          ? { design: kestrelDesign, livery: input.livery }
          : input.object === "tidemark"
            ? { design: tidemarkDesign, finish: input.finish }
            : { style: input.style, wood: input.wood },
      frame: id("studio:origin"),
      scope:
        manifest !== interiorManifest
          ? { min: [-6, 0, -6], max: [6, 6, 6] }
          : { min: [-2, 0, -2], max: [2, 2, 2] },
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
    const projection = projectPreview(prepared.value, built.value, span.spanContext().traceId);
    span.setAttribute("scenurgy.asset.triangles", projection.output.triangles);
    telemetry.log("debug", "worker.asset-preview.prepared", span);
    outcome = "ok";
    return projection;
  } finally {
    telemetry.finish(span, signal.aborted ? "cancelled" : outcome);
  }
}
