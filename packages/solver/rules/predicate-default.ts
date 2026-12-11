import type { Catalog, GenerationIR, LocalRule } from "@scenurgy/contracts";
import type { RuleSupport } from "./rules";

/** Host opt-in for exactly one identified, registered boolean predicate default. */
export interface CatalogDefaultAssumption {
  /** Qualified rule identity at this lock and setting. */
  readonly rule: string;
  /** Admitted effect with default strength. */
  readonly effect: string;
}

/** Exact grounded assumption that a full finite search proved must be withdrawn for this witness. */
export interface DefaultDefeat extends CatalogDefaultAssumption {
  /** Exact role bindings in the program's namespace for the selected assignment. */
  readonly roles: Readonly<Record<string, string>>;
  /** Lexical member identities of the matched rule, in their independent namespace. */
  readonly bindings: Readonly<Record<string, string>>;
}

/**
 * Select the supported default explicitly. A typo or different effect strength is
 * a configuration error; it must never turn a mandatory effect into a trial.
 * @param selected - Host policy at the pinned lock, absent for legacy semantics.
 * @param catalog - Exact installed catalog.
 * @param ir - Setting and continuity in which the program will run.
 * @param programs - Registered executable rules validated against their effect metadata.
 * @returns Detached predicate selector, or undefined when no policy was requested.
 */
export function selectPredicateDefault(
  selected: CatalogDefaultAssumption | undefined,
  catalog: Catalog,
  ir: GenerationIR,
  programs: readonly LocalRule[],
): CatalogDefaultAssumption | undefined {
  if (selected === undefined) return undefined;
  const definition = catalog.resolve(
    selected.rule,
    "rule",
    ir.context,
    "/catalogRules/defaultAssumption",
  );
  const schema = definition.effects?.find((effect) => effect.id === selected.effect);
  const effect = programs
    .find((rule) => rule.id === selected.rule)
    ?.derive.find((value) => value.id === selected.effect);
  if (schema?.strength !== "default" || effect?.strength !== "default")
    throw new RangeError("Expected an installed default effect");
  return Object.freeze({ rule: selected.rule, effect: selected.effect });
}

/**
 * Capture the explanation while the grounded tuple still exists. The finite
 * search may use it only after all compatible assignments have been exhausted.
 * @param support - Independently evaluated, false default on a hard-feasible candidate.
 * @param roles - Immutable caller/formal names that determined this predicate.
 * @returns Immutable counterexample scoped to exactly this grounding.
 */
export function rejectedDefault(
  support: RuleSupport,
  roles: Readonly<Record<string, string>>,
): DefaultDefeat {
  return Object.freeze({
    rule: support.rule,
    effect: support.effect,
    roles,
    bindings: support.bindings,
  });
}
