import {
  negotiateSpecialists,
  type JointSolution,
  type SpecialistMethod,
  type GenerationUnresolved,
} from "@scenurgy/generation";
import type { SpatialBudget } from "@scenurgy/spatial-solver";
import type { SitePlan, SiteRequest } from "./model";
import type { SiteStockRegistry } from "../builders/site/stock";
import {
  measuredSiteKey,
  type SiteMeasuredOperation,
  type SiteMeasuredTarget,
  type SiteObservedGeometry,
} from "./measured";

/** Only measured data flows between independently linked operations. No worker handles,
 * meshes, reservations, mutation methods or execution grants may occur in a witness. */
export type SurveyReading = number | string | boolean | readonly number[];

/** One pack's contribution to a physical proof on a particular proposed post-state. */
export interface SiteAssessment {
  /** Required scoped physical operations. Duplicates share one witness. */
  readonly goals: readonly string[];
  /** Different packs can supply alternative methods for the same operation. */
  readonly methods: ReadonlyMap<string, readonly SpecialistMethod<SurveyReading>[]>;
  /** One authority per resource, in remaining integral units for this exact survey. */
  readonly capacity?: ReadonlyMap<string, number>;
  /** @param evidence - Verified readings on this candidate, including other packs' inputs.
   * @returns Whether this pack's complete physical contract holds. */
  readonly check: (evidence: JointSolution<SurveyReading>) => true | GenerationUnresolved;
}

/** Trusted, pure projection compiled in the worker and readback realms from the same pin.
 * A new algorithm or changed evidence contract must change its version. */
export interface SiteSurveySpecialist {
  readonly id: string;
  readonly version: string;
  readonly description: string;
  /** Optional installed interpretation of an explicitly authorized physical length predicate. */
  readonly measures?: readonly SiteMeasuredOperation[];
  /** @param request - Bounded post-expansion data. @param plan - Independently checked layout.
   * @param targets - Only this installation's requested roles with checked geometric bounds.
   * @returns Obligations and measurement alternatives, or nothing if outside its scope.
   * A named required target must produce a verified true Boolean witness at its exact key. */
  readonly project: (
    request: SiteRequest,
    plan: SitePlan,
    targets?: readonly SiteMeasuredTarget[],
  ) => SiteAssessment | undefined;
}

/** @param registry - Trusted immutable installation order and operation bindings. @param request - Effective survey.
 * @param plan - Measured candidate. @param budget - Optional worker budget shared with placement.
 * @param observe - Independent actual near and far geometry lookup for requested roles.
 * @param inSurvey - Actual emitted geometry in one local survey frame for paired operands.
 * @returns True only if every applicable physical contract holds. Verification can recompute
 * readings, but never proposes another pose, chooses a different recipe or edits retained data. */
export function assessSurvey(
  registry: SiteStockRegistry,
  request: SiteRequest,
  plan: SitePlan,
  budget?: SpatialBudget,
  observe?: (role: string) => SiteMeasuredTarget["bounds"] | undefined,
  inSurvey?: (role: string) => SiteObservedGeometry | undefined,
) {
  if (!registry.assessments.length && !request.measurements) return true;
  const wanted = new Map<string, SiteMeasuredTarget[]>();
  const claims = new Map<string, string>();
  function missing(reason: GenerationUnresolved["reason"]): false {
    if (budget) throw new AssessmentGap(reason);
    return false;
  }
  for (const demand of request.measurements ?? []) {
    const link = registry.measurement(demand.operation);
    if (!link) return missing("Unsupported");
    const bounds = observe?.(demand.role);
    if (!bounds) return missing("IncompleteContext");
    const key = measuredSiteKey(demand);
    const group = wanted.get(link.specialist) ?? [];
    if (demand.peer !== undefined) {
      const owner = inSurvey?.(demand.role),
        peer = inSurvey?.(demand.peer);
      if (!owner || !peer) return missing("IncompleteContext");
      group.push(Object.freeze({ ...demand, key, bounds, common: Object.freeze({ owner, peer }) }));
    } else group.push({ ...demand, key, bounds });
    wanted.set(link.specialist, group);
    claims.set(key, link.specialist);
  }
  const goals: string[] = [];
  const methods = new Map<string, SpecialistMethod<SurveyReading>[]>();
  const capacity = new Map<string, number>();
  const checks: SiteAssessment["check"][] = [];
  // The delivery's probe counter also charges branches that fail before all
  // assessments are linked. Readback uses the same bounded proof envelope.
  let remaining = 100_000;
  function debit(units: number) {
    if (units > remaining) throw new AssessmentGap("BudgetExceeded");
    budget?.spend(units);
    remaining -= units;
  }
  for (const port of registry.assessments) {
    debit(1);
    const targets = wanted.get(port.id);
    if (port.measures?.length && !targets) continue;
    const projection = port.project(request, plan, targets);
    if (!projection) {
      if (targets) return missing("IncompleteContext");
      continue;
    }
    // Data or another pack cannot satisfy a final reserved predicate key.
    // Cross-pack alternative subjobs are still negotiated by the common solver.
    for (const target of targets ?? []) {
      debit(1);
      if (!projection.methods.get(target.key)?.length) return missing("IncompleteContext");
      goals.push(target.key);
    }
    debit(projection.goals.length + projection.methods.size + (projection.capacity?.size ?? 0));
    for (const goal of projection.goals) goals.push(goal);
    for (const [key, offers] of projection.methods) {
      if (claims.has(key) && claims.get(key) !== port.id) return missing("Unsupported");
      debit(offers.length);
      const list = methods.get(key) ?? [];
      for (const offer of offers) list.push(offer);
      methods.set(key, list);
    }
    for (const [key, units] of projection.capacity ?? []) {
      if (capacity.has(key)) throw RangeError("Ambiguous resource owner " + key);
      capacity.set(key, units);
    }
    checks.push(projection.check);
  }
  const result = negotiateSpecialists<SurveyReading>({
    goals,
    methods: (key) => methods.get(key) ?? [],
    available: (key) => capacity.get(key),
    maxWork: remaining,
    debit,
    check(proof) {
      // A successfully reached job that returned a number or a false Boolean is
      // not positive evidence for a hard authored predicate.
      for (const key of claims.keys())
        if (proof.values.get(key) !== true)
          return { kind: "Unresolved", reason: "RejectedAssignment" };
      for (const check of checks) {
        const accepted = check(proof);
        if (accepted !== true) return accepted;
      }
      return true;
    },
  });
  if (result.kind === "Witness") return true;
  // Unknown capability is not a geometric conflict. Preserve the gap for the
  // enclosing search unless this is a read-only Boolean verification.
  if (budget && result.reason !== "RejectedAssignment" && result.reason !== "SearchExhausted")
    throw new AssessmentGap(result.reason);
  return false;
}

/** A gap in one candidate's independently measured proof. The enclosing
 * SpatialBudget's exhaustion or cancellation throws its own distinct sentinel. */
export class AssessmentGap extends Error {
  constructor(readonly reason: GenerationUnresolved["reason"]) {
    super(reason);
  }
}
