import type { Catalog, GenerationIR } from "@scenurgy/contracts";
import type { SiteStockRegistry } from "@scenurgy/settlement-pack";
import { siteRoot, supportRelation } from "@scenurgy/settlement-pack";
import { expandConstructiveGoals, replayConstructiveChoices } from "@scenurgy/solver";
import { ProjectionFault } from "./survey";

export const siteLogicalLimit = 100_000;
const maxRoles = 81;

/** @param stock - Exact authenticated stock and rule installation.
 * @returns Identical logical authority for live expansion and the cold proof reader. */
export function siteConstructiveAuthority(stock: SiteStockRegistry) {
  const { rules, uses } = stock.policy;
  const interfaces = {
    requiredInterfaces: new Map(uses.map(({ operation, type }) => [operation, type])),
    coverDeclaredInterfaces: true,
    positiveMemberships: new Set([supportRelation]),
  };
  const genesisTypes = [siteRoot, ...new Set(stock.rows.map((row) => row.type))];
  return {
    rules,
    interfaces,
    genesisTypes,
    maxRoles,
    /** @param ir - Exact original typed roots, not a worker's selected bindings.
     * @param maxWork - Remaining cumulative logical allowance.
     * @param debit - Charge the same proof to the delivery's logical budget.
     * @param choices - Optional exact branch selector, available only in a linked reader edition.
     * @returns One replayable constructive graph, without provider or placement search.
     * If two symbolic bindings compete there is no authenticated exact endpoint
     * witness in this edition. Geometry alternatives for a unique slot remain ordinary. */
    replay(
      ir: GenerationIR,
      catalog: Catalog,
      maxWork: number,
      debit: (units: number) => void,
      choices?: unknown,
    ) {
      const options = { ...interfaces, genesisTypes, maxRoles, maxWork };
      const result =
        choices === undefined
          ? expandConstructiveGoals(ir, catalog, rules, options)
          : replayConstructiveChoices(ir, catalog, rules, options, choices);
      debit(result.work);
      if (result.kind === "Expanded") return result;
      const { reason } = result;
      throw new ProjectionFault(
        reason === "AmbiguousSlot"
          ? "IncompleteContext"
          : reason === "BudgetExceeded" || reason === "GenesisDenied"
            ? reason
            : "Unsupported",
      );
    },
  };
}
