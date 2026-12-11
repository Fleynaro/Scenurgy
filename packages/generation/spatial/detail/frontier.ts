import type { OperationObservation } from "@scenurgy/telemetry";
import type { DemandRefusal, DetailRef } from "./demand";
import type { DetailLease, DetailResidency } from "./residency";

/** A verifier can borrow either side; only the frontier owns release rights. */
export type FrontierRead<T> = Pick<DetailLease<T>, "read">;

/** Stopping a request releases its speculative target without completing a crossing. */
type StopReason = "Cancelled" | "Superseded" | "Closed" | "OriginUnavailable";

/** Handoff is local resource readiness. Actor movement remains the simulation's responsibility. */
export type FrontierResult =
  | { readonly kind: "Advanced" }
  | {
      readonly kind: "Held";
      readonly reason:
        | DemandRefusal["reason"]
        | "TargetUnavailable"
        | "EmptyTarget"
        | "Blocked"
        | "Unverified";
    }
  | { readonly kind: "Stopped"; readonly reason: StopReason };

interface Pending<T> {
  /** Set once a bounded target closure has been accepted. */ lease?: DetailLease<T>;
  /** Obsolete completions can never release the new frontier's current support. */ stopped?: StopReason;
}

/**
 * Retains the current occupied support while a complete new demand and independently
 * verified crossing are pending. Each frontier is one actor/camera readiness boundary.
 * Shared residency keeps unrelated actors and cameras independent.
 */
export class DetailFrontier<T> implements FrontierRead<T> {
  private pending: Pending<T> | undefined;
  private closed = false;
  /**
   * @param stream - Streaming scope from which new required units are acquired.
   * @param current - Already independently established and ready safe support. Transfers lease ownership.
   * @param observe - Optional parented observation for each requested handoff.
   */
  public constructor(
    private readonly stream: DetailResidency<T>,
    private current: DetailLease<T>,
    private readonly observe?: (
      phase: "generation.detail.handoff",
    ) => Pick<OperationObservation, "finish">,
  ) {
    if (current.units === 0 || !stream.owns(current) || !current.isReady())
      throw new RangeError("Frontier requires ready initial support");
  }

  /** @param ref - Pinned unit in the currently accepted closure. @returns Borrowed live resource or unavailable. */
  public read(ref: DetailRef): T | undefined {
    return this.current.read(ref);
  }

  /**
   * @param targets - Required next support/portal/resource closure, independently of visuals already visible.
   * @param verify - Synchronous, bounded inspection of verified resources on both sides. Expensive
   *   physical probes belong in provider jobs; this decision must use their actual, current evidence.
   * @param signal - Optional cancellation for this request only.
   * @returns Advanced only when the exact current transfer passed the join check. Held preserves
   *   prior support; Stopped retires an obsolete decision or classifies lost origin ownership.
   */
  public async move(
    targets: readonly DetailRef[],
    verify: (from: FrontierRead<T>, to: FrontierRead<T>) => "Verified" | "Blocked" | "Unknown",
    signal?: AbortSignal,
  ): Promise<FrontierResult> {
    let span: Pick<OperationObservation, "finish"> | undefined;
    try {
      span = this.observe?.("generation.detail.handoff");
    } catch {
      /* Telemetry is optional. */
    }
    let result: FrontierResult | undefined;
    try {
      result = await this.transfer(targets, verify, signal);
      return result;
    } finally {
      try {
        span?.finish(
          result === undefined ? "error" : result.kind === "Stopped" ? "cancelled" : "ok",
          result === undefined
            ? "InternalError"
            : result.kind === "Advanced"
              ? "Advanced"
              : result.reason,
          { "scenurgy.detail.handoff_roots": targets.length },
        );
      } catch {
        /* Export cannot move a frontier. */
      }
    }
  }

  /** Retire the whole frontier, cancel its pending request and return both leases. Never moves an actor. */
  public close(): void {
    if (this.closed) return;
    this.closed = true;
    if (this.pending !== undefined) this.stop(this.pending, "Closed");
    this.current.release();
  }

  /**
   * @param pending - Exact handoff token to retire. @param reason - Why this decision is obsolete.
   * An abort listener may synchronously submit a new request while a target is being released.
   * Write the fence first so the old continuation cannot clear the new request.
   */
  private stop(pending: Pending<T>, reason: StopReason): void {
    if (pending.stopped !== undefined) return;
    pending.stopped = reason;
    if (this.pending === pending) this.pending = undefined;
    pending.lease?.release();
  }

  /**
   * @param targets - Already authorized scope references, acquisition performs bounded closure.
   * @param verify - Last independent join/readiness check, with no authority to release either side.
   * @param signal - Optional request-local fence.
   * @returns Readiness decision with a safe retained lease across all failure and cancellation exits.
   */
  private async transfer(
    targets: readonly DetailRef[],
    verify: (from: FrontierRead<T>, to: FrontierRead<T>) => "Verified" | "Blocked" | "Unknown",
    signal: AbortSignal | undefined,
  ): Promise<FrontierResult> {
    if (this.closed) return { kind: "Stopped", reason: "Closed" };
    if (signal?.aborted === true) return { kind: "Stopped", reason: "Cancelled" };
    if (!this.current.isReady()) return { kind: "Stopped", reason: "OriginUnavailable" };
    const prior = this.pending,
      request: Pending<T> = {};
    this.pending = request;
    if (prior !== undefined) this.stop(prior, "Superseded");
    const cancel = () => {
      this.stop(request, "Cancelled");
    };
    signal?.addEventListener("abort", cancel, { once: true });
    let advanced = false;
    try {
      /** @returns The reason this exact request lost its authority at a callback boundary. */
      const interrupted = (): FrontierResult | undefined => {
        if (request.stopped !== undefined) return { kind: "Stopped", reason: request.stopped };
        if (signal?.aborted === true) return { kind: "Stopped", reason: "Cancelled" };
        if (!this.current.isReady()) return { kind: "Stopped", reason: "OriginUnavailable" };
        return undefined;
      };
      // Recheck after retiring the previous demand, and after every host callback.
      const starting = interrupted();
      if (starting !== undefined) return starting;
      if (targets.length === 0) return { kind: "Held", reason: "EmptyTarget" };
      const acquired = this.stream.acquire(targets, "required");
      if (acquired.kind !== "Leased") return { kind: "Held", reason: acquired.reason };
      request.lease = acquired.lease;
      const admitted = interrupted();
      if (admitted !== undefined) return admitted;
      const ready = await acquired.lease.ready;
      const awakened = interrupted();
      if (awakened !== undefined) return awakened;
      if (ready !== "Ready" || !acquired.lease.isReady())
        return { kind: "Held", reason: "TargetUnavailable" };
      let proof: "Verified" | "Blocked" | "Unknown" = "Unknown";
      try {
        proof = verify(this.current, acquired.lease);
      } catch {
        /* Missing or failed inspection cannot authorize release. */
      }
      const checked = interrupted();
      if (checked !== undefined) return checked;
      if (proof !== "Verified")
        return { kind: "Held", reason: proof === "Blocked" ? "Blocked" : "Unverified" };
      if (!acquired.lease.isReady()) return { kind: "Held", reason: "TargetUnavailable" };
      const old = this.current;
      this.current = acquired.lease;
      advanced = true;
      this.pending = undefined;
      old.release();
      return { kind: "Advanced" };
    } finally {
      signal?.removeEventListener("abort", cancel);
      if (this.pending === request) this.pending = undefined;
      if (!advanced) request.lease?.release();
    }
  }
}
