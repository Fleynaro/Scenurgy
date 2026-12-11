import type { Catalog } from "@scenurgy/contracts";
import type { GenerationUnresolved } from "@scenurgy/generation";
import { expandConstructiveGoals } from "@scenurgy/solver";
import type { ConstructiveRule, ExpandedConstructiveGoals } from "@scenurgy/solver";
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
 * @param requiredInterfaces - Trusted unary requirements that refine role matching before expansion.
 * @returns A ticket-scoped expansion function. A replay never reuses another ticket's evidence.
 */
export function goalPlanner(
  catalog: Catalog,
  rules: readonly ConstructiveRule[],
  maxRoles: number,
  maxWork: number,
  requiredInterfaces?: ReadonlyMap<string, string>,
) {
  const remaining = new WeakMap<object, number>();
  return (ticket: GenerationTicket, delivery: object): GoalExpansion =>
    (genesisTypes) => {
      const available = remaining.get(delivery) ?? maxWork;
      const result = expandConstructiveGoals(ticket.ir, catalog, rules, {
        genesisTypes,
        maxRoles,
        ...(requiredInterfaces && { requiredInterfaces }),
        maxWork: available,
      });
      remaining.set(delivery, available - result.work);
      if (result.kind === "Expanded") return result;
      // Unsupported cycles and ambiguous slot choices are knowledge gaps. Neither
      // establishes that an alternative is impossible or licenses wider authority.
      return {
        kind: "Unresolved",
        reason:
          result.reason === "BudgetExceeded" || result.reason === "GenesisDenied"
            ? result.reason
            : "Unsupported",
      };
    };
}
