import type { AssetProviderPack } from "@scenurgy/asset-sdk";
import { validatePreparedAsset } from "@scenurgy/asset-sdk";
import { canonicalHash } from "@scenurgy/contracts";
import type { Telemetry } from "@scenurgy/telemetry";
import { previewByteLimit } from "../preview/asset-preview-protocol";
import { decodeAssetViewInput } from "./asset-view-protocol";
import type { AssetViewReply, AssetViewWork } from "./asset-view-protocol";
import { projectPreview } from "../../rendering/preview-projection";
import { loadWorkerAssetRegistry } from "./worker-asset-registry";

/**
 * Rebuild one visual representation from the accepted recipe. This is
 * an on-demand build. It does not rerun prepare, Genesis or support checks.
 * @param work - Owned view demand packet and distributed trace context.
 * @param telemetry - Worker diagnostic scope.
 * @param signal - Cancellation fence from the active worker lease.
 * @param packs - Optional trusted local code for this execution realm.
 * @returns Validated CPU geometry and backing buffers to transfer back.
 */
export async function executeAssetView(
  work: AssetViewWork,
  telemetry: Telemetry,
  signal: AbortSignal,
  packs?: readonly AssetProviderPack[],
): Promise<{ readonly output: AssetViewReply; readonly transfer: ArrayBuffer[] }> {
  const span = telemetry.start("worker.asset.view", {}, telemetry.extract(work.trace));
  let outcome: "ok" | "error" = "error";
  try {
    const input = decodeAssetViewInput(work.packet);
    const registry = await loadWorkerAssetRegistry(
      input.manifests,
      input.recipe.catalog,
      signal,
      packs,
    );
    const parent = telemetry.extract(telemetry.inject(span));
    const control = { signal, observe: (name: string) => telemetry.observe(name, parent) };
    const prepared = validatePreparedAsset(input.recipe, { observe: control.observe });
    const operation = registry.open(input.type, prepared.provider, { setting: input.setting });
    const built = await operation.build(
      {
        prepared,
        token: input.token,
        level: input.level,
        budget: { bytes: previewByteLimit, triangles: 12000, work: 128 },
      },
      control,
    );
    if (built.kind !== "Witness")
      throw new RangeError("Committed asset representation unavailable: " + built.kind);
    const projection = projectPreview(
      prepared,
      built.value,
      span.spanContext().traceId,
      previewByteLimit,
    );
    const requestHash = await canonicalHash(input);
    signal.throwIfAborted();
    span.setAttribute("scenurgy.asset.triangles", projection.output.triangles);
    span.setAttribute("scenurgy.asset.source_meshes", built.value.geometry.length);
    span.setAttribute("scenurgy.asset.upload_meshes", projection.output.meshes.length);
    telemetry.log("debug", "worker.asset.view.ready", span);
    outcome = "ok";
    return {
      output: { kind: "asset.view.result", version: 1, requestHash, geometry: projection.output },
      transfer: projection.transfer,
    };
  } finally {
    telemetry.finish(span, signal.aborted ? "cancelled" : outcome);
  }
}
