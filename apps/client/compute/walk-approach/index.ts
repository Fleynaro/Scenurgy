import { canonicalJson } from "@scenurgy/contracts";
import type { WalkApproachReader } from "@scenurgy/settlement-pack/specialists";
import type { Telemetry, TraceCarrier } from "@scenurgy/telemetry";
import { walkApproachCatalog } from "../../composition/site/walk-approach.edition";
import type { ComputePool } from "../compute-pool";
import { packetHash } from "../site/packet";
import { readWalkReply } from "./reply";
import { walkCredit, walkInput, walkProfile, type WalkWork } from "./wire";

/** Install only the compute reader. This does not register a World writer,
 * alter the bundled edition, or provide a synchronous fallback.
 * @param pool - The same bounded pool as every other World operation.
 * @param telemetry - Host span owner.
 * @param trace - Parent trace for this operation.
 * @param current - Exact live/cold read lease; checked before queueing,
 * before/after bytes cross the boundary and again before delivery. */
export function workerWalkApproach(
  pool: Pick<ComputePool, "submitDeferred">,
  telemetry: Telemetry,
  trace: TraceCarrier,
  current: () => boolean,
): WalkApproachReader {
  return async (job, signal) => {
    if (
      job.catalog !== walkApproachCatalog ||
      job.ground.recipe.catalog !== job.catalog ||
      job.subject.recipe.catalog !== job.catalog ||
      !current()
    )
      return undefined;
    const span = telemetry.start("walk-approach.dispatch", {}, telemetry.extract(trace));
    let status: "ok" | "error" = "error";
    const check = (lifetime: AbortSignal) => {
      lifetime.throwIfAborted();
      if (!current()) throw new DOMException("Retired walk read", "AbortError");
    };
    try {
      check(signal);
      const source = await pool.submitDeferred({
        key: "site.walk-approach",
        priority: 0,
        // Every immutable recipe is self-contained, not a thread-affine cache.
        portable: true,
        reserveBytes: walkCredit,
        signal,
        async prepare(life) {
          check(life);
          const packet = new TextEncoder().encode(
            canonicalJson(
              {
                catalog: job.catalog,
                ground: job.ground,
                subject: job.subject,
                nonce: Array.from(crypto.getRandomValues(new Uint32Array(4))),
              },
              walkInput,
            ),
          ).buffer;
          const hash = await packetHash(packet);
          check(life);
          const input: WalkWork = {
            kind: "site.walk-approach",
            version: 1,
            profile: walkProfile,
            trace: telemetry.inject(span),
            packet,
            hash,
          };
          return {
            input,
            transfer: [packet],
            decode(reply) {
              check(life);
              return readWalkReply(reply, job, hash, span.spanContext().traceId);
            },
          };
        },
      });
      check(signal);
      status = "ok";
      return { job, source };
    } catch (error) {
      signal.throwIfAborted();
      if (!current()) return undefined;
      throw error;
    } finally {
      telemetry.finish(span, signal.aborted ? "cancelled" : status);
    }
  };
}
