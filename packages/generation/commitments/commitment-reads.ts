import type { Term } from "@scenurgy/contracts";
import type { CommitmentKey } from "./commitment";

/**
 * Derive the role reads that must be represented even if a provider forgets
 * to report them. Calls in the logical evaluator resolve all arguments before
 * invoking the operation. Quantified predicates may never run for an empty
 * collection, so their active reads belong to the joined verifier's report.
 *
 * @param term - Admitted bounded expression from one mandatory root.
 * @returns Stable keys of the unconditionally addressed roles.
 */
export function directRoleReads(term: Term): readonly CommitmentKey[] {
  const roles = new Set<CommitmentKey>();
  const queue = [term];
  for (const node of queue) {
    switch (node.kind) {
      case "role":
        roles.add(`role:${node.ref}`);
        break;
      case "collection":
        if (node.ownerKind === "role") roles.add(`role:${node.owner}`);
        break;
      case "quantifier":
        queue.push(node.collection);
        break;
      case "call":
        for (const argument of node.args) queue.push(argument);
        break;
      case "literal":
      case "quantity":
      case "variable":
      case "shape":
      case "metric":
        break;
    }
  }
  return [...roles].sort();
}
