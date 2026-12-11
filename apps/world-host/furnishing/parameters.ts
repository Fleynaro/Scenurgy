import type { Catalog, Constraint, GenerationIR, LocalId } from "@scenurgy/contracts";
import { floorPolicy as p, joineryStockParameters } from "@scenurgy/interior-pack";
import { expandLocalRules, ExpressionEvaluator, unknown } from "@scenurgy/solver";
import type { FloorCatalog } from "./catalog";
import type { FurnishingOffer, FurnishingPlan } from "./demand";

const fields: ReadonlyMap<string, string> = new Map([
  [p.wood, "wood"],
  [p.style, "style"],
]);

/** @param constraint - Mandatory construction requirement.
 * @returns Its semantic target and exact parameter, if this policy understands the clause. */
function choice(constraint: Constraint) {
  const expr = constraint.expression;
  if (constraint.strength !== "hard" || expr.kind !== "call" || expr.args.length !== 2) return;
  const field = fields.get(expr.op);
  const [target, value] = expr.args;
  if (!field || !target || value?.kind !== "literal" || typeof value.value !== "string") return;
  return { target, field, value: value.value };
}

/** A parameter intersection is local to a provider and output of one role. A provider can
 * share a semantic output with another implementation without accepting its input schema. */
interface ConstructionChoice {
  readonly role: LocalId;
  readonly type: string;
  readonly fields: Readonly<Record<string, readonly string[]>> | undefined;
  readonly params: Record<string, string>;
  failure?: "Unsupported" | "RejectedAssignment";
}

/** @param candidate - Per-role and per-concrete-type case. @param field - Pack parameter name.
 * @param value - Desired stock value. Contradictory intersections invalidate only this case. */
function requireValue(candidate: ConstructionChoice, field: string, value: string): void {
  if (!candidate.fields?.[field]?.includes(value)) candidate.failure = "Unsupported";
  else if (candidate.params[field] !== undefined && candidate.params[field] !== value)
    candidate.failure = "RejectedAssignment";
  else candidate.params[field] = value;
}

/** @param row - Local role, exact provider and its concrete output.
 * @returns An attempt-local case key. None of the identifiers permit the separator. */
function caseKey(row: FurnishingOffer): string {
  return row.role + "/" + row.provider + "/" + row.type;
}

/**
 * @param ir - Admitted roles, roots and local rules. Actual recipe parameters are rechecked at F11.
 * @param stations - Complete explicit or derived assignment relation in this fresh branch.
 * @param direct - Direct stock requirements isolated from spatial and functional relations.
 * @param metadata - Exact type hierarchy of this attempt.
 * @param edition - Scoped functional endpoint interfaces in this catalog edition.
 * @param domains - All authorized outputs, independently of whether they accept finish overrides.
 * @returns Offer domains restricted by applicable parameter intersections. A new provider does
 * not need a joinery parameter schema to answer a role that asks only for its functional interface.
 */
export function stockParameters(
  ir: GenerationIR,
  stations: ReadonlyMap<LocalId, LocalId>,
  direct: readonly Constraint[],
  metadata: Catalog,
  edition: FloorCatalog,
  domains: readonly (readonly FurnishingOffer[])[],
): FurnishingPlan | "Unsupported" | "RejectedAssignment" | "BudgetExceeded" | "IncompleteContext" {
  if (!direct.length && !ir.rules.length) return { domains };
  const cases = new Map<string, ConstructionChoice>();
  for (const rows of domains) {
    for (const row of rows) {
      const fields = joineryStockParameters.find(
        (entry) => entry.provider === row.provider && entry.type === row.type,
      )?.fields;
      cases.set(caseKey(row), { role: row.role, type: row.type, fields, params: {} });
    }
  }
  for (const root of direct) {
    const item = choice(root);
    if (!item || item.target.kind !== "role" || item.target.path.length) return "Unsupported";
    for (const candidate of cases.values())
      if (candidate.role === item.target.ref) requireValue(candidate, item.field, item.value);
  }
  for (const rule of ir.rules) {
    const scope = rule.collection;
    if (
      rule.guard ||
      scope.ownerKind !== "role" ||
      scope.via !== p.assigned ||
      !metadata.isSubtype(scope.type, edition.member) ||
      ![...cases.values()].some(
        (row) => row.role === scope.owner && metadata.isSubtype(row.type, edition.station),
      )
    )
      return "Unsupported";
    // Validate even vacuous collections. An unknown stock value does not become an
    // authorized rule just because the caller did not assign this station any users.
    for (const effect of rule.derive) {
      const item = choice(effect);
      if (
        !item ||
        item.target.kind !== "variable" ||
        item.target.path.length ||
        item.target.binding !== rule.binding ||
        !joineryStockParameters.some(
          ({ type, fields }) =>
            metadata.isSubtype(type, scope.type) && fields[item.field]?.includes(item.value),
        )
      )
        return "Unsupported";
    }
  }
  // These admitted local rules have no guard and write only their bound member's parameters.
  // Thus cases can be grounded independently, without fabricating simultaneous sibling
  // identities or visiting the product. Each case retains the selected provider's own schema.
  const expanded = expandLocalRules(
    ir.rules,
    {
      roles: Object.fromEntries(ir.entities.map(({ id }) => [id, id])),
      shapes: ir.shapes,
      read: () => unknown("UnmeasuredStock"),
      members: (owner, via, type) => ({
        members: [...cases]
          .filter(
            ([, row]) => stations.get(row.role) === owner && metadata.isSubtype(row.type, type),
          )
          .map(([key]) => key),
        complete: via === p.assigned,
      }),
    },
    new ExpressionEvaluator(new Map()),
  );
  if (expanded.kind !== "Expanded") return "BudgetExceeded";
  if (expanded.pending.length) return "IncompleteContext";
  for (const support of expanded.supports) {
    const item = choice(support.constraint);
    if (!item || item.target.kind !== "variable") return "Unsupported";
    const candidate = cases.get(support.bindings[item.target.binding] ?? "");
    if (!candidate) return "IncompleteContext";
    requireValue(candidate, item.field, item.value);
  }
  const selected: FurnishingOffer[][] = [];
  for (const rows of domains) {
    let gap = false;
    const usable: FurnishingOffer[] = [];
    for (const row of rows) {
      const candidate = cases.get(caseKey(row));
      if (!candidate) throw new Error("Missing stock case");
      if (candidate.failure === "Unsupported") gap = true;
      if (!candidate.failure) usable.push({ ...row, params: candidate.params });
    }
    if (!usable.length) return gap ? "Unsupported" : "RejectedAssignment";
    selected.push(usable);
  }
  return { domains: selected };
}
