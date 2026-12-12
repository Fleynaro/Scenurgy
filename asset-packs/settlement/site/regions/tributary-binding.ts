import { canonicalJson, freezeData } from "@scenurgy/contracts";
import { SpatialBudget } from "@scenurgy/spatial-solver";
import { planSiteFrontier } from "../frontier";
import type { SiteRequest, SiteResult, SitePlan } from "../model";
import type { RegionKit } from "./contracts";
import { springProposal } from "./tributary-search";
import { permittedTributary } from "./tributary-grant";
import { tributaryDomain } from "./tributary-domain";
import { readTributary, tributaryShape } from "./tributary-reading";

/** @param request - Fresh measured square. @param proposal - Accepted
 * original closure, never an exterior recipe supplied by a caller.
 * @param kit - Independently installed source and physical authority.
 * @param work - Input lifetime and prior occupation from the host.
 * @returns The original square plus one checked sparse terrain recipe,
 * or a classified refusal. Never emit a successful partial assignment. */
export function commissionTributary(
  request: SiteRequest,
  proposal: Extract<SiteResult, { kind: "Witness" }>,
  kit: RegionKit,
  work?: { readonly signal: AbortSignal; readonly retained: boolean },
): SiteResult {
  const grant = permittedTributary(kit);
  if (
    !grant ||
    !work ||
    work.retained ||
    request.frontages !== undefined ||
    proposal.plan.tributary !== undefined
  )
    return {
      kind: "Unresolved",
      reason: "Unsupported",
      detail: "Spring requires fresh permitted land",
    };
  const budget = new SpatialBudget(240000, work.signal);
  try {
    budget.spend(0);
    const field = planSiteFrontier(request, proposal.plan, kit.stock);
    if (field.kind !== "Planned")
      return { kind: "Unresolved", reason: "RejectedAssignment", detail: field.detail };
    const d = tributaryDomain(request, field, grant, budget);
    if (!d)
      return {
        kind: "Unresolved",
        reason: "RejectedAssignment",
        detail: "No compatible named receiving head",
      };
    const arm = springProposal(d);
    if (!arm)
      return {
        kind: "Unresolved",
        reason: "SearchExhausted",
        detail: "No free graded spring course in this envelope",
      };
    const plan = { ...proposal.plan, tributary: { ...arm, catalog: kit.metadata.lock } };
    if (!readTributary(request, { ...field, plan }, kit))
      return { kind: "Unresolved", reason: "RejectedAssignment", detail: "Unverified tributary" };
    budget.spend(0);
    return { kind: "Witness", plan, work: proposal.work + budget.used };
  } catch (error) {
    if (error !== budget.exhausted) throw error;
    return {
      kind: "Unresolved",
      reason: "BudgetExceeded",
      detail: "Signed tributary allowance exhausted",
    };
  }
}

/** @param request - Admitted survey. @param plan - Bounded original plan.
 * @param kit - Local installation. @returns A detached immutable signed
 * projection. A caller may move on after opening without mutating the
 * terrain already associated with the verified wet-edge proof. */
export function openSpring(request: SiteRequest, plan: SitePlan, kit: RegionKit) {
  if (!permittedTributary(kit) || !tributaryShape(plan.tributary)) return;
  try {
    // The in-process API also enforces the canonical data ceiling before
    // capture. Do not freeze or retain a caller's mutable plan and inputs.
    const source = { request, plan };
    canonicalJson(source);
    const input = freezeData(structuredClone(source));
    const base = planSiteFrontier(input.request, input.plan, kit.stock);
    return base.kind === "Planned" ? readTributary(input.request, base, kit) : undefined;
  } catch {
    return;
  }
}
