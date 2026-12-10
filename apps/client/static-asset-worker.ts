import { AssetRegistry, NoProvider } from "@scenurgy/asset-runtime";
import { canonicalHash, canonicalJson, ContractFault } from "@scenurgy/contracts";
import { measureStaticPlacement } from "@scenurgy/generation";
import { interiorManifest, linkInteriorChair } from "@scenurgy/interior-pack";
import type { Telemetry } from "@scenurgy/telemetry";
import { loadWorkerCatalog } from "./logic-input";
import { decodeStaticAssetInput } from "./static-asset-protocol";
import type {
  StaticAssetInput,
  StaticAssetReply,
  StaticAssetResult,
  StaticAssetWork,
} from "./static-asset-protocol";

/**
 * Resolve exact verified manifests, materialize a candidate and measure its
 * required reference geometry off the render thread. Only bounded evidence
 * and recipe data transfer back. The World writer still owns acceptance.
 * @param work - Private task containing canonical packet bytes and trace.
 * @param telemetry - Worker-local diagnostics.
 * @param signal - Scheduler cancellation for this lease.
 * @returns Classified result bound to the full input hash.
 */
export async function executeStaticAsset(
  work: StaticAssetWork,
  telemetry: Telemetry,
  signal: AbortSignal,
): Promise<StaticAssetReply> {
  const span = telemetry.start("worker.asset.static", {}, telemetry.extract(work.trace));
  let status: "ok" | "error" = "error";
  try {
    signal.throwIfAborted();
    const input = decodeStaticAssetInput(work.packet);
    const requestHash = await canonicalHash(input);
    const context = telemetry.extract(telemetry.inject(span));
    const result = await materialize(input, telemetry, context, signal);
    signal.throwIfAborted();
    canonicalJson(result); // Bound the structured clone before returning it to the browser.
    span.setAttribute("scenurgy.asset.outcome", result.kind);
    span.setAttribute("scenurgy.world.revision", input.operation.token.revision);
    telemetry.log("debug", "worker.asset.static.completed", span);
    status = "ok";
    return {
      kind: "asset.static.result",
      version: 1,
      requestHash,
      traceId: span.spanContext().traceId,
      result,
    };
  } finally {
    telemetry.finish(span, signal.aborted ? "cancelled" : status);
  }
}

/**
 * @param input - Decoded and bounded trial.
 * @param telemetry - Worker-local trace exporter.
 * @param parent - The current task's explicit diagnostic context.
 * @param signal - Request lifetime.
 * @returns A pinned recipe only when actual reference geometry passes the probe.
 */
async function materialize(
  input: StaticAssetInput,
  telemetry: Telemetry,
  parent: ReturnType<Telemetry["extract"]>,
  signal: AbortSignal,
): Promise<StaticAssetResult> {
  const { operation: job, placement } = input;
  const catalog = await loadWorkerCatalog(input.manifests, signal);
  signal.throwIfAborted();
  if (catalog.lock !== job.catalog)
    throw new RangeError("Static asset task loaded a different catalog");
  // Linked executable code owns its trusted manifest digest. Binding a
  // factory to a digest merely supplied in the request would authorize a
  // different package under the same namespace.
  const { namespace, version } = interiorManifest;
  const digest = await canonicalHash(interiorManifest);
  const pinned = catalog.packPin(namespace);
  const links =
    pinned?.digest === digest && pinned.version === version
      ? [linkInteriorChair({ namespace, version, digest })]
      : [];
  const registry = new AssetRegistry(catalog, links);
  const control = { signal, observe: (phase: string) => telemetry.observe(phase, parent) };
  try {
    const operation = registry.open(input.type, input.provider, {
      setting: input.setting,
    });
    const prepared = await operation.prepare(job, control);
    if (prepared.kind !== "Witness") return unresolved(prepared);
    const built = await operation.build(
      { prepared: prepared.value, level: 0, token: job.token, budget: job.budget },
      control,
    );
    if (built.kind !== "Witness") return unresolved(built);
    const evidence = measureStaticPlacement(
      prepared.value,
      built.value,
      {
        ...placement,
        frame: job.frame,
        scope: job.scope,
      },
      control,
    );
    return evidence.kind === "Witness"
      ? {
          kind: "Witness",
          recipe: prepared.value,
          placement: evidence,
        }
      : evidence;
  } catch (error) {
    // Unsupported and budget failures are viable future attempts. Never
    // present them as a contradiction about the user's entire request.
    if (
      error instanceof NoProvider ||
      (error instanceof ContractFault && error.code === "PackageUnavailable")
    )
      return { kind: "Unknown", reason: "Unsupported" };
    if (error instanceof ContractFault && error.code === "BudgetExceeded")
      return { kind: "Unknown", reason: "BudgetExceeded" };
    throw error;
  }
}

/** @param result - Provider feedback without a witness. @returns A bounded incomplete trial classification. */
function unresolved(result: {
  readonly kind: string;
  readonly reason?: string;
}): StaticAssetResult {
  if (
    result.kind === "Unknown" &&
    (result.reason === "BudgetExceeded" || result.reason === "Unsupported")
  )
    return { kind: "Unknown", reason: result.reason };
  // A dependency request, cut or rejected specialist assignment has more
  // meaning than a mere miss, but it cannot establish a joint proof here.
  return { kind: "Unknown", reason: "IncompleteContext" };
}
