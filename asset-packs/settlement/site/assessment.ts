import {
  negotiateSpecialists,
  type JointSolution,
  type SpecialistMethod,
  type GenerationUnresolved,
} from "@scenurgy/generation";
import type { SpatialBudget } from "@scenurgy/spatial-solver";
import type { SitePlan, SiteRequest } from "./model";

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
  /** @param request - Bounded post-expansion data. @param plan - Independently checked layout.
   * @returns Obligations and measurement alternatives, or nothing if outside its scope. */
  readonly project: (request: SiteRequest, plan: SitePlan) => SiteAssessment | undefined;
}

/** @param ports - Trusted immutable installation order. @param request - Effective survey.
 * @param plan - Measured candidate. @param budget - Optional worker budget shared with placement.
 * @returns True only if every applicable physical contract holds. Verification can recompute
 * readings, but never proposes another pose, chooses a different recipe or edits retained data. */
export function assessSurvey(
  ports: readonly SiteSurveySpecialist[],
  request: SiteRequest,
  plan: SitePlan,
  budget?: SpatialBudget,
) {
  if (!ports.length) return true;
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
  for (const port of ports) {
    debit(1);
    const projection = port.project(request, plan);
    if (!projection) continue;
    debit(projection.goals.length + projection.methods.size + (projection.capacity?.size ?? 0));
    for (const goal of projection.goals) goals.push(goal);
    for (const [key, offers] of projection.methods) {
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
