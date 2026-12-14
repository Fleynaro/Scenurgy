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

type ProjectionGap = "Unsupported" | "IncompleteContext";
type ProjectionRefusal = ProjectionGap | "RejectedAssignment";
interface ProviderProjectionBudget {
  /** Cap compatible catalog rows inspected, including rows rejected by the projector. */
  readonly maxInspected: number;
  /** Cap actual candidate rows, after filtering known hard restrictions. */
  readonly maxOffers: number;
  /** Optional canonical exact bindings, used before visiting candidate rows. */
  readonly provider?: string;
  readonly output?: string;
  /** Charge one inspected row to a shared caller budget, which may stop the projection. */
  readonly debit?: () => void;
}

/** @param catalog - Authenticated source of pins. @param provider - Registered operation.
 * @param type - Exact advertised output. @returns An immutable metadata alternative. */
function metadataOffer(catalog: Catalog, provider: string, type: string): ProviderAlternative {
  const pin = catalog.packPin(provider.slice(0, provider.indexOf(":")));
  if (!pin) throw new Error("Registered provider has no package pin");
  return Object.freeze({
    type: parseSymbol(type, "/provider/output"),
    provider: parseSymbol(provider, "/provider"),
    packageDigest: pin.digest,
  });
}

/**
 * Project catalog metadata through one domain's exact hard constraints before the
 * joint-tuple limit. A broad type may have many declarations that cannot realize
 * this footprint or use; they cost inspection work but not candidate slots.
 * A missing physical interface is an evidence gap, never a false predicate.
 * @param catalog - Verified catalog for the attempted World revision.
 * @param scope - Its independently authorized setting.
 * @param type - Required role type before optional canonical narrowing.
 * @param budget - Separate limits on metadata inspection and admitted output rows.
 * @param project - Pure metadata projection, not geometry, execution or authority.
 * @returns Complete bounded rows, with any missing evidence explicitly indicated.
 * Overflow discards the prefix just as discovery does; it cannot supply a partial grant.
 */
export function projectProviderAlternatives<Row extends object>(
  catalog: Catalog,
  scope: CatalogScope,
  type: string,
  budget: ProviderProjectionBudget,
  project: (offer: ProviderAlternative) => Row | ProjectionRefusal,
):
  | {
      readonly kind: "Ready";
      readonly offers: readonly (Row & ProviderAlternative)[];
      readonly gap?: ProjectionGap;
    }
  | { readonly kind: "Unresolved"; readonly reason: ProjectionRefusal | "BudgetExceeded" } {
  const { maxOffers, maxInspected } = budget;
  if ([maxOffers, maxInspected].some((n) => !Number.isSafeInteger(n) || n < 0))
    throw new RangeError("Invalid provider projection budget");
  const offers: (Row & ProviderAlternative)[] = [];
  let inspected = 0;
  let gap: ProjectionGap | undefined;
  for (const row of catalog.providerOutputsForType(type, scope, budget)) {
    if (inspected === maxInspected) return { kind: "Unresolved", reason: "BudgetExceeded" };
    inspected++;
    budget.debit?.();
    const offer = metadataOffer(catalog, row.provider.id, row.type);
    const candidate = project(offer);
    if (candidate === "RejectedAssignment") continue;
    if (candidate === "Unsupported" || candidate === "IncompleteContext") {
      gap = candidate === "IncompleteContext" ? candidate : (gap ?? candidate);
      continue;
    }
    if (offers.length === maxOffers) return { kind: "Unresolved", reason: "BudgetExceeded" };
    // The domain can add coordinates or a cost, but cannot change the catalog identity.
    offers.push(Object.freeze({ ...candidate, ...offer }));
  }
  return offers.length
    ? { kind: "Ready", offers: Object.freeze(offers), ...(gap && { gap }) }
    : { kind: "Unresolved", reason: gap ?? (inspected ? "RejectedAssignment" : "Unsupported") };
}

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
  for (const row of catalog.providerOutputsForType(
    type,
    scope,
    provider === undefined ? undefined : { provider },
  )) {
    if (offers.length === maxOffers) return "BudgetExceeded";
    offers.push(metadataOffer(catalog, row.provider.id, row.type));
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
  /** Independent parameter/spatial projection of the same supply offer. Never part of its authorization. */
  readonly variant?: string;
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

/** Shared row cap including different placements of the same offer. */
export const providerAssignmentRowLimit = 4096;

/** @param domains - One bounded offer domain per independently bound role.
 * @param traversal - Spread rotates earlier roles before a wide suffix is exhausted.
 * @returns A resumable canonical assignment stream, or a structural domain refusal. */
export function openProviderAssignments<Row extends RoleOffer>(
  domains: readonly (readonly Row[])[],
  traversal: "ordered" | "spread" = "ordered",
):
  | { readonly kind: "Ready"; readonly value: ProviderAssignments<Row> }
  | Extract<ProviderTrial<never>, { kind: "Unresolved" }> {
  if (
    domains.length > 128 ||
    domains.reduce((n, rows) => n + rows.length, 0) > providerAssignmentRowLimit
  )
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
        (a, b) =>
          compare(a.provider, b.provider) ||
          compare(a.type, b.type) ||
          compare(a.variant ?? "", b.variant ?? ""),
      );
      for (const [index, row] of values.entries()) {
        const previous = values[index - 1];
        if (
          (row.cost !== undefined && !Number.isFinite(row.cost)) ||
          row.role !== first.role ||
          (row.variant !== undefined &&
            (typeof row.variant !== "string" || !row.variant || row.variant.length > 128)) ||
          (row.provider === previous?.provider &&
            row.type === previous.type &&
            row.variant === previous.variant)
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
