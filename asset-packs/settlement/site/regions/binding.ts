import { SpatialBudget } from "@scenurgy/spatial-solver";
import { feederTrials } from "./feeders";
import { planDistrictNetwork, verifyDistrictNetwork } from "./avenues";
import { verifyFeeders } from "./feeder-proof";
import { planSiteFrontier, type SiteFrontier } from "../frontier";
import type { SitePlan, SiteRequest, SiteResult } from "../model";
import {
  planDistricts,
  regionalVersion,
  regionalLimitM,
  avenueVersion,
  type RegionKit,
} from "./index";
interface AuthorizedKit extends RegionKit {
  /** Linked by the host, never a flag from the sketch, plan or packet. */
  readonly regional?: true;
  readonly feeders?: true;
  readonly avenues?: true;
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
      // The installer rejects substitutes by identity. Its catalog pin
      // includes the descriptor hash; a version label alone is not a grant.
      ...(kit.avenues && kit.metadata.packPin?.("avenue") && ({ network: avenueVersion } as const)),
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
  if (proposal.kind !== "Witness") return proposal;
  if (proposal.plan.avenue !== undefined || (kit.avenues && request.frontages && work?.retained))
    return {
      kind: "Unresolved",
      reason: "Unsupported",
      detail: "New street planning requires empty signed land",
    };
  if (request.frontages === undefined) return proposal;
  if (!kit.regional || proposal.plan.districts !== undefined || proposal.plan.feeders !== undefined)
    return {
      kind: "Unresolved",
      reason: "Unsupported",
      detail: "No signed growth grant for this installation",
    };
  const field = planSiteFrontier(request, proposal.plan, kit.stock);
  if (field.kind !== "Planned")
    return { kind: "Unresolved", reason: "RejectedAssignment", detail: field.detail };
  const result = planDistrictNetwork(authorized(kit, field), request.frontages, work?.signal);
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
  return {
    ...proposal,
    work: proposal.work + (result.streetWork ?? 0),
    plan: {
      ...proposal.plan,
      districts: result.plots,
      ...(result.avenue && { avenue: result.avenue }),
    },
  };
}

/** Re-read the route directly from the original boundary, independently of
 * proposal scores or trial order. The returned field has no parcel grading:
 * a proposed building cannot flatten the site to establish its own validity.
 * @param request - Immutable signed purposes. @param field - Verified raw field.
 * @param kit - Independently installed authority. @returns Admitted dry graph
 * or no authorized projection. */
export function checkedNetwork(
  request: SiteRequest,
  field: SiteFrontier,
  kit: AuthorizedKit,
): SiteFrontier | undefined {
  const { plan } = field;
  try {
    if (
      !kit.regional ||
      !request.frontages ||
      !Array.isArray(plan.districts) ||
      (plan.avenue !== undefined && plan.feeders !== undefined) ||
      !verifyFeeders(request, field, kit.stock, kit.feeders === true)
    )
      return;
    return verifyDistrictNetwork(
      authorized(kit, field),
      request.frontages,
      plan.districts,
      plan.avenue,
    );
  } catch {
    // This reader also guards projection requests without a live planner.
    // A malformed optional arm must not abort a separate resident scene.
    return;
  }
}

/** @param request - Immutable application demands. @param plan - Candidate
 * complete layout. @param kit - Trusted resolver and source of authorization.
 * @returns Independent physical, grant and type readback. No search is repeated
 * on replay. Unrequested details are rejected even on an enabled installation. */
export function checkDistricts(request: SiteRequest, plan: SitePlan, kit: AuthorizedKit): boolean {
  if (request.frontages === undefined)
    return plan.districts === undefined && plan.feeders === undefined && plan.avenue === undefined;
  if (!kit.regional || !Array.isArray(plan.districts)) return false;
  try {
    const field = planSiteFrontier(request, plan, kit.stock);
    return field.kind === "Planned" && !!checkedNetwork(request, field, kit);
  } catch {
    return false;
  }
}
