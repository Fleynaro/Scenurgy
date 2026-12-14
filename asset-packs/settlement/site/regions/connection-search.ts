import { freezeData } from "@scenurgy/contracts";
import type { SignedPlanTrace } from "./decision-trace";
import { SpatialBudget } from "@scenurgy/spatial-solver";
import type { SitePlan, SiteResult } from "../model";
import { planDistricts } from "./index";
import { verifyFeeders } from "./feeder-proof";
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

type Attempt =
  | Extract<ConnectionResult, { kind: "Unresolved" }>
  | {
      readonly kind: "Planned";
      readonly plan: SitePlan;
      readonly connection?: Connection;
      readonly work: number;
    };

/** @param source - Host's original survey, distinct grant and linked readers.
 * @param signal - Cooperative cancellation across approach and street waves.
 * @returns A checked delta or no result. This opt-in policy prioritizes one
 * shortest legal interior approach. It never resumes an exhausted V1 search.
 * The sparse street solver runs at most once, and only after independently
 * establishing insufficient capacity for this actual bearing. Another
 * bearing might suffice; no failure here proves global infeasibility. */
export function planConnection(source: ConnectionSource, signal?: AbortSignal): ConnectionResult {
  const trial = attempt(source, false, signal);
  if (!trial) return unsupported;
  if (trial.kind === "Unresolved") return trial;
  return trial.connection
    ? { kind: "Planned", work: trial.work, connection: trial.connection }
    : unsupported;
}

/** @param source - Trusted fresh placement and bounded signed grant.
 * @param prior - Work already spent reaching this placement.
 * @param signal - Cancellation shared with the placement search.
 * @param decisions - Ephemeral counts on the parent attempt, not connection authority.
 * @returns A complete outcome, or undefined *only* outside the single
 * unserved-band scope. No quota reset on failure, no fallback to an
 * already exhausted street search. */
export function commissionConnection(
  source: ConnectionSource,
  prior: number,
  signal?: AbortSignal,
  decisions?: SignedPlanTrace,
): SiteResult | undefined {
  const trial = attempt(source, true, signal, decisions);
  if (!trial) return;
  if (trial.kind === "Unresolved")
    return { ...trial, detail: "Signed connection: " + trial.reason };
  return { kind: "Witness", plan: trial.plan, work: prior + trial.work };
}

/** @param source - Trusted inputs for one missing outlet.
 * @param acceptDirect - The writer can accept an ordinary feeder instead
 * of a second axis, whereas the standalone dual-delta API cannot.
 * @param signal - Cancellation across both solvers.
 * @param decisions - Optional sampled signed-search observations.
 * @returns At most one checked approach. All choices share the same meter. */
function attempt(
  source: ConnectionSource,
  acceptDirect: boolean,
  signal?: AbortSignal,
  decisions?: SignedPlanTrace,
): Attempt | undefined {
  const budget = new SpatialBudget(120_000, signal);
  try {
    budget.spend(0);
    const scope = unserved(source);
    if (!scope) return;
    const { request, kit, grant } = source;
    const { field, zones, area, missing } = scope;
    budget.spend(area);
    let tested = 0,
      offeredDry = false;
    for (const trial of feederTrials(request, field, budget)) {
      if (++tested > 8) throw budget.exhausted;
      const feeder = trial.feeders?.[0];
      if (!feeder || trial.feeders.length !== 1) continue;
      budget.spend(field.plan.tiles.length + area);
      const next = newBoundary(source, field, missing, feeder);
      if (!next) continue;
      offeredDry = true;
      decisions?.record("route_alternative");
      const context = { field: next, kit, grant, ...(decisions && { decisions }) };
      // If direct stock might fit, decline the extra licence. Failure to
      // find a plot alone is not permission to cut another street.
      if (!needsAvenue(next, missing)) {
        if (!acceptDirect) return unsupported;
        const direct = planDistricts(context, zones);
        if (direct.kind !== "Planned") {
          if (direct.reason === "BudgetExceeded") throw budget.exhausted;
          continue;
        }
        const plan = { ...next.plan, feeders: [feeder], districts: direct.plots };
        if (verifyFeeders(request, { ...next, plan }, kit.stock, true))
          return { kind: "Planned", plan, work: budget.used };
        continue;
      }
      const result = planDistrictNetwork(context, zones, signal);
      if (result.kind !== "Planned") {
        if (result.reason === "BudgetExceeded") throw budget.exhausted;
        return result.reason === "NoFrontage" ? exhausted : unsupported;
      }
      if (!result.avenue) return unsupported;
      const connection = { feeder, avenue: result.avenue, districts: result.plots };
      budget.spend(area);
      const plan = readConnection(source, connection);
      if (!plan) return exhausted;
      return {
        kind: "Planned",
        plan,
        connection: freezeData(connection),
        work: budget.used + (result.streetWork ?? 0),
      };
    }
    if (!offeredDry) decisions?.record("no_dry_frontage");
    return exhausted;
  } catch (error) {
    signal?.throwIfAborted();
    if (error === budget.exhausted) decisions?.record("work_limit");
    return error === budget.exhausted
      ? { kind: "Unresolved", reason: "BudgetExceeded" }
      : unsupported;
  }
}
