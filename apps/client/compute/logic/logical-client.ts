import { canonicalJson, defaultInputLimits } from "@scenurgy/contracts";
import type { RoleScope, RoleSnapshot } from "@scenurgy/solver";
import type { Telemetry, TraceCarrier } from "@scenurgy/telemetry";
import type { ComputePool } from "../compute-pool";
import type { LogicalInput } from "./logic-input";
import type { LogicalWork } from "./logic-protocol";
import { decodeLogicalReply } from "./logic-result";
import type { LogicalReply } from "./logic-result";

/** Host-captured logical task. No live World references cross into the compute pool. */
export interface LogicalDispatch extends Omit<LogicalInput, "snapshot" | "scopes"> {
  /** Exact authorized dependency reads. */ readonly snapshot: RoleSnapshot;
  /** Candidate scope with independently declared completeness. */ readonly scopes: readonly RoleScope[];
}

/**
 * Transfer a bounded logical job and verify worker correlation. The result
 * remains a proposal input. The authoritative coordinator still owns the
 * writer reservation and compares the live World before any publication.
 * @param pool - Client's shared persistent compute worker owner.
 * @param telemetry - Explicit main realm diagnostics and parent propagation.
 * @param dispatch - Previously captured immutable admission and identity data.
 * @param signal - Owning caller's lifecycle and World attempt cancellation.
 * @param parent - Explicit generation trace propagated into the solver worker.
 * @returns Validated terminal worker response or a classified transport rejection.
 */
export async function runWorkerLogical(
  pool: Pick<ComputePool, "submit">,
  telemetry: Telemetry,
  dispatch: LogicalDispatch,
  signal: AbortSignal,
  parent?: TraceCarrier,
): Promise<LogicalReply> {
  const span = telemetry.start(
    "solver.logical.dispatch",
    {},
    parent === undefined ? undefined : telemetry.extract(parent),
  );
  let status: "ok" | "error" = "error";
  try {
    signal.throwIfAborted();
    const expected = span.spanContext();
    const stamp = canonicalJson(dispatch.snapshot.stamp);
    const input: LogicalInput = {
      ...dispatch,
      snapshot: canonicalJson(dispatch.snapshot),
      scopes: canonicalJson(dispatch.scopes),
    };
    const packet = new TextEncoder().encode(canonicalJson(input)).buffer;
    const trace = telemetry.inject(span);
    const work: LogicalWork = { kind: "logic.solve", version: 1, trace, packet };
    const reply = await pool.submit({
      key: "world.logical.solve",
      priority: 0,
      input: work,
      // Reserve the encoded request, temporary decode bytes and the full
      // permitted reply. A small request can still produce a long proof.
      transfer: [packet],
      reserveBytes: 2 * packet.byteLength + defaultInputLimits.maxBytes,
      signal,
      observe: () => telemetry.observe("compute.dispatch", telemetry.extract(trace)),
      decode: (value) => decodeLogicalReply(value, input.hash, stamp, expected.traceId),
    });
    if (packet.byteLength !== 0 || reply.spanId === expected.spanId)
      throw new RangeError("Logical worker transport failed to transfer ownership");
    signal.throwIfAborted();
    status = "ok";
    return reply;
  } finally {
    telemetry.finish(span, signal.aborted ? "cancelled" : status);
  }
}
