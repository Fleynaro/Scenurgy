import type { SignedPlanTrace } from "./decision-trace";
import type { ColdDistrictMeasurements } from "./cold-measurement";
import { SpatialBudget } from "@scenurgy/spatial-solver";
import { tryBlockStreets } from "./block-search";
import { readBlockStreets } from "./block-streets";
import {
  installedBlockStreets,
  installedDenseAuthor,
  installedUrbanPairs,
  installedFeederBranches,
} from "./connection-identity";
import { auditDensePages, denseProofWork, subdivisionAudit } from "./dense-proof";
import { commissionTributary } from "./tributary-binding";
import { needsTributary } from "./tributary-grant";
import { readTributary } from "./tributary-reading";
import { feederTrials } from "./feeders";
import { commissionConnection } from "./connection-search";
import {
  connectorVersion,
  readIssuedConnection,
  type ConnectionSource,
} from "./connection-reading";
import { planDistrictNetwork, verifyDistrictNetwork, type DistrictNetwork } from "./avenues";
import { verifyFeeders } from "./feeder-proof";
import { planSiteFrontier, type SiteFrontier } from "../frontier";
import type { SitePlan, SiteRequest, SiteResult } from "../model";
import {
  planDistricts,
  regionIssue,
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
  readonly connectors?: true;
}

function authorized(kit: AuthorizedKit, field: SiteFrontier, decisions?: SignedPlanTrace) {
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
    ...(decisions && { decisions }),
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

/** @param request - Exact original local square and outside declarations.
 * @param field - Independently verified ordinary terrain.
 * @param kit - Linked providers, never obtained from the proposal.
 * @returns Only the overlap of the host jurisdiction and this command's
 * metric envelope. The connector reader still limits work inside that box
 * to the measured arm, its guide and separately permitted district cells. */
function connectionGrant(
  request: SiteRequest,
  field: SiteFrontier,
  kit: AuthorizedKit,
): ConnectionSource["grant"] | undefined {
  const zones = request.frontages;
  const context = authorized(kit, field);
  if (
    !kit.connectors ||
    !kit.feeders ||
    !kit.avenues ||
    !kit.regional ||
    !zones ||
    regionIssue(context, zones) ||
    !["regional", "feeder", "avenue", "connector"].every(
      (p) => kit.metadata.packPin?.(p)?.namespace === p,
    )
  )
    return;
  const { grant } = context;
  const n = field.plan.size;
  const start = (axis: 0 | 1) =>
    Math.max(grant.min[axis], Math.min(0, ...zones.map((z) => z.min[axis])));
  const end = (axis: 0 | 1) =>
    Math.min(grant.end[axis], Math.max(n, ...zones.map((z) => z.end[axis])));
  return {
    ...grant,
    connector: connectorVersion,
    min: [start(0), start(1)],
    end: [end(0), end(1)],
  };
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
  work?: {
    readonly signal: AbortSignal;
    readonly retained: boolean;
    readonly dense?: SpatialBudget;
    readonly decisions?: SignedPlanTrace;
  },
): SiteResult {
  if (proposal.kind !== "Witness") return proposal;
  if (needsTributary(kit.stock) || proposal.plan.tributary !== undefined)
    return commissionTributary(request, proposal, kit, work);
  if (
    proposal.plan.blockStreets !== undefined ||
    proposal.plan.avenue !== undefined ||
    (kit.avenues && request.frontages && work?.retained)
  ) {
    work?.decisions?.record("scope_denied");
    return {
      kind: "Unresolved",
      reason: "Unsupported",
      detail: "New street planning requires empty signed land",
    };
  }
  if (request.frontages === undefined) return proposal;
  if (
    !kit.regional ||
    proposal.plan.districts !== undefined ||
    proposal.plan.feeders !== undefined
  ) {
    work?.decisions?.record("scope_denied");
    return {
      kind: "Unresolved",
      reason: "Unsupported",
      detail: "No signed growth grant for this installation",
    };
  }
  const field = planSiteFrontier(request, proposal.plan, kit.stock);
  if (field.kind !== "Planned")
    return { kind: "Unresolved", reason: "RejectedAssignment", detail: field.detail };
  if (kit.connectors) {
    const grant = connectionGrant(request, field, kit);
    if (!grant) {
      work?.decisions?.record("scope_denied");
      return {
        kind: "Unresolved",
        reason: "Unsupported",
        detail: "Missing independent connection authority",
      };
    }
    // Resolve a missing bearing before asking an exterior solver for
    // capacity on that nonexistent street. One complete outcome or no
    // applicable gap; never retry a failed solve on the same placement.
    const result = commissionConnection(
      { request, survey: proposal.plan, kit, grant },
      proposal.work,
      work?.signal,
      work?.decisions,
    );
    if (result) return result;
  }
  const context = authorized(kit, field, work?.decisions);
  const dry = kit.feeders && !work?.retained;
  const branches = installedFeederBranches(kit);
  const shortfall = new Map<string, number>();
  const dense =
    installedDenseAuthor(kit, kit.metadata.lock) ||
    (installedUrbanPairs(kit, kit.metadata.lock) && request.frontages.some((g) => g.subdivide))
      ? (work?.dense ?? new SpatialBudget(denseProofWork))
      : undefined;
  const streets =
    !work?.retained && installedBlockStreets(kit, kit.metadata.lock)
      ? new SpatialBudget(360_000, work?.signal)
      : undefined;
  const grid = (source: typeof context) => {
    if (!streets || !request.frontages) return;
    try {
      return tryBlockStreets(
        source,
        request.frontages,
        streets,
        dense ? subdivisionAudit(request, kit, dense, work?.signal) : undefined,
      );
    } catch (error) {
      if (error !== streets.exhausted) throw error;
      work?.decisions?.record("work_limit");
      return { kind: "Unresolved", reason: "BudgetExceeded" } as const;
    }
  };
  const result =
    grid(context) ??
    planDistrictNetwork(
      context,
      request.frontages,
      work?.signal,
      dry ? (zone, missing) => shortfall.set(zone, missing) : undefined,
      dense
        ? (plots) =>
            auditDensePages(
              request,
              { ...proposal.plan, districts: plots },
              kit,
              dense,
              work?.signal,
            )
        : undefined,
    );
  work?.signal.throwIfAborted();
  if (result.kind === "Unresolved" && result.reason === "NoFrontage" && dry) {
    // A separate fixed charge covers unsuccessful movement choices as well
    // as successful paths. Never retry a failed authority or budget check.
    const budget = new SpatialBudget(120_000, work?.signal);
    const area = request.frontages.reduce(
      (n, z) => n + (z.end[0] - z.min[0]) * (z.end[1] - z.min[1]),
      0,
    );
    let trials = 0;
    try {
      const alternatives = feederTrials(request, field, budget, context, shortfall, branches);
      const needsFeedback = branches && request.frontages.length > 1;
      let feedback: readonly string[] | undefined;
      for (let step = alternatives.next(); !step.done; step = alternatives.next(feedback)) {
        const candidate = step.value;
        feedback = undefined;
        if (++trials > 8) throw budget.exhausted;
        budget.spend(area);
        const next = planSiteFrontier(request, candidate, kit.stock);
        if (next.kind !== "Planned") continue;
        const missing: string[] = [];
        const source = authorized(kit, next, work?.decisions);
        work?.decisions?.record("route_alternative");
        const solved: DistrictNetwork =
          grid(source) ??
          planDistricts(
            source,
            request.frontages,
            needsFeedback
              ? (zone) => {
                  missing.push(zone);
                }
              : undefined,
          );
        if (solved.kind !== "Planned") {
          if (solved.reason === "BudgetExceeded") throw budget.exhausted;
          if (solved.reason === "NoFrontage") feedback = missing;
          continue;
        }
        const plan = {
          ...candidate,
          districts: solved.plots,
          ...(solved.blockStreets && { blockStreets: solved.blockStreets }),
        };
        if (verifyFeeders(request, { ...next, plan }, kit.stock, true, branches))
          return {
            kind: "Witness",
            work: proposal.work + budget.used + (streets?.used ?? 0),
            plan,
          };
      }
    } catch (error) {
      if (error !== budget.exhausted) throw error;
      work?.decisions?.record("work_limit");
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
    work: proposal.work + (result.streetWork ?? 0) + (streets?.used ?? 0),
    plan: {
      ...proposal.plan,
      districts: result.plots,
      ...(result.blockStreets && { blockStreets: result.blockStreets }),
      ...(result.avenue && { avenue: result.avenue }),
    },
  };
}

/** Re-read the route directly from the original boundary, independently of
 * proposal scores or trial order. The returned field has no parcel grading:
 * a proposed building cannot flatten the site to establish its own validity.
 * @param request - Immutable signed purposes. @param field - Verified raw field.
 * @param kit - Independently installed authority. @param coldGeometry - Optional exact cold measurements.
 * @returns Admitted dry graph
 * or no authorized projection. */
export function checkedNetwork(
  request: SiteRequest,
  field: SiteFrontier,
  kit: AuthorizedKit,
  coldGeometry?: ColdDistrictMeasurements,
): SiteFrontier | undefined {
  const { plan } = field;
  try {
    if (!kit.regional || !request.frontages || !Array.isArray(plan.districts)) return;
    if (
      plan.blockStreets !== undefined &&
      (plan.avenue !== undefined || plan.tributary !== undefined)
    )
      return;
    if (plan.avenue !== undefined && plan.feeders !== undefined) {
      const grant = connectionGrant(request, field, kit);
      return grant && readIssuedConnection(request, field, kit, grant);
    }
    if (
      !verifyFeeders(request, field, kit.stock, kit.feeders === true, installedFeederBranches(kit))
    )
      return;
    const source =
      plan.blockStreets === undefined
        ? field
        : readBlockStreets(
            authorized(kit, field),
            request.frontages,
            plan.blockStreets,
            plan.districts,
          );
    if (!source) return;
    return verifyDistrictNetwork(
      { ...authorized(kit, source), ...(coldGeometry && { coldGeometry }) },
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
 * @param dense - Optional delivery-wide account and lifetime owned by the independent F11 caller.
 * @param cold - Only the exact previously measured rigid bodies in this cold invocation.
 * @returns Independent physical, grant and type readback. No search is repeated
 * on replay. Unrequested details are rejected even on an enabled installation. */
export function checkDistricts(
  request: SiteRequest,
  plan: SitePlan,
  kit: AuthorizedKit,
  dense?: { readonly budget: SpatialBudget; readonly signal: AbortSignal },
  cold?: ColdDistrictMeasurements,
): boolean {
  if (
    plan.blockStreets !== undefined &&
    (!installedBlockStreets(kit, kit.metadata.lock) ||
      !request.frontages ||
      plan.tributary !== undefined)
  )
    return false;
  if (needsTributary(kit.stock) || plan.tributary !== undefined) {
    try {
      const source = planSiteFrontier(request, plan, kit.stock);
      return source.kind === "Planned" && !!readTributary(request, source, kit);
    } catch {
      return false;
    }
  }
  if (request.frontages === undefined)
    return plan.districts === undefined && plan.feeders === undefined && plan.avenue === undefined;
  if (!kit.regional || !Array.isArray(plan.districts)) return false;
  if (
    installedDenseAuthor(kit, kit.metadata.lock) ||
    (installedUrbanPairs(kit, kit.metadata.lock) && request.frontages.some((z) => z.subdivide))
  ) {
    const fit = auditDensePages(request, plan, kit, dense?.budget, dense?.signal);
    if (fit === "Exhausted" && dense) throw dense.budget.exhausted;
    return fit === "Fits";
  }
  try {
    const field = planSiteFrontier(request, plan, kit.stock);
    return (
      field.kind === "Planned" &&
      !!checkedNetwork(request, field, kit, cold?.covers(request, plan, kit) ? cold : undefined)
    );
  } catch {
    return false;
  }
}
