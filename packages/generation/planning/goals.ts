import type { Catalog, GenerationIR } from "@scenurgy/contracts";
import type { GenerationUnresolved } from "@scenurgy/generation";
import { expandConstructiveAlternatives, expandConstructiveGoals } from "@scenurgy/solver";
import type {
  ConstructiveFailure,
  ConstructiveOptions,
  ConstructiveRule,
  ExpandedConstructiveGoals,
} from "@scenurgy/solver";
import type { GenerationTicket } from "@scenurgy/world";

/** The host supplies eligible genesis types independently for each read revision. */
export type GoalExpansion = (
  genesisTypes: readonly string[],
) => ExpandedConstructiveGoals | GenerationUnresolved;

/**
 * Bind the solver's provisional graph to one application installation. Each attempt
 * starts from the original ticket and no caller can supply its own expanded IR.
 * @param catalog - Independently verified recipient catalog.
 * @param rules - Program pinned by that installation.
 * @param maxRoles - Maximum combined authored and inferred roles in this host.
 * @param maxWork - Cumulative logical visits for one delivery, including stale attempts.
 * @param interfaces - Host-owned type requirements and scope coverage policy.
 * @returns A ticket-scoped expansion function. A replay never reuses another ticket's evidence.
 */
export function goalPlanner(
  catalog: Catalog,
  rules: readonly ConstructiveRule[],
  maxRoles: number,
  maxWork: number,
  interfaces: Pick<
    ConstructiveOptions,
    "requiredInterfaces" | "coverDeclaredInterfaces" | "positiveMemberships"
  > = {},
) {
  const remaining = new WeakMap<object, number>();
  return (ticket: GenerationTicket, delivery: object): GoalExpansion =>
    (genesisTypes) => {
      const available = remaining.get(delivery) ?? maxWork;
      const result = expandConstructiveGoals(ticket.ir, catalog, rules, {
        genesisTypes,
        maxRoles,
        ...interfaces,
        maxWork: available,
      });
      remaining.set(delivery, available - result.work);
      if (result.kind === "Expanded") return result;
      return { kind: "Unresolved", reason: unresolved(result.reason) };
    };
}

/** @param reason - Constructive status with no proof of contradiction.
 * @returns The coordinator status; cancellation is also fenced by the coordinator signal. */
function unresolved(reason: ConstructiveFailure): GenerationUnresolved["reason"] {
  return reason === "BudgetExceeded" || reason === "GenesisDenied" ? reason : "Unsupported";
}

/** Bind the same solver to hosts that can authorize several symbolic proposals and
 * retry them after geometric feedback. A stale attempt retains its delivery debit.
 * @param catalog - Verified installation. @param rules - Trusted program.
 * @param maxRoles - Total role ceiling. @param maxWork - Cumulative delivery visits.
 * @param interfaces - Trusted marker semantics, proof retention and declaration coverage policy.
 * @returns A planner over immutable admitted or host-expanded roots, independent grants and a branch cap.
 * Its per-call fresh scope policy is only for a genuinely ordinary source-free attempt. */
export function goalAlternativesPlanner(
  catalog: Catalog,
  rules: readonly ConstructiveRule[],
  maxRoles: number,
  maxWork: number,
  interfaces: Pick<
    ConstructiveOptions,
    "requiredInterfaces" | "coverDeclaredInterfaces" | "positiveMemberships" | "retainChoices"
  > = {},
) {
  const remaining = new WeakMap<object, number>();
  return (
    ir: GenerationIR,
    delivery: object,
    genesisTypes: readonly string[],
    maxAlternatives: number,
    signal?: AbortSignal,
    sharedWork = maxWork,
    freshScopeAlternative = false,
  ) => {
    const available = Math.min(remaining.get(delivery) ?? maxWork, sharedWork);
    const result = expandConstructiveAlternatives(
      ir,
      catalog,
      rules,
      {
        ...interfaces,
        maxRoles,
        maxWork: available,
        genesisTypes,
        ...(freshScopeAlternative && { freshScopeAlternative }),
        ...(signal && { signal }),
      },
      maxAlternatives,
    );
    remaining.set(delivery, available - result.work);
    return {
      alternatives: result.alternatives,
      attempts: result.attempts,
      work: result.work,
      ...(result.reason && { reason: unresolved(result.reason) }),
    };
  };
}

export type { GeneratedEntity, GenerationEvidence, RuleEffect } from "./inspection";
