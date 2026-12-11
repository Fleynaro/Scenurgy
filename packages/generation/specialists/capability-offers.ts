import type { OperationObservation } from "@scenurgy/telemetry";

/** A stable alternative and its attempt-local prepared evidence, not a declaration of feasibility. */
export interface CapabilityOffer<Value> {
  /** Key of this alternative in the requested role's finite domain; not an array index. */
  readonly id: string;
  /** Provider-owned immutable evidence, opaque here and independently checked before commit. */
  readonly value: Value;
}

/** An empty Offers batch is exhaustive for this provider and scope. A refusal is not empty space. */
export type CapabilityReply<Value> =
  | { readonly kind: "Offers"; readonly offers: readonly CapabilityOffer<Value>[] }
  | {
      readonly kind: "Unknown";
      readonly reason: string;
      readonly offers?: readonly CapabilityOffer<Value>[];
    };

/** Trusted, side-effect-free port for an independent provider, not code from a director request. */
export interface CapabilityProvider<Context, Value> {
  /** Stable implementation key for provenance, never a dispatch key from an example or preset. */
  readonly id: string;
  /** Admitted operation keys the implementation can realize, independent of setting names. */
  readonly capabilities: readonly string[];
  /**
   * @param context - Read-only, revision-pinned, host-authorized projection with explicit query
   * completeness, not a World writer or a reusable cache key.
   * @param capability - One requested, advertised operation.
   * @param signal - Lifetime of the active attempt; expensive preparation must cooperate with it.
   * @param remainingOffers - Remaining rows in the host envelope; the provider separately bounds physical work.
   * @returns Exhaustively enumerated alternatives for this projection, or an explicit unknown.
   */
  readonly prepare: (
    context: Context,
    capability: string,
    signal: AbortSignal | undefined,
    remainingOffers: number,
  ) => CapabilityReply<Value>;
}

/** Diagnostics explain non-closure; none of these classifications is a predicate failure. */
export type CapabilityOfferIssue =
  | {
      readonly kind:
        | "Unsupported"
        | "Cancelled"
        | "InvalidIdentity"
        | "DuplicateProvider"
        | "DuplicateOffer";
    }
  | { readonly kind: "BudgetExceeded"; readonly limit: "Providers" | "Offers" | "Capabilities" }
  | { readonly kind: "ProviderUnknown"; readonly providerId: string; readonly reason: string }
  | { readonly kind: "ProviderError"; readonly providerId: string };

/** The solver receives explicit alternatives; it, not provider order, decides their joint bindings. */
export interface PreparedCapabilityOffers<Value> {
  /** Deterministically ordered opaque values plus the provenance needed to verify a selected offer. */
  readonly offers: readonly (CapabilityOffer<Value> & { readonly providerId: string })[];
  /** The installed ports enumerated their finite projection. This closes a role's fresh domain only
   * if the host independently knows these ports and this projection cover every authorized realization. */
  readonly complete: boolean;
  /** A provider's unknown may coexist with independently prepared candidates from its neighbors. */
  readonly issues: readonly CapabilityOfferIssue[];
}

/** Attempt-local controls for a single already-admitted capability, independent of the solver's search budget. */
export interface CapabilityOfferRequest<Context, Value> {
  /** Host-resolved key, never an arbitrary request-selected implementation ID. */
  readonly capability: string;
  /** Immutable scope under which every participating provider's finite enumeration is meaningful. */
  readonly context: Context;
  /** The complete, trusted host installation for this query, including unrelated capabilities. */
  readonly providers: readonly CapabilityProvider<Context, Value>[];
  /** Ceilings on all supplied provider records and all returned alternatives, before deduplication. */
  readonly budget?: { readonly maxProviders: number; readonly maxOffers: number };
  /** Cancelling the attempt discards even a late successful provider reply. */
  readonly signal?: AbortSignal;
  /** @param phase - Stable operation name. @returns One parented trace, never a span per offer. */
  readonly observe?: (
    phase: "generation.specialists.offers",
  ) => Pick<OperationObservation, "finish">;
}

const defaultBudget = Object.freeze({ maxProviders: 128, maxOffers: 1024 });
const maxCapabilitiesPerProvider = 128;
const maxKeyUnits = 256;

/** @param key - Opaque trusted identifier or reason. @returns Whether it fits this finite envelope. */
function validKey(key: unknown): boolean {
  return (
    typeof key === "string" && key.length > 0 && key.length <= maxKeyUnits && key.trim() === key
  );
}

/** @param value - Runtime return envelope. @param field - Required own field. @returns Whether a plain result can expose it. */
function ownsField(value: unknown, field: string): boolean {
  return typeof value === "object" && value !== null && Object.hasOwn(value, field);
}

/** @param rows - Runtime batch container at the typed provider port. @returns Whether it supports bounded array iteration. */
function isArrayBatch(rows: unknown): boolean {
  // Returning only a boolean avoids widening the statically typed payload to Array.isArray's any[].
  return Array.isArray(rows);
}

/** @param a - First keyed record. @param b - Second. @returns Locale-independent identifier order. */
function byId(a: { readonly id: string }, b: { readonly id: string }): number {
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** @param issue - Structural, budget or lifetime failure. @returns No ambiguous or stale prefix. */
function unresolved(issue: CapabilityOfferIssue): PreparedCapabilityOffers<never> {
  return Object.freeze({
    offers: Object.freeze([]),
    complete: false,
    issues: Object.freeze([Object.freeze(issue)]),
  });
}

/**
 * Collect independent evidence, without creating rules, running a search or mutating World. The
 * host binds any returned candidate to its exact input revision and independently verifies it at F11.
 * @param request - Admitted operation, finite projection, pure provider ports, and attempt controls.
 * @returns All unambiguous alternatives in stable order; incomplete coverage is never global infeasibility.
 * @throws RangeError if a host configures a negative, nonintegral or unsafe budget.
 */
export function prepareCapabilityOffers<Context, Value>(
  request: CapabilityOfferRequest<Context, Value>,
): PreparedCapabilityOffers<Value> {
  let span: Pick<OperationObservation, "finish"> | undefined;
  try {
    span = request.observe?.("generation.specialists.offers");
  } catch {
    // Optional instrumentation does not participate in evidence or domain closure.
  }
  let result: PreparedCapabilityOffers<Value> | undefined;
  try {
    result = collect(request);
    return result;
  } finally {
    try {
      const reason = result?.issues[0]?.kind ?? (result?.complete ? "Complete" : "InternalError");
      span?.finish(
        reason === "Cancelled" ? "cancelled" : result === undefined ? "error" : "ok",
        reason,
        {
          "scenurgy.specialists.providers": request.providers.length,
          "scenurgy.specialists.offers": result?.offers.length ?? 0,
          "scenurgy.specialists.issues": result?.issues.length ?? 0,
        },
      );
    } catch {
      // Do not lose a prepared witness (or a refusal) because an exporter failed.
    }
  }
}

/**
 * @param request - Host-provided projection. The bounded table is checked before any provider runs.
 * @returns A deterministic finite domain. Inapplicability, ambiguity, and absence of evidence differ.
 */
function collect<Context, Value>(
  request: CapabilityOfferRequest<Context, Value>,
): PreparedCapabilityOffers<Value> {
  const { providers, capability, context, signal, budget = defaultBudget } = request;
  // A provider can synchronously abort the same controller even if entry was live.
  const cancelled = (): boolean => signal?.aborted === true;
  for (const limit of [budget.maxProviders, budget.maxOffers]) {
    if (!Number.isSafeInteger(limit) || limit < 0)
      throw new RangeError("Invalid capability offer budget");
  }
  if (cancelled()) return unresolved({ kind: "Cancelled" });
  if (providers.length > budget.maxProviders)
    return unresolved({ kind: "BudgetExceeded", limit: "Providers" });
  if (!validKey(capability)) return unresolved({ kind: "InvalidIdentity" });

  const ids = new Set<string>();
  const matching: CapabilityProvider<Context, Value>[] = [];
  for (const provider of providers) {
    if (provider.capabilities.length > maxCapabilitiesPerProvider)
      return unresolved({ kind: "BudgetExceeded", limit: "Capabilities" });
    if (!validKey(provider.id) || !provider.capabilities.every(validKey))
      return unresolved({ kind: "InvalidIdentity" });
    // Installations have unique IDs, even when their advertised operations overlap.
    if (ids.has(provider.id)) return unresolved({ kind: "DuplicateProvider" });
    ids.add(provider.id);
    if (provider.capabilities.includes(capability)) matching.push(provider);
  }
  // No installed algorithm is not the same as an exhaustive provider returning zero candidates.
  if (matching.length === 0) return unresolved({ kind: "Unsupported" });

  const offers = new Map<string, CapabilityOffer<Value> & { readonly providerId: string }>();
  const issues: CapabilityOfferIssue[] = [];
  for (const provider of matching.sort(byId)) {
    let reply: CapabilityReply<Value>;
    try {
      reply = provider.prepare(context, capability, signal, budget.maxOffers - offers.size);
    } catch {
      // Preserve good evidence from independent providers without treating an exception as false.
      if (cancelled()) return unresolved({ kind: "Cancelled" });
      issues.push({ kind: "ProviderError", providerId: provider.id });
      continue;
    }
    // A synchronous provider may notice cancellation only as its result is returned.
    if (cancelled()) return unresolved({ kind: "Cancelled" });
    let batch: readonly CapabilityOffer<Value>[];
    if (!ownsField(reply, "kind"))
      return unresolved({ kind: "ProviderError", providerId: provider.id });
    switch (reply.kind) {
      case "Unknown":
        // A partially enumerated provider can retain measured positives without closing its domain.
        issues.push({
          kind: "ProviderUnknown",
          providerId: provider.id,
          reason: validKey(reply.reason) ? reply.reason : "Unspecified",
        });
        batch = reply.offers ?? [];
        break;
      case "Offers":
        batch = reply.offers;
        break;
      default:
        // Native implementations or prematurely disposed providers may violate their typed port.
        return unresolved({ kind: "ProviderError", providerId: provider.id });
    }
    if (!isArrayBatch(batch)) return unresolved({ kind: "ProviderError", providerId: provider.id });
    if (batch.length > budget.maxOffers - offers.size)
      return unresolved({ kind: "BudgetExceeded", limit: "Offers" });
    for (const offer of batch) {
      if (!ownsField(offer, "value") || !validKey(offer.id))
        return unresolved({ kind: "InvalidIdentity" });
      // Aliasing two distinct realizations to one domain value would make F11 check the wrong evidence.
      if (offers.has(offer.id)) return unresolved({ kind: "DuplicateOffer" });
      offers.set(
        offer.id,
        Object.freeze({ id: offer.id, providerId: provider.id, value: offer.value }),
      );
    }
  }
  return Object.freeze({
    offers: Object.freeze([...offers.values()].sort(byId)),
    complete: issues.length === 0,
    issues: Object.freeze(issues.map((issue) => Object.freeze(issue))),
  });
}
