import { freezeData } from "@scenurgy/contracts";
import { SpatialBudget } from "@scenurgy/spatial-solver";
import { needsAvenue } from "./avenue-reading";
import { planDistrictNetwork } from "./avenues";
import { feederTrials } from "./feeders";
import {
  newBoundary,
  readConnection,
  unserved,
  type Connection,
  type ConnectionSource,
} from "./connection-reading";

export type ConnectionResult =
  | { readonly kind: "Planned"; readonly connection: Connection; readonly work: number }
  | {
      readonly kind: "Unresolved";
      readonly reason: "Unsupported" | "BudgetExceeded" | "SearchExhausted";
    };

const unsupported = { kind: "Unresolved", reason: "Unsupported" } as const;
const exhausted = { kind: "Unresolved", reason: "SearchExhausted" } as const;

/** @param source - Host's original survey, distinct grant and linked readers.
 * @param signal - Cooperative cancellation across approach and street waves.
 * @returns A checked delta or no result. This opt-in policy prioritizes one
 * shortest legal interior approach. It never resumes an exhausted V1 search.
 * The sparse street solver runs at most once, and only after independently
 * establishing insufficient capacity for this actual bearing. Another
 * bearing might suffice; no failure here proves global infeasibility. */
export function planConnection(source: ConnectionSource, signal?: AbortSignal): ConnectionResult {
  const budget = new SpatialBudget(120_000, signal);
  try {
    budget.spend(0);
    const scope = unserved(source);
    if (!scope) return unsupported;
    const { request, kit, grant } = source;
    const { field, zones, area, missing } = scope;
    budget.spend(area);
    let tested = 0;
    for (const trial of feederTrials(request, field, budget)) {
      if (++tested > 8) throw budget.exhausted;
      const feeder = trial.feeders?.[0];
      if (!feeder || trial.feeders.length !== 1) continue;
      budget.spend(field.plan.tiles.length + area);
      const next = newBoundary(source, field, missing, feeder);
      if (!next) continue;
      // If direct stock might fit, decline the extra licence. Failure to
      // find a plot alone is not permission to cut another street.
      if (!needsAvenue(next, missing)) return unsupported;
      const result = planDistrictNetwork({ field: next, kit, grant }, zones, signal);
      if (result.kind !== "Planned") {
        if (result.reason === "BudgetExceeded") throw budget.exhausted;
        return result.reason === "NoFrontage" ? exhausted : unsupported;
      }
      if (!result.avenue) return unsupported;
      const connection = { feeder, avenue: result.avenue, districts: result.plots };
      budget.spend(area);
      if (!readConnection(source, connection)) return exhausted;
      return {
        kind: "Planned",
        connection: freezeData(connection),
        work: budget.used + (result.streetWork ?? 0),
      };
    }
    return exhausted;
  } catch (error) {
    signal?.throwIfAborted();
    return error === budget.exhausted
      ? { kind: "Unresolved", reason: "BudgetExceeded" }
      : unsupported;
  }
}
