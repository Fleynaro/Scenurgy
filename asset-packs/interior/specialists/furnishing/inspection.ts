import type { Constraint, DurableId, GenerationIR, LocalRule, Term } from "@scenurgy/contracts";
import { collectRoles } from "@scenurgy/solver";
import type { AppliedRuleEffect } from "@scenurgy/solver";
import type { WorldView } from "@scenurgy/world";
import type { GeneratedEntity, RuleEffect } from "@scenurgy/generation/planning";
import type { Furnishing } from "./demand";
import type { assignments } from "./semantics";

type Bindings = Readonly<Record<string, DurableId>>;

/** @param view - Committed World cut. @param stock - Verified owners in the floor survey.
 * @param bindings - Winning bindings, including aliases. Cold recovery uses retained role names.
 * @returns The actual provider, pose, construction choices and directed use of each bound entity. */
export function floorEntities(
  view: WorldView,
  stock: readonly Furnishing[],
  bindings?: Bindings,
): GeneratedEntity[] {
  const entries = bindings
    ? Object.entries(bindings)
    : stock.map((item) => [item.role, item.owner] as const);
  const byOwner = new Map(stock.map((item) => [item.owner, item]));
  return entries.map(([role, owner]) => {
    const item = byOwner.get(owner);
    const binding = view.asset(owner);
    if (!binding || !item) throw Error("Missing verified floor owner during inspection");
    const station = item.station && stock.find((r) => r.role === item.station)?.owner;
    const parameters = "parameters" in binding.recipe ? binding.recipe.parameters : undefined;
    const choices = parameters && typeof parameters === "object" ? parameters : undefined;
    const wood = choices && "wood" in choices && typeof choices.wood === "string" && choices.wood;
    const style =
      choices && "style" in choices && typeof choices.style === "string" && choices.style;
    const description = [
      wood && wood + " timber",
      style && style + " construction",
      station && "Assigned to " + station,
    ]
      .filter(Boolean)
      .join(" · ");
    return {
      role,
      owner,
      type: item.type,
      provider: binding.recipe.provider,
      ...(description && { description }),
      detail: {
        frame: binding.frame,
        pose: binding.pose,
        packageDigest: binding.recipe.packageDigest,
        ...(parameters !== undefined && { parameters }),
        ...(station && { station }),
      },
    };
  });
}

/** @param term - Normalized expression. @param names - Bindings in its own program scope.
 * @returns Only the free role identities that this expression actually references. */
function usedRoles(term: Term, names: Readonly<Record<string, string>>) {
  const used = new Set<string>();
  collectRoles(term, used);
  return Object.fromEntries(
    [...used].flatMap((name) => {
      const owner = names[name];
      return owner === undefined ? [] : [[name, owner] as const];
    }),
  );
}

/** @param constraint - Original or replacement effect. @param names - Predicate-local formal identities.
 * @param lexical - Matched variables. @returns A concise grounded predicate for the row. */
function predicate(
  constraint: Constraint,
  names: Readonly<Record<string, string>>,
  lexical: Readonly<Record<string, string>>,
) {
  const expression = constraint.expression;
  if (expression.kind !== "call") return expression.kind;
  const args = expression.args.map((term) => {
    if (term.kind === "role") return [names[term.ref] ?? term.ref, ...term.path].join(".");
    if (term.kind === "variable")
      return [lexical[term.binding] ?? term.binding, ...term.path].join(".");
    if (term.kind === "literal") return JSON.stringify(term.value);
    return term.kind === "call" ? term.op : term.kind;
  });
  return expression.op + "(" + args.join(", ") + ")";
}

/** @param effects - True predicates of the exact F11 logical witness.
 * @param ir - Winning expansion containing checked requirements and request programs. @param installed - Scoped catalog programs.
 * @param bindings - Published role identities. @param newEdges - Direct membership written by this command, empty on reuse.
 * @returns Grounded effects, replacements and direct rule antecedents. */
export function floorRuleEffects(
  effects: readonly AppliedRuleEffect[],
  ir: GenerationIR,
  installed: readonly LocalRule[],
  bindings: Bindings,
  newEdges: ReturnType<typeof assignments>,
): RuleEffect[] {
  const definitions = {
    request: new Map(ir.rules.map((r) => [r.id, r])),
    catalog: new Map(installed.map((r) => [r.id, r])),
  };
  const entries = Object.entries(bindings);
  const overrideIds = new Set<string>(ir.overrides.map(({ id }) => id));
  const requirementIds = new Set<string>(ir.constraints.map(({ id }) => id));
  // The floor projects direct requirements onto directed pairs. Match their exact operation
  // and bound endpoints, so a sibling at the same station never inherits a different root.
  const pairs = ir.constraints.flatMap(({ id, expression, strength }) => {
    if (strength !== "hard" || expression.kind !== "call" || expression.args.length !== 2)
      return [];
    const [first, second] = expression.args;
    if (
      first?.kind !== "role" ||
      first.path.length ||
      second?.kind !== "role" ||
      second.path.length
    )
      return [];
    const from = bindings[first.ref],
      to = bindings[second.ref];
    return newEdges.some(
      (edge) => edge.relation === expression.op && edge.from === from && edge.to === to,
    )
      ? [{ id, via: expression.op, from, to }]
      : [];
  });
  return effects.flatMap(({ origin, support, effective, matchRoles, predicateRoles }) => {
    const rule = definitions[origin].get(support.rule);
    if (!rule) throw Error("Missing verified floor rule during inspection");
    const match = rule.collection;
    const owner = (match.ownerKind === "role" ? matchRoles : support.bindings)[match.owner];
    const member = support.bindings[rule.binding];
    const requirements = pairs
      .filter((pair) => pair.via === match.via && pair.from === owner && pair.to === member)
      .map((pair) => pair.id);
    const condition = rule.guard && usedRoles(rule.guard, matchRoles);
    const referenced = usedRoles(effective.constraint.expression, predicateRoles);
    const participants = new Set([
      owner,
      ...Object.values(support.bindings),
      ...Object.values(condition ?? {}),
      ...Object.values(referenced),
    ]);
    const roles = entries.filter(([, id]) => participants.has(id)).map(([id]) => id);
    const sources = effective.sources;
    const overrides = effective.programScope ? [] : sources.filter((id) => overrideIds.has(id));
    const roots = effective.programScope
      ? []
      : sources.filter((id) => requirementIds.has(id) && !overrideIds.has(id));
    const premises = [...new Set([...requirements, ...roots])].map((id) => ({
      kind: "constraint" as const,
      id,
    }));
    const row = {
      rule: support.rule,
      kind: origin === "request" ? ("local" as const) : ("pack" as const),
      roles,
      ...(premises.length > 0 && { premises }),
      ...(support.antecedents && {
        antecedents: [...new Set(support.antecedents.map((cause) => cause.support.rule))].map(
          (rule) => ({ rule, kind: "pack" as const }),
        ),
      }),
      ...(overrides.length > 0 && { overrides }),
    };
    const detail = {
      effect: support.effect,
      match: { owner, via: match.via, type: match.type, bindings: support.bindings, requirements },
      ...(rule.guard && { guard: rule.guard, guardRoles: condition }),
      ...(support.antecedents && {
        antecedents: support.antecedents.map((cause) => ({
          rule: cause.support.rule,
          effect: cause.support.effect,
          relation: cause.relation,
          owner: cause.owner,
          member: cause.member,
        })),
      }),
    };
    const label = support.effect + " · ";
    const replacement = effective.programScope
      ? "the retained floor exception"
      : sources.join(", ");
    const suppressed = sources.length
      ? [
          {
            ...row,
            suppressed: true,
            description:
              label +
              predicate(support.constraint, matchRoles, support.bindings) +
              " replaced by " +
              replacement,
            detail: { ...detail, original: support.constraint, sources },
          },
        ]
      : [];
    return [
      ...suppressed,
      {
        ...row,
        description:
          label +
          predicate(effective.constraint, predicateRoles, support.bindings) +
          " · " +
          (sources.length ? "replacement from " + replacement : effective.constraint.strength),
        detail: {
          ...detail,
          predicate: effective.constraint,
          roles: referenced,
          ...(sources.length > 0 && { sources }),
        },
      },
    ];
  });
}
