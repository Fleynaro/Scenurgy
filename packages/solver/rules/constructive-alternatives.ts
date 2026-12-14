import { freezeData, type Catalog, type GenerationIR } from "@scenurgy/contracts";
import { expandConstructiveBranch } from "./constructive-goals";
import type {
  ConstructiveExpansion,
  ConstructiveFailure,
  ConstructiveOptions,
  ExpandedConstructiveGoals,
} from "./constructive-goals";
import type { ConstructiveRule } from "./constructive-program";

/** The admitted agenda's exact slot key, radix and digit in encounter order. */
export type ConstructiveChoice = readonly [key: string, count: number, chosen: number];

const selected = new WeakMap<ExpandedConstructiveGoals, readonly ConstructiveChoice[]>();
const maxChoices = 128;

/** @param branch - Trusted live agenda result.
 * @returns The immutable symbolic selection only for opt-in hosts, not its expanded IR. */
export const retainedConstructiveChoices = (branch: ExpandedConstructiveGoals) =>
  selected.get(branch);

/** @param ir - Authenticated original typed roots. @param catalog - Exact pinned type lattice.
 * @param rules - Installed positive program. @param options - Same bounded authority as live.
 * @param choices - Untrusted claimed decisions from a retained witness.
 * @returns One independently derived branch, never a search or an externally supplied graph.
 * A new key or radix, omitted choice, or unconsumed suffix is not an implicit fallback. */
export function replayConstructiveChoices(
  ir: GenerationIR,
  catalog: Catalog,
  rules: readonly ConstructiveRule[],
  options: ConstructiveOptions,
  choices: unknown,
): ConstructiveExpansion {
  if (!Array.isArray(choices) || choices.length > maxChoices)
    return { kind: "Unresolved", reason: "UnsupportedExpression", work: 0 };
  let next = 0;
  // Retained choices predate the ordinary dormant-slot alternative. Even
  // an erroneous host option cannot change the radices of this proof ABI.
  const branch = expandConstructiveBranch(
    ir,
    catalog,
    rules,
    { ...options, freshScopeAlternative: false },
    (key, count) => {
      const digit: unknown = choices[next++];
      if (!Array.isArray(digit) || digit.length !== 3 || digit[0] !== key || digit[1] !== count)
        return -1;
      const index: unknown = digit[2];
      return typeof index === "number" ? index : -1;
    },
  );
  if (branch.kind === "Expanded" && next !== choices.length)
    return { kind: "Unresolved", reason: "UnsupportedExpression", work: branch.work };
  return branch;
}

/** Enumerate symbolic alternatives for a host that can test them jointly with physical
 * providers. Rebuilds are intentionally isolated. One failed graph never supplies edges,
 * reservations or type evidence to its siblings. A mixed-radix prefix enumerates a tree of
 * branch-dependent choices without materializing the Cartesian product.
 * @param ir - Original admitted roots for this delivery. @param catalog - Exact installation.
 * @param rules - Installed constructive semantics. @param options - Shared authority and work.
 * @param maxAlternatives - Cap on complete branch attempts, including unsuccessful expansions.
 * @returns Complete independent expansions, total charged work and any unresolved remainder. */
export function expandConstructiveAlternatives(
  ir: GenerationIR,
  catalog: Catalog,
  rules: readonly ConstructiveRule[],
  options: ConstructiveOptions,
  maxAlternatives: number,
): {
  readonly alternatives: readonly ExpandedConstructiveGoals[];
  readonly work: number;
  readonly attempts: number;
  readonly reason?: ConstructiveFailure;
} {
  if (!Number.isSafeInteger(maxAlternatives) || maxAlternatives < 0)
    throw new RangeError("Invalid constructive alternative budget");
  const maxWork = options.maxWork ?? 100_000;
  if (!Number.isSafeInteger(maxWork) || maxWork < 0)
    throw new RangeError("Invalid constructive work budget");
  const alternatives: ExpandedConstructiveGoals[] = [];
  const path: number[] = [];
  let work = 0,
    reason: ConstructiveFailure | undefined;
  let attempts = 0;
  const finish = (failure?: ConstructiveFailure) =>
    Object.freeze({
      alternatives: Object.freeze(failure === "Cancelled" ? [] : alternatives),
      work,
      attempts,
      ...(failure && { reason: failure }),
    });
  if (options.signal?.aborted) return finish("Cancelled");
  for (let attempt = 0; attempt < maxAlternatives; attempt++) {
    attempts++;
    const radices: number[] = [];
    const positions = new Map<string, number>();
    const choose = (key: string, count: number) => {
      const previous = positions.get(key);
      if (previous !== undefined) {
        if (radices[previous] !== count) throw Error("Unstable constructive slot domain");
        return path[previous] ?? 0;
      }
      const position = radices.length;
      positions.set(key, position);
      radices.push(count);
      return path[position] ?? 0;
    };
    const result = expandConstructiveBranch(
      ir,
      catalog,
      rules,
      { ...options, maxWork: maxWork - work },
      choose,
    );
    work += result.work;
    if (result.kind === "Expanded") {
      if (options.retainChoices) {
        if (positions.size > maxChoices || work + positions.size > maxWork)
          return finish("BudgetExceeded");
        work += positions.size;
        const turns: ConstructiveChoice[] = [];
        for (const [key, index] of positions)
          turns.push([key, radices[index] ?? 0, path[index] ?? 0]);
        selected.set(result, freezeData(turns));
      }
      alternatives.push(result);
    } else {
      if (result.reason === "Cancelled" || (result.reason === "BudgetExceeded" && work >= maxWork))
        return finish(result.reason);
      if (reason === undefined || result.reason === "BudgetExceeded") reason = result.reason;
    }
    let next = radices.length - 1;
    while (next >= 0 && (path[next] ?? 0) + 1 >= (radices[next] ?? 0)) next--;
    if (next < 0) return finish(reason);
    path.length = next + 1;
    path[next] = (path[next] ?? 0) + 1;
  }
  return finish("BudgetExceeded");
}
