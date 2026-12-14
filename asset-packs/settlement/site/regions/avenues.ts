import { freezeData } from "@scenurgy/contracts";
import { SpatialBudget } from "@scenurgy/spatial-solver";
import type { SiteFrontier } from "../frontier";
import { needsAvenue, readAvenue } from "./avenue-reading";
import { avenueTrials } from "./avenue-search";
import {
  avenueId,
  avenueVersion,
  regionIssue,
  type BlockStreets,
  type SignedAvenue,
  type RegionContext,
  type FrontageZone,
  type DistrictOutcome,
  type StreetPlot,
} from "./contracts";
import { planDistricts, type DistrictPageFit, type DistrictShortfall } from "./index";
import { verifyDistricts } from "./plots";

/** The optional edition adds a sparse road witness, never an alternate
 * way to describe the same already feasible district. */
export type DistrictNetwork =
  | Exclude<DistrictOutcome, { kind: "Planned" }>
  | {
      readonly kind: "Planned";
      readonly plots: readonly StreetPlot[];
      readonly blockStreets?: readonly BlockStreets[];
      readonly avenue?: SignedAvenue;
      /** Additional bounded chart and routing probes, beyond local solve. */
      readonly streetWork?: number;
    };

/** Independent readback. Neither a generated path nor the dispatcher gets to
 * select the grant, the original field or the parcel constructor registry.
 * @param context - Original closed world and host licences.
 * @param zones - Previously requested signed plots.
 * @param plots - Proposed premises (not local roles).
 * @param avenue - Proposed extra route or absent for an ordinary district.
 * @returns Verified field before parcel grading, or no eligible projection. */
export function verifyDistrictNetwork(
  context: RegionContext,
  zones: readonly FrontageZone[],
  plots: readonly StreetPlot[],
  avenue?: SignedAvenue,
): SiteFrontier | undefined {
  try {
    if (avenue === undefined)
      return verifyDistricts(context, zones, plots) ? context.field : undefined;
    if (
      context.grant.network !== avenueVersion ||
      context.field.growth ||
      regionIssue(context, zones)
    )
      return;
    const zone = zones.find((z) => z.id === avenue.zone);
    if (!zone || !needsAvenue(context.field, zone)) return;
    const next = readAvenue(context, zone, avenue);
    if (!next || !verifyDistricts({ ...context, field: next }, zones, plots)) return;
    // A spare decorative link without a required serviced receiver is not a witness.
    if (!plots.some((p) => p.zone === zone.id && p.port === avenueId(zone.id))) return;
    return next;
  } catch {
    return;
  }
}

/** Extend the *same* physical district assignment only when the unchanged
 * street graph lacks even enough possible building blocks. At most one new
 * avenue may be granted by this edition. A second deficient zone cannot be
 * silently relaxed, nor can an occupied World be replanned through this API.
 * @param context - Unbuilt signed land and exact host-issued grant.
 * @param zones - All disjoint purposes, floors and upper/lower bounds.
 * @param signal - Cancellation for this bounded road search.
 * @param shortfall - Optional capacity observation for the ordinary dry street.
 * @param pageFit - Optional exact ordinary page readback against the selected authority.
 * @returns One checked assignment or atomic refusal, never a partial network. */
export function planDistrictNetwork(
  context: RegionContext,
  zones: readonly FrontageZone[],
  signal?: AbortSignal,
  shortfall?: DistrictShortfall,
  pageFit?: DistrictPageFit,
): DistrictNetwork {
  if (context.field.plan.avenue !== undefined) {
    context.decisions?.record("scope_denied");
    return { kind: "Unresolved", reason: "Authority" };
  }
  if (context.grant.network !== avenueVersion)
    return planDistricts(context, zones, shortfall, pageFit);
  const denied = regionIssue(context, zones);
  if (denied) {
    context.decisions?.record(denied === "BudgetExceeded" ? "work_limit" : "scope_denied");
    return { kind: "Unresolved", reason: denied };
  }
  if (context.field.growth || context.field.plan.districts || context.field.plan.feeders) {
    context.decisions?.record("scope_denied");
    return { kind: "Unresolved", reason: "Authority" };
  }
  // At most 16,384 stations. Bound even discarded charts and graph waves
  // separately from the parcel solver's existing independent face budget.
  const budget = new SpatialBudget(360_000, signal);
  try {
    let area = 0;
    let required: FrontageZone | undefined;
    for (const zone of zones) {
      const count = (zone.end[0] - zone.min[0]) * (zone.end[1] - zone.min[1]);
      budget.spend(count);
      area += count;
      if (needsAvenue(context.field, zone)) {
        if (required) return { kind: "Unresolved", reason: "NoFrontage" };
        required = zone;
      }
    }
    if (!required) return planDistricts(context, zones);
    let tries = 0;
    for (const avenue of avenueTrials(context, required, budget)) {
      if (++tries > 8) throw budget.exhausted;
      const field = readAvenue(context, required, avenue);
      if (!field) continue;
      budget.spend(area);
      if (needsAvenue(field, required)) continue;
      context.decisions?.record("route_alternative");
      const result = planDistricts({ ...context, field }, zones);
      if (result.kind !== "Planned") {
        if (result.reason !== "NoFrontage") return result;
        continue;
      }
      if (verifyDistrictNetwork(context, zones, result.plots, avenue))
        return {
          kind: "Planned",
          plots: result.plots,
          avenue: freezeData(avenue),
          streetWork: budget.used,
        };
    }
    return { kind: "Unresolved", reason: "NoFrontage" };
  } catch (error) {
    if (error !== budget.exhausted) throw error;
    context.decisions?.record("work_limit");
    return { kind: "Unresolved", reason: "BudgetExceeded" };
  }
}
