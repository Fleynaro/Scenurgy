import { canonicalHash, canonicalJson, defaultInputLimits } from "@scenurgy/contracts";
import type { Telemetry, TraceCarrier } from "@scenurgy/telemetry";
import type { ComputePool } from "../../compute/compute-pool";
import { decodeStaticAssetReply, staticAssetGeometryLimit } from "./static-asset-protocol";
import type { StaticAssetInput, StaticAssetResult, StaticAssetWork } from "./static-asset-protocol";

/**
 * Send an owned static specialist trial to the persistent compute pool.
 * Geometry stays in the compute realm. Admission reserves input, temporary
 * materialization and reply memory until the job retires.
 * @param pool - Persistent World-owned worker pool.
 * @param input - Immutable planned provider input and checked context.
 * @param telemetry - Client trace facade.
 * @param signal - Delivery or attempt lifetime.
 * @param parent - Explicit distributed generation context when available.
 * @returns A validated recipe and measured evidence or classified lack of evidence.
 */
export async function runStaticAsset(
  pool: Pick<ComputePool, "submit">,
  input: StaticAssetInput,
  telemetry: Telemetry,
  signal: AbortSignal,
  parent?: TraceCarrier,
): Promise<StaticAssetResult> {
  const span = telemetry.start(
    "generation.asset.dispatch",
    {},
    parent === undefined ? undefined : telemetry.extract(parent),
  );
  let status: "ok" | "error" = "error";
  try {
    signal.throwIfAborted();
    if (input.operation.budget.bytes > staticAssetGeometryLimit)
      throw new RangeError("Cannot reserve static asset geometry");
    const source = canonicalJson(input);
    const captured = structuredClone(input);
    const packet = new TextEncoder().encode(source).buffer;
    const hash = await canonicalHash(captured);
    signal.throwIfAborted();
    const trace = telemetry.inject(span);
    const task: StaticAssetWork = { kind: "asset.static", version: 1, trace, packet };
    const expected = span.spanContext().traceId;
    const result = await pool.submit({
      key: "world.asset.static",
      priority: 0,
      input: task,
      reserveBytes:
        2 * packet.byteLength + captured.operation.budget.bytes + defaultInputLimits.maxBytes,
      transfer: [packet],
      signal,
      observe: () => telemetry.observe("compute.dispatch", telemetry.extract(trace)),
      decode: (raw) => decodeStaticAssetReply(raw, hash, expected),
    });
    if (packet.byteLength !== 0)
      throw new RangeError("Static asset input ownership was not transferred");
    // Only the exact selected operation and captured dependency projection
    // can contribute live proposal data. The writer independently hashes
    // the full recipe and compares true sequestered owner permissions.
    if (
      result.kind === "Witness" &&
      (result.recipe.provider !== captured.provider ||
        result.recipe.catalog !== captured.operation.catalog ||
        result.recipe.dependencyFingerprint !== captured.operation.dependencyFingerprint)
    )
      throw new RangeError("Static asset result used different dependency pins");
    signal.throwIfAborted();
    span.setAttribute("scenurgy.asset.outcome", result.kind);
    status = "ok";
    return result;
  } finally {
    telemetry.finish(span, signal.aborted ? "cancelled" : status);
  }
}
