import type { Term } from "@scenurgy/contracts";

/** Extract ground calls a hard assertion logically entails. The original expression is
 * always checked by the evaluator. An unknown wrapper or a genuine choice over
 * constructive uses cannot establish any particular prerequisite without a branch.
 * @param root - Admitted hard expression, including the trusted connective discriminator.
 * @param accept - Intern a positively required ground call; return false for other forms.
 * @param activates - Whether a call could affect constructive closure at this installation.
 * @param visit - Cumulative work and cancellation checkpoint.
 * @returns False when unimplemented entailment could otherwise omit a mandatory check. */
export function collectPositiveTerms(
  root: Term,
  accept: (term: Term) => boolean,
  activates: (operation: string) => boolean,
  visit: () => void,
): boolean {
  /** @param term - Current subtree. @param required - Its necessary truth, or undetermined for an opaque/conditional operand. */
  function scan(term: Term, required: boolean | undefined): boolean {
    visit();
    if (term.kind === "quantifier") return scan(term.predicate, undefined);
    if (term.kind !== "call") return true;
    const { connective, args } = term;
    if (connective === undefined) {
      if (required === true && accept(term)) return true;
      if (required !== false && activates(term.op)) return false;
      return args.every((arg) => scan(arg, undefined));
    }
    if (required === undefined) return args.every((arg) => scan(arg, undefined));
    if (connective === "not") {
      const operand = args[0];
      return operand !== undefined && scan(operand, !required);
    }
    // A true conjunction or false disjunction requires the same truth of every
    // operand. Negation changes polarity without making a negative marker a use.
    if ((connective === "and") === required) return args.every((arg) => scan(arg, required));
    // A constant may witness the entire choice. If all other arms are constants of
    // the opposite polarity, the last arm is itself required. Otherwise the evaluator
    // may select any ordinary evidence, but a constructive choice needs joint search.
    const possible: Term[] = [];
    for (const arg of args) {
      visit();
      if (arg.kind === "literal" && typeof arg.value === "boolean") {
        if (arg.value === required) return true;
      } else possible.push(arg);
    }
    return possible.every((arg) => scan(arg, possible.length === 1 ? required : undefined));
  }
  return scan(root, true);
}
