import type { Catalog, Constraint, GenerationIR, Term } from "@scenurgy/contracts";
import type { ServicePolicy } from "../../semantics/services";
import { siteRelations, supportRelation } from "@scenurgy/settlement-pack";
import type { SiteLink } from "@scenurgy/settlement-pack";
import { directRelation, expandLocalRules, ExpressionEvaluator, unknown } from "@scenurgy/solver";
import type { RuleSupport } from "@scenurgy/solver";
import { ensure } from "./survey";
import { rolePaletteAxis } from "./palette";
import { siteFacingOperation } from "./orientation";

/** @param c - Admitted root or grounded rule effect. @returns Mandatory predicate for site realization. */
export function call(c: Constraint) {
  ensure(c.strength === "hard" && c.expression.kind === "call");
  return c.expression;
}
/** Ground local effects only against the complete positive service graph of this fresh batch.
 * @param ir - Constructive closure, including inferred supports. @param catalog - Installed types.
 * @param types - Candidate-specific concrete types. @param services - Exact provisional edges.
 * @param policy - The same use and supplier declarations as the expansion agenda.
 * @param matched - Optional attempt-local sink for effects whose lexical guard succeeded.
 * @returns Positive ground calls. New service edges require a new stratum. Physical predicates remain unknown here. */
export function localEffects(
  ir: GenerationIR,
  catalog: Catalog,
  types: ReadonlyMap<string, string>,
  services: readonly SiteLink[],
  { uses: siteUses, rules: siteRules }: ServicePolicy,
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
  return result.supports.flatMap(({ bindings, constraint }) => {
    const c = call(constraint);
    const declared = siteUses.find((use) => use.operation === c.op);
    if (
      declared ||
      siteRules.some(({ match }) => match.kind === "scope" && match.operation === c.op)
    ) {
      // The logical agenda may have opened new supplier slots before grants were
      // captured. A newly observed match cannot manufacture a fresh role here.
      const term = c.args[0];
      const id =
        term?.kind === "variable" && !term.path.length
          ? bindings[term.binding]
          : term?.kind === "role" && !term.path.length
            ? term.ref
            : undefined;
      const derived = ir.constraints.some(
        ({ strength, expression }) =>
          strength === "hard" &&
          expression.kind === "call" &&
          expression.op === c.op &&
          (declared
            ? expression.args[0]?.kind === "role" && expression.args[0].ref === id
            : expression.args.length === 0),
      );
      if (!declared) {
        ensure(derived);
        return [];
      }
      ensure(id);
      const type = types.get(id);
      // A concrete-only match is safe for an inert interface check. An active
      // service must already have gone through slot expansion and authorization.
      const implicit = ir.entities.some((role) => role.id === id && role.type === declared.type);
      const demandsSupplier = siteRules.some(
        ({ match }) => match.kind === "role" && match.requestedBy === c.op,
      );
      ensure(derived || implicit || !demandsSupplier);
      ensure(type && catalog.isSubtype(type, declared.type), "RejectedAssignment");
      return [];
    }
    ensure(
      rolePaletteAxis(c.op) ||
        [
          "site:finish",
          "site:floors",
          "site:at",
          siteFacingOperation,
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
