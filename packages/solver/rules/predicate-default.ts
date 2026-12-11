import type { Catalog, GenerationIR, LocalRule } from "@scenurgy/contracts";
import { canonicalJson } from "@scenurgy/contracts";
import { collectRoles } from "./program-roles";
import type { RuleSupport } from "./rules";

/** Host opt-in for exactly one identified, registered boolean predicate default. */
export interface CatalogDefaultAssumption {
  /** Qualified rule identity at this lock and setting. */
  readonly rule: string;
  /** Admitted effect with default strength. */
  readonly effect: string;
}

/** Prepared lexical scope: unrelated request decisions cannot change an assumption's identity. */
export interface SelectedDefault extends CatalogDefaultAssumption {
  /** Role names actually read by the match, guard and nominated predicate. */
  readonly reads: readonly string[];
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
): SelectedDefault | undefined {
  if (selected === undefined) return undefined;
  const definition = catalog.resolve(
    selected.rule,
    "rule",
    ir.context,
    "/catalogRules/defaultAssumption",
  );
  const schema = definition.effects?.find((effect) => effect.id === selected.effect);
  const program = programs.find((rule) => rule.id === selected.rule);
  const effect = program?.derive.find((value) => value.id === selected.effect);
  if (program === undefined || schema?.strength !== "default" || effect?.strength !== "default")
    throw new RangeError("Expected an installed default effect");
  const reads = new Set<string>();
  collectRoles(program.collection, reads);
  if (program.guard !== undefined) collectRoles(program.guard, reads);
  collectRoles(effect.expression, reads);
  return Object.freeze({
    rule: selected.rule,
    effect: selected.effect,
    reads: Object.freeze([...reads].sort()),
  });
}

/**
 * Capture the explanation while the grounded tuple still exists. The finite
 * search may use it only after all compatible assignments have been exhausted.
 * @param support - Independently evaluated, false default on a hard-feasible candidate.
 * @param roles - Immutable caller/formal names that determined this predicate.
 * @param reads - Exact free role names in the nominated grounding.
 * @returns Immutable counterexample scoped to exactly this grounding.
 */
export function rejectedDefault(
  support: RuleSupport,
  roles: Readonly<Record<string, string>>,
  reads: readonly string[],
): DefaultDefeat {
  return Object.freeze({
    rule: support.rule,
    effect: support.effect,
    roles: Object.freeze(
      Object.fromEntries(
        reads.map((name) => {
          const id = roles[name];
          if (typeof id !== "string") throw new Error("Missing grounded default role");
          return [name, id];
        }),
      ),
    ),
    bindings: support.bindings,
  });
}

/** @param failure - One false grounded predicate. @returns Unambiguous identity across branch-local namespaces and aliases. */
export function defaultGroundingKey(failure: DefaultDefeat): string {
  return canonicalJson([failure.rule, failure.effect, failure.roles, failure.bindings]);
}

/** Intersection of *proved false* groundings on all fully checked hard-feasible leaves encountered. */
export class CommonDefaultFailures {
  /** Missing before any fallback; an empty intersection is an irreversible ambiguity for this search. */
  private intersection: Set<string> | undefined;
  /**
   * @param failures - All independently false supports at this leaf; other active predicates are true.
   * @returns The isolated loss if this assignment preserves every other grounding. A leaf with
   * multiple losses still narrows the intersection, but cannot itself become the fallback.
   */
  public record(failures: readonly DefaultDefeat[]): DefaultDefeat | undefined {
    const current = new Map(failures.map((f) => [defaultGroundingKey(f), f]));
    if (this.intersection === undefined) this.intersection = new Set(current.keys());
    else for (const key of this.intersection) if (!current.has(key)) this.intersection.delete(key);
    return current.size === 1 ? current.values().next().value : undefined;
  }
  /** @param witness - Isolated loss of the proposed fallback. @returns Whether every fully checked leaf lost this exact grounding. */
  public proves(witness: DefaultDefeat | undefined): boolean {
    return witness !== undefined && this.intersection?.has(defaultGroundingKey(witness)) === true;
  }
  /** @returns Whether any hard-feasible fallback leaf existed, including a leaf with several losses. */
  public get observed(): boolean {
    return this.intersection !== undefined;
  }
  /** Discard rejection evidence on cancellation. */
  public clear(): void {
    this.intersection = undefined;
  }
}
