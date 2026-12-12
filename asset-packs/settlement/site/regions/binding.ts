import { SpatialBudget } from "@scenurgy/spatial-solver";
import { feederTrials } from "./feeders";
import { verifyFeeders } from "./feeder-proof";
import { planSiteFrontier, type SiteFrontier } from "../frontier";
import type { SitePlan, SiteRequest, SiteResult } from "../model";
import {
  planDistricts,
  regionalVersion,
  regionalLimitM,
  verifyDistricts,
  type RegionKit,
} from "./index";
interface AuthorizedKit extends RegionKit {
  /** Linked by the host, never a flag from the sketch, plan or packet. */
  readonly regional?: true;
  readonly feeders?: true;
}

function authorized(kit: AuthorizedKit, field: SiteFrontier) {
  // Use the same projected metres as the command scope on both signed
  // edges. Binary division can put an exactly fitting endpoint just below
  // its station number. With 1–10 m pitch only the nearest integer and its
  // predecessor are candidates. Never add a tolerance to the host limit.
  const pitch = field.plan.cellSize;
  const nearest = Math.round(regionalLimitM / pitch);
  const limit = nearest * pitch <= regionalLimitM ? nearest : nearest - 1;
  return {
    kit,
    field,
    grant: {
      catalog: kit.metadata.lock,
      generation: regionalVersion,
      min: [-limit, -limit],
      end: [limit, limit],
      excluded: [],
    },
  } as const;
}

/** @param request - A single new survey. @param proposal - Closed local
 * assignment. @param kit - Exact locally installed providers and independent
 * signed grant. @param work - Cancellation and prior occupation from the host.
 * @returns A complete atomic witness, never a partial settlement
 * on failure. Called on the worker when using a client generation operation. */
export function populateDistricts(
  request: SiteRequest,
  proposal: SiteResult,
  kit: AuthorizedKit,
  work?: { readonly signal: AbortSignal; readonly retained: boolean },
): SiteResult {
  if (proposal.kind !== "Witness" || request.frontages === undefined) return proposal;
  if (!kit.regional || proposal.plan.districts !== undefined || proposal.plan.feeders !== undefined)
    return {
      kind: "Unresolved",
      reason: "Unsupported",
      detail: "No signed growth grant for this installation",
    };
  const field = planSiteFrontier(request, proposal.plan, kit.stock);
  if (field.kind !== "Planned")
    return { kind: "Unresolved", reason: "RejectedAssignment", detail: field.detail };
  const result = planDistricts(authorized(kit, field), request.frontages);
  if (
    result.kind === "Unresolved" &&
    result.reason === "NoFrontage" &&
    kit.feeders &&
    !work?.retained
  ) {
    // A separate fixed charge covers unsuccessful movement choices as well
    // as successful paths. Never retry a failed authority or budget check.
    const budget = new SpatialBudget(120_000, work?.signal);
    const area = request.frontages.reduce(
      (n, z) => n + (z.end[0] - z.min[0]) * (z.end[1] - z.min[1]),
      0,
    );
    let trials = 0;
    try {
      for (const candidate of feederTrials(request, field, budget)) {
        if (++trials > 8) throw budget.exhausted;
        budget.spend(area);
        const next = planSiteFrontier(request, candidate, kit.stock);
        if (next.kind !== "Planned") continue;
        const solved = planDistricts(authorized(kit, next), request.frontages);
        if (solved.kind !== "Planned") {
          if (solved.reason === "BudgetExceeded") throw budget.exhausted;
          continue;
        }
        const plan = { ...candidate, districts: solved.plots };
        if (verifyFeeders(request, { ...next, plan }, kit.stock, true))
          return { kind: "Witness", work: proposal.work + budget.used, plan };
      }
    } catch (error) {
      if (error !== budget.exhausted) throw error;
      return {
        kind: "Unresolved",
        reason: "BudgetExceeded",
        detail: "Dry approach search exhausted",
      };
    }
  }
  if (result.kind === "Unresolved")
    return {
      kind: "Unresolved",
      reason:
        result.reason === "BudgetExceeded" || result.reason === "Unsupported"
          ? result.reason
          : "RejectedAssignment",
      detail: "Signed district: " + result.reason,
    };
  return { ...proposal, plan: { ...proposal.plan, districts: result.plots } };
}

/** @param request - Immutable application demands. @param plan - Candidate
 * complete layout. @param kit - Trusted resolver and source of authorization.
 * @returns Independent physical, grant and type readback. No search is repeated
 * on replay. Unrequested details are rejected even on an enabled installation. */
export function checkDistricts(request: SiteRequest, plan: SitePlan, kit: AuthorizedKit): boolean {
  if (request.frontages === undefined)
    return plan.districts === undefined && plan.feeders === undefined;
  if (!kit.regional || !Array.isArray(plan.districts)) return false;
  try {
    const field = planSiteFrontier(request, plan, kit.stock);
    return (
      field.kind === "Planned" &&
      verifyFeeders(request, field, kit.stock, kit.feeders === true) &&
      verifyDistricts(authorized(kit, field), request.frontages, plan.districts)
    );
  } catch {
    return false;
  }
}
