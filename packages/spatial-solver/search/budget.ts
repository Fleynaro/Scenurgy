import { ContractFault } from "@scenurgy/contracts";

/** A shared cumulative work account. Hosts can supply their own attempt-wide sentinel. */
export interface SpatialWork {
  /** @param amount - Nonnegative number of probes. Throw before exceeding the allowance. */
  spend(amount: number): void;
}

/** One synchronous specialist attempt, including every discarded placement and route. */
export class SpatialBudget implements SpatialWork {
  private probes = 0;
  /** Unique per attempt. Sharing this object lets a host distinguish resource exhaustion
   * from independent provider failures without matching error text. */
  public readonly exhausted = new ContractFault(
    "BudgetExceeded",
    "/spatial",
    "Spatial probe allowance exhausted",
  );

  /** @param limit - Inclusive cumulative probe ceiling. @param signal - Optional host cancellation. */
  public constructor(
    private readonly limit: number,
    private readonly signal?: AbortSignal,
  ) {
    if (!Number.isSafeInteger(limit) || limit < 0) throw RangeError("Invalid spatial work limit");
  }

  /** @returns Previously consumed work. Rejected branches do not receive refunds. */
  public get used() {
    return this.probes;
  }

  /** @param amount - Number of probes about to run. Zero checks cancellation only.
   * Throws the host's cancellation reason or the budget's unique exhaustion error before work. */
  public spend(amount = 1): void {
    if (!Number.isSafeInteger(amount) || amount < 0)
      throw RangeError("Invalid spatial probe count");
    this.signal?.throwIfAborted();
    if (amount > this.limit - this.probes) throw this.exhausted;
    this.probes += amount;
  }
}
