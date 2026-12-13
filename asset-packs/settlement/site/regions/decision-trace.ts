/** Only observations in this finite vocabulary may leave the signed solver.
 * These are counts of local decisions, not names, coordinates, user text,
 * exceptions, proofs or a second authoritative outcome. */
const reasons = [
  "scope_denied",
  "no_dry_frontage",
  "road_graph_missing",
  "parcel_fit_declined",
  "stock_proof_declined",
  "missing_signed_provider",
  "exact_storey_fixed",
  "alternate_storey_tried",
  "alternate_storey_fit",
  "frontage_rebalanced",
  "frontage_retry",
  "frontage_share_declined",
  "page_allowance",
  "work_limit",
  "route_alternative",
  "surface_reopened",
  "readback_declined",
] as const;

type SignedPlanReason = (typeof reasons)[number];
const positions = new Map(reasons.map((reason, index) => [reason, index]));
const eventPrefix = "scenurgy.site.signed.";

/** A constant-size observation of what a single sampled compute attempt considered.
 * It is owned by that attempt, never passed through the canonical packet or
 * read during feasibility checks. A long search saturates instead of emitting
 * thousands of per-station/per-offer events. */
export class SignedPlanTrace {
  readonly #counts = new Uint16Array(reasons.length);

  /** @param reason - A typed observation made by the signed solver itself. */
  public record(reason: SignedPlanReason): void {
    const index = positions.get(reason);
    if (index === undefined) return;
    const count = this.#counts[index] ?? 0;
    // The 16-bit ceiling is diagnostic only; it never limits planning.
    if (count < 0xffff) this.#counts[index] = count + 1;
  }

  /** @returns A detached, stable order of nonzero counts on one trace event. */
  public attributes(): Record<string, number> {
    const metrics: Record<string, number> = {};
    for (const [index, name] of reasons.entries()) {
      const count = this.#counts[index] ?? 0;
      if (count) metrics[eventPrefix + name] = count;
    }
    return metrics;
  }
}
