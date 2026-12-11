import type { Constraint, GenerationIR, LocalId, Term } from "@scenurgy/contracts";
import { floorPolicy as p } from "@scenurgy/interior-pack";
import { expandLocalRules, ExpressionEvaluator, unknown } from "@scenurgy/solver";

/** A finite vocabulary comes from the installed pack, independently of the role's name. */
const parameters: ReadonlyMap<string, Readonly<Record<string, readonly string[]>>> = new Map(
  Object.entries(p.parameters),
);
const fields: ReadonlyMap<string, string> = new Map([
  [p.wood, "wood"],
  [p.style, "style"],
] as const);

/**
 * @param constraint - Mandatory direct or rule-derived construction requirement.
 * @param type - Authorized target type, known even for an empty collection.
 * @returns One exact named parameter and value, or unsupported syntax or stock.
 */
function choice(constraint: Constraint, type: string) {
  const expr = constraint.expression;
  if (constraint.strength !== "hard" || expr.kind !== "call" || expr.args.length !== 2) return;
  const field = fields.get(expr.op);
  const [target, value] = expr.args;
  if (
    !field ||
    !target ||
    value?.kind !== "literal" ||
    typeof value.value !== "string" ||
    !parameters.get(type)?.[field]?.includes(value.value)
  )
    return;
  return { target, field, value: value.value };
}

/**
 * @param ir - Original immutable request. The logical session will evaluate it again
 * against actual prepared recipes at trial time and at the writer barrier.
 * @param stations - Complete explicit direct relation from the fresh branch only.
 * @param direct - Parameter constraints isolated from placement obligations.
 * @returns Intersected requirements per local identity. Unknown scopes, conflicts
 * and unsupported effects reject the whole proposal before any reference work.
 */
export function stockParameters(
  ir: GenerationIR,
  stations: ReadonlyMap<LocalId, LocalId>,
  direct: readonly Constraint[],
) {
  const types = new Map(ir.entities.map((role) => [role.id, role.type]));
  if (ir.entities.some((role) => !parameters.has(role.type))) return;
  const selected = new Map<LocalId, Record<string, string>>();
  /** @param role - Bound request target. @param item - Validated construction choice.
   * @returns Whether this intersection is still nonempty. No discovery-order precedence. */
  function include(
    role: LocalId,
    item: { readonly field: string; readonly value: string },
  ): boolean {
    const current = selected.get(role) ?? {};
    if (current[item.field] !== undefined && current[item.field] !== item.value) return false;
    current[item.field] = item.value;
    selected.set(role, current);
    return true;
  }
  for (const root of direct) {
    const expr = root.expression;
    const target = expr.kind === "call" && expr.args[0];
    if (!target || target.kind !== "role" || target.path.length) return;
    const item = choice(root, types.get(target.ref) ?? "");
    if (!item) return;
    if (!include(target.ref, item)) return "RejectedAssignment" as const;
  }
  if (!ir.rules.length) return selected;

  // Validate unconditional effects even for a station with no users. Relations
  // derived by the pack (e.g. required access) are not material-set membership.
  for (const rule of ir.rules) {
    const scope = rule.collection;
    if (
      rule.guard ||
      scope.ownerKind !== "role" ||
      types.get(scope.owner) !== p.station ||
      scope.via !== p.assigned ||
      scope.type !== p.member
    )
      return;
    for (const effect of rule.derive) {
      const term: Term | undefined = choice(effect, scope.type)?.target;
      if (term?.kind !== "variable" || term.path.length || term.binding !== rule.binding) return;
    }
  }
  // Fresh roles have a one-to-one identity map before F11. These provisional
  // names cannot escape into committed edges. The common grounder owns binder
  // shadowing, support enumeration and the cumulative expansion budget.
  const ids = new Map<string, LocalId>(ir.entities.map(({ id }) => [id, id]));
  const expanded = expandLocalRules(
    ir.rules,
    {
      roles: Object.fromEntries(ids),
      shapes: ir.shapes,
      read: () => unknown("UnmeasuredStock"),
      members: (owner, via, type) => ({
        members: [...stations].filter(([, station]) => station === owner).map(([member]) => member),
        complete: via === p.assigned && type === p.member,
      }),
    },
    new ExpressionEvaluator(new Map()),
  );
  if (expanded.kind !== "Expanded") return "BudgetExceeded" as const;
  if (expanded.pending.length) return "IncompleteContext" as const;
  for (const support of expanded.supports) {
    const item = choice(support.constraint, p.member);
    if (item?.target.kind !== "variable") return;
    const target = ids.get(support.bindings[item.target.binding] ?? "");
    if (!target) return "IncompleteContext" as const;
    if (!include(target, item)) return "RejectedAssignment" as const;
  }
  return selected;
}
