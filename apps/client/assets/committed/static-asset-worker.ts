import type { AssetProviderPack } from "@scenurgy/asset-sdk";
import { staticFloorSupportQuery, validatePreparedAsset } from "@scenurgy/asset-sdk";
import { NoProvider } from "@scenurgy/asset-runtime";
import { canonicalHash, canonicalJson, ContractFault } from "@scenurgy/contracts";
import {
  floorSupportFingerprint,
  measureStaticPlacement,
  readStaticFloorSupport,
} from "@scenurgy/generation";
import type { Telemetry } from "@scenurgy/telemetry";
import { loadWorkerAssetRegistry } from "./worker-asset-registry";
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
 * @param packs - Optional trusted worker composition. Only manifests and data cross the job protocol.
 * @returns Classified result bound to the full input hash.
 */
export async function executeStaticAsset(
  work: StaticAssetWork,
  telemetry: Telemetry,
  signal: AbortSignal,
  packs?: readonly AssetProviderPack[],
): Promise<StaticAssetReply> {
  const span = telemetry.start("worker.asset.static", {}, telemetry.extract(work.trace));
  let status: "ok" | "error" = "error";
  try {
    signal.throwIfAborted();
    const input = decodeStaticAssetInput(work.packet);
    const requestHash = await canonicalHash(input);
    const context = telemetry.extract(telemetry.inject(span));
    const result = await materialize(input, telemetry, context, signal, packs);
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
 * @param packs - Independently installed code for this worker realm.
 * @returns A pinned recipe only when actual reference geometry passes the probe.
 */
async function materialize(
  input: StaticAssetInput,
  telemetry: Telemetry,
  parent: ReturnType<Telemetry["extract"]>,
  signal: AbortSignal,
  packs?: readonly AssetProviderPack[],
): Promise<StaticAssetResult> {
  const { operation: job, placement } = input;
  const control = { signal, observe: (phase: string) => telemetry.observe(phase, parent) };
  try {
    const registry = await loadWorkerAssetRegistry(input.manifests, job.catalog, signal, packs);
    const operation = registry.open(input.type, input.provider, {
      setting: input.setting,
    });
    const declaresFloor = operation.planReads.includes(staticFloorSupportQuery.contract);
    const floor = input.readFloor ? placement.floor : undefined;
    if (input.readFloor || declaresFloor) {
      // Manifest data is not an execution grant. Only this private job's
      // verified scope may supply evidence. Recheck the exact same basis
      // when building a retained recipe, without reopening plan or prepare.
      if (
        !input.readFloor ||
        !declaresFloor ||
        operation.provider !== input.provider ||
        operation.outputType !== input.type ||
        job.reads.length ||
        (await floorSupportFingerprint(job, operation.provider, operation.outputType, floor)) !==
          job.dependencyFingerprint
      )
        return { kind: "Unknown", reason: "IncompleteContext" };
      signal.throwIfAborted();
    }

    let preparation = job;
    if (!input.retained && operation.plan) {
      // Spend at most one additional planning call within the same admitted
      // lease and allowance. A local immutable read never waits for another
      // pool task; unsupported/derived dependencies still remain unresolved.
      const planWork = floor ? Math.floor(job.budget.work / 2) : job.budget.work;
      if (floor && planWork < 1) return { kind: "Unknown", reason: "BudgetExceeded" };
      const planning = floor ? { ...job, budget: { ...job.budget, work: planWork } } : job;
      let proposed = await operation.plan(planning, control);
      signal.throwIfAborted();
      if (floor && proposed.kind === "NeedsDependencies") {
        const read = readStaticFloorSupport(proposed.reads, floor);
        if (!read) return unresolved(proposed);
        preparation = { ...job, reads: [read] };
        proposed = await operation.plan({ ...planning, reads: preparation.reads }, control);
        signal.throwIfAborted();
      }
      if (proposed.kind !== "Witness") return unresolved(proposed);
      if (proposed.value !== null) return { kind: "Unknown", reason: "IncompleteContext" };
    }
    // The registry validates provider, package, full recipe digest and construction
    // before building. No inverse mapping from a provider recipe to its input exists.
    const prepared = input.retained
      ? { kind: "Witness" as const, value: validatePreparedAsset(input.retained) }
      : await operation.prepare(preparation, control);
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
