import type { Catalog, Constraint, GenerationIR, Term } from "@scenurgy/contracts";
import { siteRelations, siteRules, siteUses, supportRelation } from "@scenurgy/settlement-pack";
import type { SiteLink } from "@scenurgy/settlement-pack";
import { directRelation, expandLocalRules, ExpressionEvaluator, unknown } from "@scenurgy/solver";
import type { RuleSupport } from "@scenurgy/solver";
import { ensure } from "./survey";

/** @param c - Admitted root or grounded rule effect. @returns Mandatory predicate for site realization. */
export function call(c: Constraint) {
  ensure(c.strength === "hard" && c.expression.kind === "call");
  return c.expression;
}
/** Ground local effects only against the complete positive service graph of this fresh batch.
 * @param ir - Constructive closure, including inferred supports. @param catalog - Installed types.
 * @param types - Candidate-specific concrete types. @param services - Exact provisional edges.
 * @param matched - Optional attempt-local sink for effects whose lexical guard succeeded.
 * @returns Positive ground calls. New service edges require a new stratum. Physical predicates remain unknown here. */
export function localEffects(
  ir: GenerationIR,
  catalog: Catalog,
  types: ReadonlyMap<string, string>,
  services: readonly SiteLink[],
  matched?: RuleSupport[],
) {
  if (!ir.rules.length) return [];
  // The chosen branch has a closed assignment relation before placement. Read
  // both collection matches and directed guards from the same exact identities.
  // The verifier still checks the actual service ports, distance, and geometry.
  const assigned = new Map<string, Set<string>>();
  for (const { from, to } of services) {
    const row = assigned.get(from) ?? new Set<string>();
    row.add(to);
    assigned.set(from, row);
  }
  const result = expandLocalRules(
    ir.rules,
    {
      roles: Object.fromEntries(ir.entities.map((e) => [e.id, e.id])),
      shapes: ir.shapes,
      read: () => unknown("NoCommittedProperties"),
      members: (id, via, type) => ({
        complete: via === supportRelation,
        members:
          via === supportRelation
            ? [...(assigned.get(id) ?? [])].filter((member) =>
                catalog.isSubtype(types.get(member) ?? "", type),
              )
            : [],
      }),
    },
    new ExpressionEvaluator(
      new Map([
        [
          supportRelation,
          directRelation(
            (id) => (types.has(id) ? id : undefined),
            (from, to) => assigned.get(from)?.has(to) ?? false,
          ),
        ],
      ]),
    ),
    [],
    { maxRules: 128, maxMatches: 1024, maxEffects: 2048 },
  );
  ensure(result.kind === "Expanded", "BudgetExceeded");
  ensure(result.pending.length === 0, "IncompleteContext");
  // Includes effects that recheck a type guarantee and therefore add no spatial call.
  // The coordinator retains this array only if this exact provider assignment commits.
  matched?.push(...result.supports);
  return result.supports.flatMap(({ bindings, constraint, rule }) => {
    const c = call(constraint);
    const declared = siteUses.find((use) => use.operation === c.op);
    if (declared) {
      // Repeating a type guarantee on the matched member is a real check on the
      // chosen provider. A genuinely new functional demand would have to re-enter
      // constructive search before it could authorize fresh roles.
      const term = c.args[0];
      const match = ir.rules.find((candidate) => candidate.id === rule);
      ensure(
        match &&
          term?.kind === "variable" &&
          !term.path.length &&
          term.binding === match.binding &&
          catalog.isSubtype(match.collection.type, declared.type),
      );
      const id = bindings[term.binding];
      if (
        siteRules.some(
          ({ match: trigger }) => trigger.kind === "role" && trigger.requestedBy === c.op,
        )
      )
        ensure(
          ir.entities.some((role) => role.id === id && role.type === declared.type) ||
            ir.constraints.some(
              ({ expression }) =>
                expression.kind === "call" &&
                expression.op === c.op &&
                expression.args[0]?.kind === "role" &&
                expression.args[0].ref === id,
            ),
        );
      const type = types.get(id ?? "");
      ensure(type && catalog.isSubtype(type, declared.type), "RejectedAssignment");
      return [];
    }
    ensure(
      [
        "site:finish",
        "site:floors",
        "site:at",
        "site:inside",
        ...siteRelations.map((k) => "site:" + k),
      ].includes(c.op),
    );
    return [
      {
        ...c,
        args: c.args.map((term): Term => {
          if (term.kind !== "variable") return term;
          const ref = ir.entities.find((e) => e.id === bindings[term.binding])?.id;
          ensure(ref);
          return { kind: "role", domain: term.domain, path: term.path, owners: term.owners, ref };
        }),
      },
    ];
  });
}
