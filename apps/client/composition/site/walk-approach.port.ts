import type { WalkApproachReader } from "@scenurgy/settlement-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import { acquireBrowserCompute } from "../../compute/compute-browser";
import { workerWalkApproach } from "../../compute/walk-approach";
import { telemetryOptions } from "../../diagnostics/telemetry-config";
import type { ImportedSiteSession } from "./imported-sketches";

let aggregateTrace: Telemetry | undefined;

/** @param current - Immutable same-journal head and view lease captured before
 * loading this port. It confers no authority and is checked through delivery.
 * @param session - A Player with an existing scoped compute loan, if present.
 * @returns The same independent Worker read for Player and aggregate Generate.
 * No measuring work is done until the authorized F11 phase asks for the port. */
export function walkApproachPort(
  current: () => boolean,
  session?: ImportedSiteSession,
): WalkApproachReader {
  return async (job, signal) => {
    signal.throwIfAborted();
    if (!current()) return;
    if (session)
      return workerWalkApproach(
        session.pool(),
        session.telemetry,
        session.trace,
        current,
      )(job, signal);

    aggregateTrace ??= new Telemetry(
      "scenurgy.site.import",
      import.meta.env.DEV,
      telemetryOptions(),
    );
    // A headless aggregate with no Worker cannot silently fall back to an
    // in-process verifier. The ordinary coordinator reports a refusal.
    const loan = acquireBrowserCompute(signal);
    try {
      return await workerWalkApproach(loan.port, aggregateTrace, {}, current)(job, signal);
    } finally {
      loan.release();
    }
  };
}
