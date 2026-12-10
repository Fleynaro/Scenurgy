import { canonicalJson, GenerationGateway, loadCatalog } from "@scenurgy/contracts";
import {
  conjunction,
  count,
  decodeRoleScopes,
  decodeRoleSnapshot,
  disjunction,
  distinct,
  equality,
  LogicalSession,
  negation,
  readRoleSnapshot,
  unknown,
} from "@scenurgy/solver";
import type {
  LogicalInstrumentation,
  LogicalReadPort,
  OperationEvaluator,
  RoleSnapshotStamp,
} from "@scenurgy/solver";
import type { Telemetry } from "@scenurgy/telemetry";
import { decodeLogicalInput } from "./logic-input";
import type { LogicalWork } from "./logic-protocol";
import type { TerminalLogicalResult } from "./logic-result";

/** Wire result with correlation checked separately by the receiving host. */
interface LogicalOutput {
  /** Task reply discriminator. */ readonly kind: "logic.result";
  /** Wire schema version. */ readonly version: 1;
  /** Exact same request hash re-derived in the worker. */ readonly hash: string;
  /** World and writer fence on which the result is based. */ readonly stamp: RoleSnapshotStamp;
  /** OpenTelemetry trace propagated from the coordinator. */ readonly traceId: string;
  /** Span for one complete bounded computation. */ readonly spanId: string;
  /** Logical candidate or classified absence of evidence. */ readonly result: TerminalLogicalResult;
}

// The worker controls executable behavior. Catalog manifests register data
// and signatures; their input cannot reference arbitrary runtime functions.
const builtins: ReadonlyMap<string, OperationEvaluator> = new Map([
  ["core:eq", equality],
  ["core:distinct", distinct],
  ["core:and", conjunction],
  ["core:or", disjunction],
  ["core:not", negation],
  ["core:count", count],
]);

/**
 * Run the same logical session used by the main contract, in a worker realm.
 * The digest-verified metadata and raw request are decoded again. No live
 * World, presentation state or mutable projection is owned by the worker.
 * @param input - Validated outer worker task with bounded transferred bytes.
 * @param telemetry - Worker trace facade.
 * @param signal - Worker-local cancellation acknowledgment fence.
 * @returns Classified terminal evidence under the original request and head.
 */
export async function executeLogicalWork(
  input: LogicalWork,
  telemetry: Telemetry,
  signal: AbortSignal,
): Promise<LogicalOutput> {
  const span = telemetry.start("worker.logical.solve", {}, telemetry.extract(input.trace));
  let status: "ok" | "error" = "error";
  try {
    signal.throwIfAborted();
    const packet = decodeLogicalInput(input.packet);
    const snapshot = decodeRoleSnapshot(packet.snapshot);
    const scopes = decodeRoleScopes(packet.scopes);
    const head = snapshot.stamp;
    const textByPin = new Map(packet.manifests.map((item) => [item.pin.digest, item.text]));
    const catalog = await loadCatalog(
      packet.manifests.map((item) => item.pin),
      {
        read: (pin) => {
          signal.throwIfAborted();
          const text = textByPin.get(pin.digest);
          return Promise.resolve(text === undefined ? undefined : new TextEncoder().encode(text));
        },
      },
    );
    signal.throwIfAborted();
    if (catalog.lock !== head.catalog)
      throw new RangeError("Logical worker loaded a different catalog lock");
    const context = telemetry.extract(telemetry.inject(span));
    const gateway = new GenerationGateway(
      catalog,
      {
        ...packet.authority,
        world: head.world,
        timeline: head.timeline,
        seed: head.seed,
        catalogId: head.catalog,
      },
      { start: (name) => telemetry.observe(name, context) },
    );
    const admission = await gateway.admit(packet.request);
    signal.throwIfAborted();
    if (admission.kind !== "Admitted" || admission.hash !== packet.hash)
      throw new RangeError("Logical worker normalized a different request");
    const instrumentation: LogicalInstrumentation = {
      start: (phase) => telemetry.observe(phase, context),
    };
    const reader = readRoleSnapshot(snapshot, admission.ir, head, scopes, { instrumentation });
    const port: LogicalReadPort = {
      operations: builtins,
      environment: (roles) => ({
        roles,
        shapes: admission.ir.shapes,
        // Unknown properties and incomplete collections cannot yield a proof.
        // Their future authorized projections carry independent completeness.
        read: () => unknown("PropertyProjectionUnavailable"),
        members: () => ({ members: [], complete: false }),
      }),
    };
    const session = new LogicalSession(
      admission.ir,
      head,
      reader,
      catalog,
      scopes,
      port,
      undefined,
      undefined,
      { instrumentation },
    );
    let result = session.step(128, signal);
    while (result.kind === "Running") {
      // A macrotask yield lets the transport deliver cancellation while the
      // finite continuation and cumulative budgets stay inside this realm.
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 0);
      });
      result = session.step(128, signal);
    }
    signal.throwIfAborted();
    canonicalJson(result); // Bound the reply before structured-clone allocation in the receiving realm.
    const { traceId, spanId } = span.spanContext();
    span.setAttribute("scenurgy.solver.outcome", result.kind);
    telemetry.log("debug", "worker.logical.completed", span);
    status = "ok";
    return {
      kind: "logic.result",
      version: 1,
      hash: admission.hash,
      stamp: head,
      traceId,
      spanId,
      result,
    };
  } finally {
    telemetry.finish(span, signal.aborted ? "cancelled" : status);
  }
}
