import type { LocalRule } from "@scenurgy/contracts";
import type { ScopedCatalogOverlay } from "./catalog-overlay";
import type { Assignment } from "../evaluation/domain";
import type { EvaluationEnvironment, ExpressionEvaluator } from "../evaluation/evaluate";
import type { LocalRuleGrounder } from "./rules";
import { RuleRelationBranch } from "./relation-matches";
import type { RoleCandidates } from "../roles/roles";
import { rejectedDefault } from "./predicate-default";
import type { DefaultDefeat } from "./predicate-default";
import type { Check } from "../solving/search";

/** Hard feasibility and bounded diagnostic work performed in one branch. */
interface RuleCheck {
  /** A sound ground refutation, successful coverage, or unresolved rule evidence. */
  readonly check: Check;
  /** Replacement sources actually considered by the traversal. */
  readonly replaced: number;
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
): RuleCheck {
  let incomplete = false;
  let nonhard = false;
  let activeDefaults = 0;
  let rejection: DefaultDefeat | undefined;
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
            ? catalog.apply(support, assignment)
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
          if (active.constraint.strength !== "hard" && !trial) {
            nonhard = true;
            continue;
          }
          // A replacement is admitted in the request namespace. A colliding
          // formal name must never capture a director's explicit role reference.
          const value = evaluator.evaluateBound(
            active.constraint.expression,
            active.sources.length === 0 ? instance : env,
            lexical,
          );
          if (trial) {
            // False is a counterexample to this assumption only. The branch's
            // mandatory checks still run, and a sibling may satisfy the default.
            activeDefaults++;
            if (value.kind !== "known" || typeof value.value !== "boolean") incomplete = true;
            else if (!value.value) rejection = rejectedDefault(support, instance.roles);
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
  if (overrideExhausted) return { check: { kind: "unknown", reason: "OverrideBudget" }, replaced };
  if (nonhard) return { check: { kind: "unknown", reason: "PolicyIntegrationPending" }, replaced };
  if (incomplete) return { check: { kind: "unknown", reason: "ConditionalRule" }, replaced };
  // Multiple active defaults may be kept together. Defeating one among several
  // requires an explicit precedence policy: a count or iteration order cannot decide it.
  if (rejection !== undefined && activeDefaults !== 1)
    return { check: { kind: "unknown", reason: "InteractingDefaultAssumptions" }, replaced };
  return {
    check:
      rejection === undefined
        ? { kind: "satisfied" }
        : { kind: "satisfied", defaultFailure: rejection },
    replaced,
  };
}
