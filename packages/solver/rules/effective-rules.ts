import type { LocalRule } from "@scenurgy/contracts";
import type { ScopedCatalogOverlay } from "./catalog-overlay";
import type { Assignment } from "../evaluation/domain";
import type { EvaluationEnvironment, ExpressionEvaluator } from "../evaluation/evaluate";
import type { LocalRuleGrounder } from "./rules";
import type { Check } from "../solving/search";

/** Hard feasibility and bounded diagnostic work performed in one branch. */
interface RuleCheck {
  /** A sound ground refutation, successful coverage, or unresolved rule evidence. */
  readonly check: Check;
  /** Replacement sources actually considered by the traversal. */
  readonly replaced: number;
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
 * @returns Typed feasibility check and replacement accounting.
 */
export function evaluateRuleBranch(
  request: readonly LocalRule[],
  catalog: ScopedCatalogOverlay,
  assignment: Assignment,
  env: EvaluationEnvironment,
  evaluator: ExpressionEvaluator,
  grounder: LocalRuleGrounder,
): RuleCheck {
  let incomplete = false;
  let nonhard = false;
  let overrideExhausted = false;
  let replaced = 0;
  for (const [origin, rules] of [
    ["request", request],
    ["catalog", catalog.rules],
  ] as const) {
    // A request-local label never receives catalog exceptions. These passes
    // share one budget but each has its own rule and effect identities.
    if (rules.length === 0) continue;
    const expansion = grounder.expand(rules, env, evaluator);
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
        if (active.constraint.strength !== "hard") {
          nonhard = true;
          continue;
        }
        const value = evaluator.evaluateBound(active.constraint.expression, env, lexical);
        if (value.kind !== "known" || typeof value.value !== "boolean") {
          incomplete = true;
          continue;
        }
        if (!value.value) {
          const effect =
            (origin === "catalog" ? "catalog/" : "") + support.rule + "/" + support.effect;
          const source =
            active.sources.length === 0 ? effect : effect + "@" + active.sources.join("+");
          return { check: { kind: "refuted", reason: "PredicateFalse", source }, replaced };
        }
      }
    }
  }
  if (overrideExhausted) return { check: { kind: "unknown", reason: "OverrideBudget" }, replaced };
  if (nonhard) return { check: { kind: "unknown", reason: "PolicyIntegrationPending" }, replaced };
  return {
    check: incomplete ? { kind: "unknown", reason: "ConditionalRule" } : { kind: "satisfied" },
    replaced,
  };
}
