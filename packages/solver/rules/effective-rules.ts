import type { LocalRule } from "@scenurgy/contracts";
import type { EffectiveRuleSupport, ScopedCatalogOverlay } from "./catalog-overlay";
import type { Assignment } from "../evaluation/domain";
import type { EvaluationEnvironment, ExpressionEvaluator } from "../evaluation/evaluate";
import type { LocalRuleGrounder, RuleSupport } from "./rules";
import { RuleRelationBranch } from "./relation-matches";
import type { RoleCandidates } from "../roles/roles";
import { rejectedDefault } from "./predicate-default";
import type { DefaultDefeat } from "./predicate-default";
import type { Check } from "../solving/search";
import type { PreferenceMeasurement } from "../solving/objective";

/** Hard feasibility and bounded diagnostic work performed in one branch. */
interface RuleCheck {
  /** A sound ground refutation, successful coverage, or unresolved rule evidence. */
  readonly check: Check;
  /** Replacement sources actually considered by the traversal. */
  readonly replaced: number;
}

/** A matched predicate actually measured true. Replacements keep both their own sources
 * and the original grounded support. The two namespaces can use the same role names. */
export interface AppliedRuleEffect {
  readonly origin: "catalog" | "request";
  readonly support: RuleSupport;
  readonly effective: EffectiveRuleSupport;
  readonly matchRoles: Readonly<Record<string, string>>;
  readonly predicateRoles: Readonly<Record<string, string>>;
}

/**
 * Yield one rule at a time when dependencies exist, without allocating the entire
 * schedule per rejected branch. Flat rules keep their original batched work caps.
 * @param request - Already admitted local rules.
 * @param catalog - Validated projection with optional precomputed strata.
 * @returns Positive rule groups in deterministic execution order.
 */
function* groups(
  request: readonly LocalRule[],
  catalog: ScopedCatalogOverlay,
): Generator<readonly ["catalog" | "request", readonly LocalRule[]]> {
  if (catalog.relations === undefined) {
    yield ["request", request];
    yield ["catalog", catalog.rules];
  } else {
    for (const rule of catalog.relations.ordered) yield ["catalog", [rule]];
    for (const rule of request) yield ["request", [rule]];
  }
}

/**
 * Rebuild and check the branch's effective effect set. Original supports stay
 * in immutable grounder output. Only a current matched catalog scope may
 * select its replacement. Other independent hard checks can still refute a
 * branch after one of its effects ran out of evidence.
 * @param request - Request-local rules in their independent namespace.
 * @param catalog - Pinned rule program and bounded scoped exception index.
 * @param assignment - Complete role bindings for this branch.
 * @param env - Fixed read environment in the joined provisional state.
 * @param evaluator - Shared cumulative expression evaluator.
 * @param grounder - Shared cumulative rule budget and fresh branch-local grounder.
 * @param candidates - Candidate records used to match registered pack role types.
 * @param evidence - Optional attempt-local buffer. Only the returned witness may expose its buffer.
 * @param scores - Optional per-assignment preference evidence, retained only for a feasible leaf.
 * @returns Typed feasibility check and replacement accounting.
 */
export function evaluateRuleBranch(
  request: readonly LocalRule[],
  catalog: ScopedCatalogOverlay,
  assignment: Assignment,
  env: EvaluationEnvironment,
  evaluator: ExpressionEvaluator,
  grounder: LocalRuleGrounder,
  candidates: RoleCandidates,
  evidence?: AppliedRuleEffect[],
  scores?: PreferenceMeasurement[],
): RuleCheck {
  let incomplete = false;
  let nonhard = false;
  const rejections: DefaultDefeat[] = [];
  let overrideExhausted = false;
  let replaced = 0;
  // The flat program retains its existing batch behavior. A relation program is
  // rebuilt in a fresh branch index every time, including on backtracking.
  const plan = catalog.relations;
  const branch =
    plan === undefined ? undefined : new RuleRelationBranch(plan, env, evaluator, grounder);
  for (const [origin, rules] of groups(request, catalog)) {
    // A request-local label never receives catalog exceptions. These passes
    // share one budget but each has its own rule and effect identities.
    const first = rules[0];
    if (first === undefined) continue;
    const instances =
      origin === "catalog" && catalog.programRoles !== undefined
        ? catalog.programRoles.instances(first, env, candidates)
        : [env];
    for (const instance of instances) {
      if (instance === undefined)
        return { check: { kind: "unknown", reason: "ProgramRoleBudget" }, replaced };
      const expansion =
        branch === undefined
          ? grounder.expand(rules, env, evaluator)
          : branch.expand(first, origin, instance);
      if (expansion.kind !== "Expanded")
        return { check: { kind: "unknown", reason: expansion.reason }, replaced };
      if (expansion.pending.length !== 0) incomplete = true;
      for (const support of expansion.supports) {
        const effective =
          origin === "catalog"
            ? catalog.apply(support, assignment, instance.roles)
            : [{ constraint: support.constraint, sources: [] }];
        if (effective === undefined) {
          // An unchecked exception must not fall back to its original effect.
          // Other retained requirements remain available for sound checks.
          overrideExhausted = true;
          continue;
        }
        const lexical = new Map(Object.entries(support.bindings));
        for (const active of effective) {
          replaced += active.sources.length;
          const trial =
            origin === "catalog" &&
            active.sources.length === 0 &&
            active.constraint.strength === "default" &&
            catalog.defaultAssumption?.rule === support.rule &&
            catalog.defaultAssumption.effect === support.effect;
          // A registered soft effect ranks an already feasible assignment. Predicate
          // uncertainty remains an unmeasured score. It cannot refute a candidate.
          if (
            scores &&
            origin === "catalog" &&
            active.sources.length === 0 &&
            active.constraint.strength === "soft"
          ) {
            const { tier, weight, expression } = active.constraint;
            if (tier === undefined || weight === undefined)
              throw new RangeError("Missing registered preference metadata");
            const value = evaluator.evaluateBound(expression, instance, lexical);
            scores.push({
              id: support.key,
              tier,
              weight,
              ...(value.kind === "known" &&
                typeof value.value === "boolean" && { satisfaction: value.value ? 1 : 0 }),
            });
            continue;
          }
          if (active.constraint.strength !== "hard" && !trial) {
            nonhard = true;
            continue;
          }
          // A replacement is admitted in the request namespace. A colliding
          // formal name must never capture a director's explicit role reference.
          const scope = active.sources.length === 0 || active.programScope ? instance : env;
          const value = evaluator.evaluateBound(active.constraint.expression, scope, lexical);
          if (evidence && value.kind === "known" && value.value === true)
            evidence.push({
              origin,
              support,
              effective: active,
              matchRoles: instance.roles,
              predicateRoles: scope.roles,
            });
          if (trial) {
            // False is a counterexample to this assumption only. The branch's
            // mandatory checks still run, and a sibling may satisfy the default.
            if (value.kind !== "known" || typeof value.value !== "boolean") incomplete = true;
            else if (!value.value)
              rejections.push(
                rejectedDefault(support, instance.roles, catalog.defaultAssumption.reads),
              );
            continue;
          }
          if (value.kind !== "known" || typeof value.value !== "boolean") {
            incomplete = true;
            continue;
          }
          if (!value.value) {
            const effect =
              (origin === "catalog" ? "catalog/" : "") + support.rule + "/" + support.effect;
            const local =
              active.sources.length === 0 ? effect : effect + "@" + active.sources.join("+");
            // One antecedent is enough to explain this implication. Keep the full
            // DAG on the immutable support; don't flatten arbitrary trees into a
            // diagnostic string (or leak subject IDs to aggregate telemetry).
            const parent = support.antecedents?.[0]?.support;
            const source =
              parent === undefined
                ? local
                : local + " <- catalog/" + parent.rule + "/" + parent.effect;
            return { check: { kind: "refuted", reason: "PredicateFalse", source }, replaced };
          }
        }
      }
    }
  }
  // Mixed effects already have concrete role references in the expanded IR. Include
  // them in the same complete-leaf trial as every matched relational default.
  for (const goal of catalog.goalDefaults) {
    const replacements = catalog.replacements(goal, assignment);
    if (!replacements) {
      overrideExhausted = true;
      continue;
    }
    replaced += replacements.length;
    for (const constraint of replacements.length ? replacements : [goal.constraint]) {
      if (replacements.length && constraint.strength !== "hard") {
        nonhard = true;
        continue;
      }
      const value = evaluator.evaluate(constraint.expression, env);
      if (value.kind !== "known" || typeof value.value !== "boolean") incomplete = true;
      else if (!value.value) {
        if (replacements.length)
          return {
            check: { kind: "refuted", reason: "PredicateFalse", source: constraint.id },
            replaced,
          };
        rejections.push({
          rule: goal.rule,
          effect: goal.effect,
          roles: Object.fromEntries(
            goal.reads.map((role) => {
              const bound = env.roles[role];
              if (bound === undefined) throw new Error("Missing grounded goal identity");
              return [role, bound];
            }),
          ),
          bindings: {},
        });
      }
    }
  }
  if (overrideExhausted) return { check: { kind: "unknown", reason: "OverrideBudget" }, replaced };
  if (nonhard) return { check: { kind: "unknown", reason: "PolicyIntegrationPending" }, replaced };
  if (incomplete) return { check: { kind: "unknown", reason: "ConditionalRule" }, replaced };
  // A false observation is local to this assignment. Only the finite search
  // can certify a common loss across the entire closed feasible domain.
  return {
    check:
      rejections.length === 0
        ? { kind: "satisfied" }
        : { kind: "satisfied", defaultFailures: rejections },
    replaced,
  };
}
