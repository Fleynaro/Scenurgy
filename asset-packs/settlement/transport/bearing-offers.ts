import type { DurableId } from "@scenurgy/contracts";
import { bearingPositions, type BearingPositions } from "./bearing-positions";
import { measureBearingSeat, type RoadBearingRequest, type RoadBearingSurvey } from "./bearing";
import { extractBearingSource, type BearingFootprint, type BearingSource } from "./bearing-source";
import { validBearingCost, type BearingCandidate } from "./bearing-chain";

type Land = RoadBearingSurvey["foundation"];

export interface BearingOfferIdentity {
  readonly id: DurableId;
  /** Deterministic cost, orthogonal to measured feasibility. */
  readonly cost: number;
}

export type MeasuredBearingOffers =
  | { readonly kind: "Invalid" | "BudgetExceeded" }
  | {
      readonly kind: "Measured";
      readonly candidates: readonly BearingCandidate[];
      readonly truncated: boolean;
      readonly tested: number;
    };

/** Evaluate the admitted positional alternatives against authoritative land.
 * The allocator supplies declared durable identities before cooking; it
 * cannot make an unauthorised finite profile legal. This does not check the
 * deck, supports or traffic and must not publish or assign an asset. */
export function measureBearingOffers(
  profile: BearingPositions,
  foundation: Land,
  identify: (ordinal: number) => BearingOfferIdentity | undefined,
  signal?: AbortSignal,
): MeasuredBearingOffers {
  signal?.throwIfAborted();
  if (
    foundation.frame !== profile.frame ||
    foundation.id !== profile.foundationId ||
    !["soil", "foundation"].includes(foundation.kind)
  )
    return { kind: "Invalid" };
  return measureBearingOffersFrom(
    profile,
    (footprint) => extractBearingSource(footprint, foundation),
    identify,
    signal,
  );
}

/** The host can lend its narrower metered crop port rather than detach a full
 * page. Scope, exact witness heights and prefix failure still behave alike. */
export function measureBearingOffersFrom(
  profile: BearingPositions,
  cropFootprint: (footprint: BearingFootprint) => BearingSource,
  identify: (ordinal: number) => BearingOfferIdentity | undefined,
  signal?: AbortSignal,
): MeasuredBearingOffers {
  signal?.throwIfAborted();
  const alternatives = bearingPositions(profile);
  if (alternatives.kind === "Invalid" || alternatives.kind === "BudgetExceeded")
    return alternatives;
  if (alternatives.kind === "Empty")
    return { kind: "Measured", candidates: [], truncated: false, tested: 0 };
  const identities = new Set<DurableId>();
  const candidates: BearingCandidate[] = [];
  let tested = 0;
  for (const { ordinal, seat } of alternatives.alternatives) {
    signal?.throwIfAborted();
    const declared = identify(ordinal);
    if (
      !declared ||
      !declared.id ||
      identities.has(declared.id) ||
      !validBearingCost(declared.cost)
    )
      return { kind: "Invalid" };
    identities.add(declared.id);
    const base = { ...seat, id: declared.id };
    const crop = cropFootprint(base);
    tested++;
    if (crop.kind !== "Patch") {
      if (crop.reason === "BudgetExceeded") return { kind: "BudgetExceeded" };
      if (crop.reason !== "MissingTriangles") return { kind: "Invalid" };
      continue;
    }
    const selected = measureBearingSeat(base, crop.foundation, signal);
    if (selected.kind !== "Measured") {
      if (selected.reason === "BudgetExceeded") return { kind: "BudgetExceeded" };
      if (selected.reason !== "MissingFoundationContact") return { kind: "Invalid" };
      continue;
    }
    const request: RoadBearingRequest = selected.request;
    candidates.push({ request, foundation: crop.foundation, cost: declared.cost });
  }
  return { kind: "Measured", candidates, truncated: alternatives.truncated, tested };
}
