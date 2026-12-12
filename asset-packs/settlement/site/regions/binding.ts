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
 * signed grant. @returns A complete atomic witness, never a partial settlement
 * on failure. Called on the worker when using a client generation operation. */
export function populateDistricts(
  request: SiteRequest,
  proposal: SiteResult,
  kit: AuthorizedKit,
): SiteResult {
  if (proposal.kind !== "Witness" || request.frontages === undefined) return proposal;
  if (!kit.regional || proposal.plan.districts !== undefined)
    return {
      kind: "Unresolved",
      reason: "Unsupported",
      detail: "No signed growth grant for this installation",
    };
  const field = planSiteFrontier(request, proposal.plan, kit.stock);
  if (field.kind !== "Planned")
    return { kind: "Unresolved", reason: "RejectedAssignment", detail: field.detail };
  const result = planDistricts(authorized(kit, field), request.frontages);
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
  if (request.frontages === undefined) return plan.districts === undefined;
  if (!kit.regional || !Array.isArray(plan.districts)) return false;
  try {
    const field = planSiteFrontier(request, plan, kit.stock);
    return (
      field.kind === "Planned" &&
      verifyDistricts(authorized(kit, field), request.frontages, plan.districts)
    );
  } catch {
    return false;
  }
}
