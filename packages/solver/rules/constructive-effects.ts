import { packExpressions, isSlotEndpoint } from "@scenurgy/contracts";
import type {
  Catalog,
  CatalogScope,
  CollectionTerm,
  SlotEndpoint,
  Constraint,
  LocalId,
  RuleEffectSchema,
  Term,
} from "@scenurgy/contracts";
import type {
  ConstructiveRule,
  ConstructiveEndpoint,
  ConstructiveSlot,
} from "./constructive-program";
import { collectRoles } from "./program-roles";

/** One checked effect independent of the assignment chosen later by the agenda. */
export interface Template {
  readonly constraint: Constraint;
  /** An endpoint-specific predicate forces a real choice between multiple authored witnesses. */
  readonly slots: readonly SlotEndpoint[];
}

/** @param rule - Trusted declaration. @param catalog - Exact installed lock.
 * @param scope - Active setting. @param effects - Catalog protections.
 * @param suppliers - Exact ordered supplier parameters admitted in this program.
 * @param visit - Shared cancellation and work budget.
 * @returns Checked expression IR using formal owner, member and slot roles. */
export function templates(
  rule: ConstructiveRule,
  catalog: Catalog,
  scope: CatalogScope,
  effects: readonly RuleEffectSchema[],
  suppliers: ReadonlyMap<SlotEndpoint, ConstructiveSlot>,
  visit: () => void,
): Template[] {
  if (!rule.derive?.length) return [];
  const { match } = rule;
  const formals = {
    ...(match.kind === "role" && { owner: match.type }),
    ...(match.kind === "relation" && { owner: match.ownerType, member: match.memberType }),
    ...Object.fromEntries([...suppliers].map(([ref, slot]) => [ref, slot.type])),
  };
  const decoder = packExpressions(catalog, scope, formals);
  const seen = new Set(["construct"]);
  return rule.derive
    .map((draft) => {
      visit();
      const constraint = decoder.constraint(draft);
      const schema = effects.find((effect) => effect.id === constraint.id);
      if (
        seen.has(constraint.id) ||
        !schema ||
        schema.replaceable !== (constraint.strength === "default") ||
        (schema.strength === "invariant" ? "hard" : schema.strength) !== constraint.strength
      )
        throw new RangeError("Invalid constructive predicate effect");
      seen.add(constraint.id);
      const refs = new Set<string>();
      collectRoles(constraint.expression, refs);
      return { constraint, slots: [...refs].filter(isSlotEndpoint) };
    })
    .sort((a, b) => (a.constraint.id < b.constraint.id ? -1 : 1));
}

/** @param term - Checked expression. @param bound - Current exact branch identities.
 * @param visit - Cumulative work checkpoint for each nested term.
 * @returns A role substitution that never captures a lexical variable, including a collection owner. */
export function instantiate(
  term: Term,
  bound: (endpoint: ConstructiveEndpoint) => LocalId,
  visit: () => void,
): Term {
  /** @param name - A free role checked by packExpressions. @returns Its chosen identity. */
  function reference(name: string) {
    if (name === "owner" || name === "member" || isSlotEndpoint(name)) return bound(name);
    throw new RangeError("Unknown constructive formal");
  }
  /** @param group - Typed membership view. @returns A collection under the concrete role only for a free owner. */
  function collection(group: CollectionTerm) {
    return group.ownerKind === "role" ? { ...group, owner: reference(group.owner) } : group;
  }
  visit();
  switch (term.kind) {
    case "role":
      return { ...term, ref: reference(term.ref) };
    case "collection":
      return collection(term);
    case "quantifier":
      return {
        ...term,
        collection: collection(term.collection),
        predicate: instantiate(term.predicate, bound, visit),
      };
    case "call":
      return { ...term, args: term.args.map((arg) => instantiate(arg, bound, visit)) };
    default:
      return term;
  }
}
