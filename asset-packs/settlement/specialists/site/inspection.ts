import { canonicalJson } from "@scenurgy/contracts";
import type { Term } from "@scenurgy/contracts";
import { observeRiverSpans, supportRelation } from "@scenurgy/settlement-pack";
import type { ExpandedConstructiveGoals, RuleSupport } from "@scenurgy/solver";
import type { AssetBinding, RelationRecord } from "@scenurgy/world";
import type {
  GeneratedEntity,
  GenerationEvidence,
  RuleEffect,
} from "@scenurgy/generation/planning";
import type { SiteRecord } from "./generation";

/** Ephemeral evidence from one logical inventory and one physical provider assignment. */
export interface SiteBranchEvidence {
  readonly expanded: ExpandedConstructiveGoals;
  readonly matched: readonly RuleSupport[];
}

/** @param term - Operand of an accepted site effect. @param bindings - Its exact lexical match.
 * @returns The applied operand for display. Unprojected IR retains its complete structure. */
function operand(term: Term, bindings: Readonly<Record<string, string>>) {
  if (term.kind === "literal") return term.value;
  if (term.kind === "role") return term.ref;
  if (term.kind === "variable") {
    const member = bindings[term.binding];
    if (member === undefined) throw Error("Missing site effect operand");
    return member;
  }
  if (term.kind === "shape") return term.shape;
  return canonicalJson(term);
}

/** @param branch - Checked, committed assignment. @returns Only successful guard/effect pairs,
 * including type checks which need no second spatial obligation. The premise IDs join to the
 * constructive graph and distinguish an authored service edge from an inferred assignment. */
function localDecisions({ expanded, matched }: SiteBranchEvidence): RuleEffect[] {
  if (!matched.length) return [];
  const rules = new Map(expanded.ir.rules.map((rule) => [rule.id, rule]));
  const premises = new Map<string, string[]>();
  for (const { id, expression } of expanded.ir.constraints) {
    if (expression.kind !== "call" || expression.op !== supportRelation) continue;
    const [from, to] = expression.args;
    if (from?.kind !== "role" || to?.kind !== "role") continue;
    const key = from.ref + "/" + to.ref;
    const ids = premises.get(key) ?? [];
    ids.push(id);
    premises.set(key, ids);
  }
  return matched.map(({ rule, effect, bindings, constraint }) => {
    const declaration = rules.get(rule);
    const member = declaration && bindings[declaration.binding];
    const call = constraint.expression;
    if (!declaration || !member || call.kind !== "call") throw Error("Missing local site match");
    const owner = declaration.collection.owner;
    const guard = declaration.guard;
    // A true direct guard may read a second service edge, e.g. two venues sharing one lamp.
    // Its ordered, bound operands identify that separate premise of this successful match.
    const guardEndpoints =
      guard?.kind === "call" && guard.op === supportRelation
        ? guard.args.map((term) => String(operand(term, bindings)))
        : [];
    const edgePremises = [
      ...new Set([
        ...(premises.get(owner + "/" + member) ?? []),
        ...(guardEndpoints.length ? (premises.get(guardEndpoints.join("/")) ?? []) : []),
      ]),
    ];
    const args = call.args.map((term) => operand(term, bindings));
    return {
      kind: "local",
      rule,
      roles: [
        ...new Set([
          owner,
          member,
          ...guardEndpoints,
          ...call.args.flatMap((t) => (t.kind === "role" ? [t.ref] : [])),
        ]),
      ],
      description: effect + " · " + call.op + "(" + args.join(", ") + ")",
      premises: edgePremises.map((id) => ({ kind: "constraint", id })),
      detail: {
        effect,
        bindings,
        membership: { from: owner, relation: declaration.collection.via, to: member },
        premises: edgePremises,
        ...(declaration.guard && { guard: declaration.guard }),
        constraint,
        arguments: args,
      },
    };
  });
}

/** @param data - Checked surface recipe and accepted service graph. @param bindings - Verified
 * World assets with their real owners and transforms. @param branch - Present only on the live
 * post-commit path. @returns Read-only inspection data, independent of the checkpoint format. */
export function inspectSite(
  data: SiteRecord,
  bindings: readonly AssetBinding[],
  branch?: SiteBranchEvidence,
): GenerationEvidence {
  const { plan, request, decisions, edges } = data;
  const places = new Map(plan.placed.map((piece) => [piece.id, piece]));
  const choices = new Map(decisions.map((choice) => [choice.id, choice]));
  const groups = new Map(
    request.populations?.flatMap((g) => g.ids.map((id) => [id, g.role] as const)),
  );
  const services = new Map<string, RelationRecord[]>();
  for (const edge of edges) {
    for (const owner of [edge.from, edge.to]) {
      const row = services.get(owner) ?? [];
      row.push(edge);
      services.set(owner, row);
    }
  }
  const entities = bindings.map((binding): GeneratedEntity => {
    const role = binding.owner.slice(5),
      type = binding.recipe.outputType,
      placement = places.get(role);
    if (!type) throw Error("Missing site binding type");
    const identity = { role, owner: binding.owner, type, provider: binding.recipe.provider };
    const physical = {
      frame: binding.frame,
      pose: binding.pose,
      recipeDigest: binding.recipe.digest,
    };
    if (!placement) {
      let river = 0,
        lake = 0;
      const spans = observeRiverSpans(request, plan);
      const features = (request.features ?? []).map((feature) => {
        const cells =
          feature.kind === "river"
            ? plan.rivers[river++]?.length
            : feature.kind === "lake"
              ? plan.lakes[lake++]?.length
              : plan.patches?.find((p) => p.id === feature.id)?.cells.length;
        const { allowedCells, ...description } = feature;
        const span = spans?.get(feature.id);
        return {
          ...description,
          ...(cells !== undefined && { cells }),
          ...(allowedCells && { regionCells: allowedCells.length }),
          ...(span && { span }),
        };
      });
      const side = String(plan.size);
      return {
        ...identity,
        description: `${side} × ${side} cells at ${String(plan.cellSize)} m · ${String(plan.rivers.length)} rivers · ${String(plan.lakes.length)} lakes`,
        detail: {
          ...physical,
          features,
          ...(request.crossings && {
            crossings: request.crossings.map(({ id, river, allowedCells }) => {
              const span = spans?.get(id);
              if (!span) throw Error("Missing measured named crossing");
              return { id, river, regionCells: allowedCells.length, span };
            }),
          }),
          populations: request.populations ?? [],
          style: plan.style,
        },
      };
    }
    const decision = choices.get(role),
      relations = services.get(binding.owner) ?? [],
      featureLinks = (request.featureLinks ?? []).filter((l) => l.role === role),
      group = groups.get(role);
    if (!decision) throw Error("Missing site role decision");
    const summary = [
      `cell (${placement.at.join(", ")})`,
      placement.floors === 1 ? "1 storey" : `${String(placement.floors)} storeys`,
      ...relations.map((r) =>
        r.from === binding.owner ? `served by ${r.to.slice(5)}` : `serves ${r.from.slice(5)}`,
      ),
      ...featureLinks.map((l) => l.kind + " " + l.feature),
    ];
    return {
      ...identity,
      ...(group && { group }),
      description: summary.join(" · "),
      detail: {
        ...physical,
        requested: decision.requested,
        uses: decision.uses,
        cell: placement.at,
        storeys: placement.floors,
        style: placement.style,
        relations,
        featureLinks,
      },
    };
  });
  // Nested goal data is immutable. Detach the envelope because the solver keys its proof
  // capability by object identity; an inspection observer only needs the public facts.
  if (branch)
    return { expanded: { ...branch.expanded }, effects: localDecisions(branch), entities };
  // Historical records retain positive supports for roles. No record of local rule matches
  // survives there; a finish, an eligible provider or a membership edge alone proves none.
  const effects = decisions.flatMap((decision) =>
    decision.supports.map(
      (support): RuleEffect => ({
        rule: support.rule,
        kind: "pack",
        roles: [decision.id],
        description:
          decision.id +
          " · " +
          decision.requested +
          " · supported by " +
          [support.source, ...(support.via ? [support.via] : []), ...(support.also ?? [])].join(
            ", ",
          ),
        detail: support,
      }),
    ),
  );
  return { partial: true, effects, entities };
}
