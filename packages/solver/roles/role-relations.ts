import type { Constraint, Term } from "@scenurgy/contracts";
import { distinct, equality } from "../evaluation/evaluate";
import type { OperationEvaluator } from "../evaluation/evaluate";
import type { DomainRelation } from "../solving/propagate";

/**
 * Compile mandatory identity relations whose evaluator has exactly the same
 * semantics as the finite propagator. A catalog alias may use the same
 * implementation, while an equally named extension may implement a different
 * predicate. The trusted implementation is the evidence for narrowing.
 *
 * @param constraint - Admitted constraint to inspect.
 * @param id - Search proof ID mapped back to the admitted constraint.
 * @param operations - Same captured registry used to evaluate leaf predicates.
 * @returns A finite relation, or undefined when the expression must remain check-only.
 */
export function lowerRoleRelation(
  constraint: Constraint,
  id: string,
  operations: ReadonlyMap<string, OperationEvaluator>,
): DomainRelation | undefined {
  const { expression } = constraint;
  if (constraint.strength !== "hard" || expression.kind !== "call" || expression.args.length !== 2)
    return undefined;
  const [left, right] = expression.args;
  // Property paths are adapter reads. Replacing one with its owning role would
  // incorrectly eliminate two distinct entities that share a property value.
  if (!isIdentity(left) || !isIdentity(right)) return undefined;
  const operation = operations.get(expression.op);
  if (operation === equality) return { id, kind: "equal", left: left.ref, right: right.ref };
  if (operation === distinct) return { id, kind: "distinct", left: left.ref, right: right.ref };
  return undefined;
}

/**
 * @param term - A normalized call operand.
 * @returns Whether it reads the solver-owned identity directly, with no lexical binder or property adapter.
 */
function isIdentity(term: Term | undefined): term is Extract<Term, { kind: "role" }> {
  return term?.kind === "role" && term.domain.kind === "entity" && term.path.length === 0;
}
