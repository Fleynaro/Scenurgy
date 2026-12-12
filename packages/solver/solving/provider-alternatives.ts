import { parseSymbol } from "@scenurgy/contracts";
import type { Catalog, CatalogScope, QualifiedSymbol } from "@scenurgy/contracts";

/** A metadata offer. Only independent verification can establish that its output exists. */
export interface ProviderAlternative {
  /** Exact output offered for this branch, potentially a subtype of the requested interface. */
  readonly type: QualifiedSymbol;
  /** Exact operation whose declared output is being considered. */
  readonly provider: QualifiedSymbol;
  /** Digest for the provider's own namespace in this lock, including cross-pack implementations. */
  readonly packageDigest: string;
}

/** Specialist feedback scoped to one complete assignment on immutable inputs. */
type FailureReason =
  | "RejectedAssignment"
  | "Unsupported"
  | "SearchExhausted"
  | "IncompleteContext"
  | "BudgetExceeded"
  | "GenesisDenied"
  | "Stale";

/** A witness carries the exact branch and evidence chosen by the caller. An unresolved outcome
 * excludes at most the tried assignment and never proves the abstract requirement impossible. */
export type ProviderTrial<Value> =
  | { readonly kind: "Witness"; readonly value: Value }
  | { readonly kind: "Unresolved"; readonly reason: FailureReason };

/**
 * @param catalog - Exact authenticated catalog whose provider pins the writer will grant.
 * @param scope - Host-authorized setting, independently of the director's choice of type.
 * @param type - Admitted type or abstract interface. Sibling types never meet a concrete requirement.
 * @param maxOffers - Remaining discovery budget. Overflow discards the whole prefix for authority.
 * @param provider - Optional canonical implementation pin; applies before counting candidates.
 * @returns All declared matching realizations, or the exact discovery failure. Executability and
 * physical evidence are still unknown. Catalog registration bounds the number of metadata records.
 */
export function discoverProviderAlternatives(
  catalog: Catalog,
  scope: CatalogScope,
  type: string,
  maxOffers: number,
  provider?: string,
): readonly ProviderAlternative[] | "Unsupported" | "BudgetExceeded" {
  if (!Number.isSafeInteger(maxOffers) || maxOffers < 0)
    throw new RangeError("Invalid offer budget");
  const offers: ProviderAlternative[] = [];
  for (const row of catalog.providerOutputsForType(type, scope)) {
    if (provider !== undefined && row.provider.id !== provider) continue;
    if (offers.length === maxOffers) return "BudgetExceeded";
    const id = row.provider.id;
    const pin = catalog.packPin(id.slice(0, id.indexOf(":")));
    if (!pin) throw new Error("Registered provider has no package pin");
    offers.push(
      Object.freeze({
        type: parseSymbol(row.type, "/provider/output"),
        provider: parseSymbol(id, "/provider"),
        packageDigest: pin.digest,
      }),
    );
  }
  return offers.length ? Object.freeze(offers) : "Unsupported";
}

/** Role and exact operation/output identity determine traversal independently of caller row order. */
interface RoleOffer {
  /** Optional trusted cost. Lower costs are attempted first, identities break ties. */
  readonly cost?: number;
  readonly role: string;
  readonly provider: string;
  readonly type: string;
}

/** @param a - First canonical key. @param b - Second key. @returns Locale-independent order. */
function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Prefer the strongest remaining evidence gap over a rejection of a different assignment. */
const priority: Readonly<Record<FailureReason, number>> = {
  RejectedAssignment: 0,
  Unsupported: 1,
  SearchExhausted: 2,
  IncompleteContext: 3,
  BudgetExceeded: 4,
  GenesisDenied: 5,
  Stale: 6,
};

/** @param previous - Most informative unresolved result so far. @param next - Feedback from a sibling.
 * @returns The same classification across nested identity and provider searches. */
export function strongerTrialFailure(previous: FailureReason, next: FailureReason): FailureReason {
  return priority[next] > priority[previous] ? next : previous;
}

/** Bounded, one-shot traversal, local to one immutable domain. A scheduler
 * may pause between whole trials without revalidating or retesting its prefix. */
export interface ProviderAssignments<Row> {
  readonly remaining: boolean;
  /** @returns The next complete assignment, including exactly one empty tuple
   * for an empty product; undefined only after all tuples have been visited. */
  next(): readonly Row[] | undefined;
}

/** @param domains - One bounded offer domain per independently bound role.
 * @param traversal - Spread rotates earlier roles before a wide suffix is exhausted.
 * @returns A resumable canonical assignment stream, or a structural domain refusal. */
export function openProviderAssignments<Row extends RoleOffer>(
  domains: readonly (readonly Row[])[],
  traversal: "ordered" | "spread" = "ordered",
):
  | { readonly kind: "Ready"; readonly value: ProviderAssignments<Row> }
  | Extract<ProviderTrial<never>, { kind: "Unresolved" }> {
  if (domains.length > 128 || domains.reduce((n, rows) => n + rows.length, 0) > 4096)
    return { kind: "Unresolved", reason: "BudgetExceeded" };
  if (domains.some((rows) => rows.length === 0))
    return { kind: "Unresolved", reason: "Unsupported" };
  const seen = new Set<string>();
  const choices = domains
    .map((rows) => {
      const first = rows[0];
      if (!first || seen.has(first.role)) throw new RangeError("Ambiguous provider role");
      seen.add(first.role);
      const values = [...rows].sort(
        (a, b) => compare(a.provider, b.provider) || compare(a.type, b.type),
      );
      for (const [index, row] of values.entries()) {
        const previous = values[index - 1];
        if (
          (row.cost !== undefined && !Number.isFinite(row.cost)) ||
          row.role !== first.role ||
          (row.provider === previous?.provider && row.type === previous.type)
        )
          throw new RangeError("Ambiguous provider alternative");
      }
      // Check identity before cost sorting. An adversarial duplicate may have a different cost.
      values.sort((a, b) => (a.cost ?? 0) - (b.cost ?? 0));
      return { role: first.role, values, index: 0 };
    })
    .sort((a, b) => compare(a.role, b.role));

  // Adding an offset rotates each column without repeating a tuple. From right
  // to left its suffix determines the offset, so subtracting recovers the digit.
  const offsets = choices.map(() => 0);
  let remaining = true;
  const value: ProviderAssignments<Row> = {
    get remaining() {
      return remaining;
    },
    next() {
      if (!remaining) return;
      const assignment = choices.map(({ values, index }, column) => {
        const row = values[(index + (offsets[column] ?? 0)) % values.length];
        if (!row) throw new RangeError("Invalid provider index");
        return row;
      });
      // Increment as a mixed-radix counter. No product allocation or number-of-combinations
      // multiplication is necessary, even when the logical product exceeds MAX_SAFE_INTEGER.
      let advanced = false;
      for (let i = choices.length - 1; i >= 0; i--) {
        const domain = choices[i];
        if (domain && ++domain.index < domain.values.length) {
          if (traversal === "spread") {
            // Digits at and beyond the carry position now have an empty suffix.
            offsets.fill(0, i);
            for (let earlier = 0; earlier < i; earlier++) {
              const radix = choices[earlier]?.values.length ?? 1;
              offsets[earlier] = ((offsets[earlier] ?? 0) + 1) % radix;
            }
          }
          advanced = true;
          break;
        }
        if (domain) domain.index = 0;
      }
      remaining = advanced;
      return assignment;
    },
  };
  return { kind: "Ready", value };
}

/**
 * Try complete alternatives lazily because geometric constraints can couple several roles.
 * Unlike synchronous logical checks, the specialist may yield for real worker measurements.
 * @param domains - Complete bounded offer rows, one nonempty domain per distinct admitted role.
 * @param maxBranches - Cumulative number of joint callbacks allowed; zero performs no work.
 * @param signal - Lifetime of the pinned attempt, checked before and after every async callback.
 * @param traversal - Spread varies earlier roles even when the suffix product exceeds the entire budget.
 * @param trial - Fresh specialist/semantic check with no publication or retained sibling state.
 * @returns First verified witness, or the highest-priority unresolved outcome across every
 * tried branch. Unvisited branches produce a budget stop. Staleness invalidates all siblings.
 * @throws RangeError on ambiguous host input. Cancellation propagates the attempt's abort reason.
 */
export async function searchProviderAlternatives<Row extends RoleOffer, Value>(
  domains: readonly (readonly Row[])[],
  maxBranches: number,
  signal: AbortSignal,
  trial: (rows: readonly Row[]) => Promise<ProviderTrial<Value>>,
  traversal: "ordered" | "spread" = "ordered",
): Promise<ProviderTrial<Value>> {
  signal.throwIfAborted();
  if (!Number.isSafeInteger(maxBranches) || maxBranches < 0)
    throw new RangeError("Invalid trial budget");
  const opened = openProviderAssignments(domains, traversal);
  if (opened.kind === "Unresolved") return opened;
  const cursor = opened.value;
  let reason: FailureReason = "RejectedAssignment";
  for (let branch = 0; cursor.remaining && branch < maxBranches; branch++) {
    signal.throwIfAborted();
    const rows = cursor.next();
    if (!rows) throw Error("Provider cursor did not advance");
    const result = await trial(rows);
    signal.throwIfAborted();
    if (result.kind === "Witness" || result.reason === "Stale") return result;
    reason = strongerTrialFailure(reason, result.reason);
  }
  return { kind: "Unresolved", reason: cursor.remaining ? "BudgetExceeded" : reason };
}
