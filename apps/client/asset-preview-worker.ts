import { AssetRegistry } from "@scenurgy/asset-runtime";
import type { ProviderInput, ProviderData } from "@scenurgy/asset-sdk";
import {
  canonicalHash,
  canonicalJson,
  loadCatalog,
  parseDurableId,
  parseLocalId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import { interiorManifest, linkInteriorChair } from "@scenurgy/interior-pack";
import type { Telemetry } from "@scenurgy/telemetry";
import { previewByteLimit } from "./asset-preview-protocol";
import type { AssetPreviewReply, AssetPreviewWork, PreviewMesh } from "./asset-preview-protocol";

/** @param value - Stable isolated-preview ID. @returns Branded frame or fence identity. */
const id = (value: string) => parseDurableId(value, "");

/**
 * Build a real chair through the selected pinned provider operation. The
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
    const registry = new AssetRegistry(catalog, [linkInteriorChair(pin)]);
    const operation = registry.open("interior:Chair", "interior:joineryChair", {
      setting: "studio:workshop",
    });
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
      feature: "preview/chair",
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
      throw new Error("Chair preview preparation returned " + prepared.kind);
    const built = await operation.build(
      { prepared: prepared.value, level: input.level, token, budget },
      control,
    );
    if (built.kind !== "Witness") throw new Error("Chair preview build returned " + built.kind);
    const slots = new Map(prepared.value.construction.slots.map((slot) => [slot.id, slot]));
    const construction = prepared.value.construction;
    const ports = [...construction.attachments, ...construction.supports];
    const parts = construction.parts.map((part) => ({
      id: part.id,
      type: part.type,
      ...(part.parent === undefined ? {} : { parent: part.parent }),
      ports: ports.filter((port) => port.part === part.id).map((port) => port.id),
    }));
    const transfer = new Set<ArrayBuffer>();
    let triangles = 0;
    const meshes = built.value.geometry.map((batch): PreviewMesh => {
      // Each preview draw owns a single physical finish. The generic SDK
      // permits multiple ranges, which require an adapter with submeshes.
      const surface = batch.surfaces[0],
        slot = surface === undefined ? undefined : slots.get(surface.slot);
      if (batch.surfaces.length !== 1 || slot === undefined)
        throw new Error("Single-slot preview cannot represent the emitted draw");
      for (const array of [batch.positions, batch.normals, batch.indices]) {
        if (!(array.buffer instanceof ArrayBuffer))
          throw new Error("Expected owned geometry buffer");
        transfer.add(array.buffer);
      }
      triangles += batch.indices.length / 3;
      return {
        id: batch.id,
        part: slot.part,
        slot: slot.id,
        appearance: slot.appearance,
        positions: batch.positions,
        normals: batch.normals,
        indices: batch.indices,
      };
    });
    span.setAttribute("scenurgy.asset.triangles", triangles);
    telemetry.log("debug", "worker.asset-preview.prepared", span);
    outcome = "ok";
    return {
      output: {
        kind: "preview.chair.result",
        digest: prepared.value.digest,
        traceId: span.spanContext().traceId,
        bounds: prepared.value.construction.bounds,
        meshes,
        parts,
        triangles,
      },
      transfer: [...transfer],
    };
  } finally {
    telemetry.finish(span, signal.aborted ? "cancelled" : outcome);
  }
}
