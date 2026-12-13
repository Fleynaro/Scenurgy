import { decisionReporter, type GenerationDecision } from "./decisions";
import { canonicalJson } from "@scenurgy/contracts";
import type { OperationObservation } from "@scenurgy/telemetry";
import { WorldFault } from "@scenurgy/world";
import type {
  Attempt,
  CheckedProposal,
  CommandOutcome,
  GenerationTicket,
  MutationGrant,
  Prepared,
  Proposal,
  ProtocolResult,
  WorldHead,
  WorldJournal,
  WorldProtocol,
  WorldView,
} from "@scenurgy/world";

/** Authoritative read slice used by one fenced planning attempt. */
export interface GenerationSnapshot {
  /** Exact facts and metadata version addressed by this attempt. */
  readonly head: WorldHead;
  /** Immutable World root. Compute adapters project only granted facts from it. */
  readonly view: WorldView;
}

/** A trusted host may *narrow* a delivery to the immutable snapshot and canonical
 * hash it showed. Not part of the wire format or a substitute for authorization. */
export interface GenerationReview extends GenerationSnapshot {
  readonly hash: string;
}

/** Host-local execution context. The view and attempt handle never cross RPC. */
export interface GenerationAttemptContext {
  /** Transient branch diagnostics. No events are reconstructed on receipt replay. */
  readonly trace?: (decision: GenerationDecision) => void;
  /** Strict public IR plus canonical identity and the current admission head. */
  readonly ticket: GenerationTicket;
  /** Stable opaque identity shared only by retries of this live delivery. */
  readonly delivery?: object;
  /** Journal-local fenced handle. Needed to stamp jobs, never serialized. */
  readonly attempt: Attempt;
  /** Exact read view from which any scoped worker input is extracted. */
  readonly snapshot: GenerationSnapshot;
  /** Cancelled when the consumer releases this execution. */
  readonly signal: AbortSignal;
  /** Run the exact writer preparation during a bounded trial, before choosing a winner.
   * @param proposal - Branch-local delta whose evidence is available to this execution's verifier.
   * @returns Approval or the verifier's exact reason for withholding it.
   * Invalid data, stale assumptions and cancellation retain their original
   * faults. A successful check never publishes. */
  readonly checkCandidate?: (proposal: Proposal) => Promise<true | GenerationUnresolved>;
  /**
   * @param phase - Bounded planning or verification phase.
   * @returns An observation under the current generation trace, when enabled.
   */
  readonly observe?: (phase: string) => OperationObservation | undefined;
}

/** Classifications that leave the command eligible for later authorized work. */
export type GenerationUnresolved = {
  /** A known lack of complete accepted evidence. */
  readonly kind: "Unresolved";
  /** Unsupported capability, uncertified search, or an exhausted bounded retry. */
  readonly reason:
    | "Unsupported"
    /** A needed fresh identity is outside the independently granted creation envelope. */
    | "GenesisDenied"
    | "IncompleteContext"
    | "BudgetExceeded"
    | "SearchExhausted"
    /** Only the exact authorized assignment was independently disproved, not every possible World. */
    | "RejectedAssignment"
    | "Stale";
};

/** Planning produces a delta for verification or reports an unresolved outcome. */
export type GenerationPlan =
  | { readonly kind: "Candidate"; readonly proposal: Proposal }
  | GenerationUnresolved;

/** The authoritative journal sees only exact approval. A verifier with an
 * unavailable measurement can also explain why it could not approve. */
export type GenerationVerification = boolean | GenerationUnresolved;

/** Trusted composition of the solver and specialists, independent of the writer. */
export interface GenerationExecution {
  /** Trusted installation name for live diagnostic attribution. */
  readonly specialist?: string;
  /**
   * @param ticket - Admitted command whose authority still needs to be checked.
   * @param snapshot - Current read view, captured without yielding for admission.
   * @param delivery - Identity for cumulative work limits across fresh attempts of this delivery.
   * @returns Exact World mutation grant, or undefined when no execution is authorized.
   */
  authorize(
    ticket: GenerationTicket,
    snapshot: GenerationSnapshot,
    delivery: object,
  ): MutationGrant | undefined;
  /** @param context - Fenced execution with the current immutable read root. @returns Candidate writes or a classified lack of evidence. */
  solve(context: GenerationAttemptContext): Promise<GenerationPlan>;
  /**
   * @param candidate - Joined before/after projection created by the writer from detached event data.
   * @param context - Exact assumptions, signal and diagnostics of the still-current attempt.
   * @returns True only for confirmed evidence; false disproves this candidate,
   * and a classified refusal can distinguish a missing measurement from refutation.
   */
  verify(
    candidate: CheckedProposal,
    context: GenerationAttemptContext,
  ): GenerationVerification | Promise<GenerationVerification>;
  /** Optional read-only diagnostics for this live attempt, after its writer stored the receipt.
   * @param outcome - Exact committed receipt outcome. @param context - Winning attempt.
   * @returns Optional observer completion. Delivery and redelivery remain independent of it. */
  committed?(outcome: CommandOutcome, context: GenerationAttemptContext): void | Promise<void>;
}

/** Public command outcomes. An accepted command can still await runtime activation. */
export type GenerationResult =
  | Exclude<ProtocolResult, GenerationTicket>
  | GenerationUnresolved
  | { readonly kind: "Active"; readonly revision: number; readonly writerEpoch: number }
  | { readonly kind: "Committed"; readonly outcome: CommandOutcome };

/** Host-owned per-delivery policy. */
export interface GenerationCoordinatorOptions {
  /** Transient branch diagnostics. No events are reconstructed on receipt replay. */
  readonly trace?: (decision: GenerationDecision) => void;
  /** Total admitted attempts including refresh after a stale base. */
  readonly maxAttempts?: number;
  /** Owner explicitly releases an unsuccessful single-use review as terminal.
   * Requires an exact review; ordinary retryable deliveries keep their claim.
   * A mixed installation can select this policy per admitted ticket before any claim. */
  readonly finalizeUnpublishedReview?: boolean | ((ticket: GenerationTicket) => boolean);
  /** A separately deployed capability may require an exact host review before
   * claiming a command. Ordinary unreviewed/retryable clients remain unchanged. */
  readonly requireGenerationReview?: (ticket: GenerationTicket) => boolean;
  /** @param phase - Stable operation name. @returns Optional explicitly parented observation. */
  readonly observe?: (phase: "generation.execute") => OperationObservation;
}

/**
 * Connect admitted public commands to bounded joint planning and the F11
 * publication barrier. Workers produce data only. Retrying a stale attempt
 * renews all reads and authority under the unchanged canonical command.
 */
export class GenerationCoordinator {
  /** Host cap on attempt renewal for one delivery. */
  private readonly maxAttempts: number;

  /**
   * @param protocol - Public admission, discovery and query boundary for this World.
   * @param journal - Authoritative writer used by the protocol.
   * @param execution - Trusted solver, provider and independent verification ports.
   * @param options - Host retry allowance and diagnostic context.
   */
  public constructor(
    private readonly protocol: WorldProtocol,
    private readonly journal: WorldJournal,
    private readonly execution: GenerationExecution,
    private readonly options: GenerationCoordinatorOptions = {},
  ) {
    this.maxAttempts = options.maxAttempts ?? 3;
    if (!Number.isSafeInteger(this.maxAttempts) || this.maxAttempts < 1)
      throw new RangeError("Expected positive generation attempt limit");
  }

  /**
   * Dispatch through the same entry for JSON and authored forms. Keep exact
   * JSON number lexemes across every retry, and capture a typed draft once
   * so its caller cannot change the intent while asynchronous work runs.
   * @param input - Draft or original wire JSON.
   * @param signal - Delivery lifetime. Aborting retires work; only host-authorized terminal cancellation writes a receipt.
   * @param review - Optional exact host-side approval, never silently renewed on a new base.
   * @returns Public facts, command progress, final committed outcome or classified unresolved evidence.
   */
  public async handle(
    input: unknown,
    signal: AbortSignal,
    review?: GenerationReview,
  ): Promise<GenerationResult> {
    const pin =
      review && Object.freeze({ head: review.head, view: review.view, hash: review.hash });
    let span: OperationObservation | undefined;
    try {
      span = this.options.observe?.("generation.execute");
    } catch {
      /* Diagnostics must not become an execution dependency. */
    }
    let count = 0;
    let outcome: "ok" | "error" = "error";
    let reason = "InternalError";
    try {
      signal.throwIfAborted();
      const source = typeof input === "string" ? input : canonicalJson(input);
      const delivery = {};
      const trace = decisionReporter(this.options.trace);
      const specialist = this.execution.specialist ?? "generation";
      while (count < this.maxAttempts) {
        signal.throwIfAborted();
        // The protocol rechecks authority and looks up any terminal receipt
        // before stale preconditions. Lost replies never repeat generation.
        const ticket = await this.protocol.handle(source);
        signal.throwIfAborted();
        if (ticket.kind !== "GenerationPending") {
          outcome = "ok";
          reason = ticket.kind;
          return ticket;
        }
        count++;
        const round = childObservation(span, "generation.attempt");
        let roundOutcome: "ok" | "error" = "error";
        let roundReason = "InternalError";
        try {
          const result = await this.execute(ticket, signal, delivery, round, trace, pin);
          if (result.kind === "Committed")
            trace?.({ specialist, phase: "resolution", outcome: "accepted" });
          if (result.kind === "Unresolved")
            trace?.({
              specialist,
              phase: "resolution",
              outcome: "unresolved",
              reason: result.reason,
            });
          outcome = "ok";
          reason = result.kind === "Unresolved" ? result.reason : result.kind;
          roundReason = reason;
          roundOutcome = "ok";
          return result;
        } catch (error) {
          if (error instanceof WorldFault) roundReason = error.code;
          // An exact client revision cannot be silently replaced. A writer
          // or observation refresh at the same revision remains eligible.
          const retrying = !pin && canRefresh(error, ticket);
          trace?.(
            {
              specialist,
              phase: "resolution",
              outcome: "rejected",
              reason: signal.aborted ? "Cancelled" : roundReason,
            },
            retrying,
          );
          if (!retrying) throw error;
        } finally {
          try {
            round?.finish(
              signal.aborted ? "cancelled" : roundOutcome,
              signal.aborted ? "Cancelled" : roundReason,
              {
                "scenurgy.world.revision": ticket.head.revision,
                "scenurgy.world.writer_epoch": ticket.head.writerEpoch,
              },
            );
          } catch {
            /* Trace processing cannot change the retry or publication decision. */
          }
        }
      }
      outcome = "ok";
      reason = "Stale";
      trace?.({ specialist, phase: "resolution", outcome: "unresolved", reason });
      return { kind: "Unresolved", reason: "Stale" };
    } catch (error) {
      if (error instanceof WorldFault) reason = error.code;
      throw error;
    } finally {
      try {
        span?.finish(
          signal.aborted ? "cancelled" : outcome,
          signal.aborted ? "Cancelled" : reason,
          {
            "scenurgy.generation.attempts": count,
          },
        );
      } catch {
        /* Preserve the command result if trace processing fails. */
      }
    }
  }

  /**
   * Execute one attempt without retaining any resident geometry on success or failure.
   * @param ticket - Current public command and stable identity.
   * @param signal - Delivery cancellation.
   * @param delivery - Lifetime key for work budgets shared across stale retries.
   * @param trace - Bounded reporter shared by stale attempts.
   * @param span - Parent generation observation.
   * @param review - Exact approval retained through admission and asynchronous verification.
   * @returns Receipt, active duplicate or result of planning and checked publication.
   */
  private async execute(
    ticket: GenerationTicket,
    signal: AbortSignal,
    delivery: object,
    span: OperationObservation | undefined,
    trace: GenerationAttemptContext["trace"],
    review?: GenerationReview,
  ): Promise<GenerationResult> {
    const snapshot = this.journal.snapshot();
    if (
      review &&
      (ticket.intent.hash !== review.hash ||
        ticket.intent.expectedRevision !== review.head.revision ||
        snapshot.head !== review.head ||
        snapshot.view !== review.view)
    )
      return { kind: "Unresolved", reason: "Stale" };
    requireSameBase(ticket.head, snapshot.head);
    if (!review && this.options.requireGenerationReview?.(ticket))
      throw new WorldFault("Unauthorized", "An exact review is required for this generation");
    const grant = this.execution.authorize(ticket, snapshot, delivery);
    if (grant === undefined)
      throw new WorldFault("Unauthorized", "No grant for generation execution");
    const policy = this.options.finalizeUnpublishedReview;
    const singleUse = review && (typeof policy === "function" ? policy(ticket) : policy);
    // Select host policy before claiming any identity. It cannot appear in
    // the wire command or turn an unreviewed delivery into a terminal one.
    signal.throwIfAborted();
    const begun = this.journal.begin(ticket.intent, grant, review?.head);
    if (begun.kind === "Active") return begun;
    if (begun.kind !== "Attempt") {
      const receipt = this.journal.receipt(ticket.intent.commandId);
      if (receipt === undefined) throw new Error("Finalized generation receipt is missing");
      return { kind: "GenerationFinalized", receipt };
    }
    const { attempt } = begun;
    const retire = () => {
      try {
        if (
          review &&
          singleUse &&
          attempt.head === review.head &&
          this.journal.head() === review.head &&
          this.journal.read() === review.view
        ) {
          const { world, timeline, commandId } = attempt.intent;
          this.protocol.cancelGeneration(
            attempt.intent,
            { world, timeline, commandId, writerEpoch: attempt.head.writerEpoch },
            attempt,
          );
        }
      } catch (error) {
        // Re-entrant instrumentation can rotate the writer or the exact
        // attempt at the cancellation barrier. Leave the replacement alone.
        if (
          !(error instanceof WorldFault) ||
          !["StaleWriter", "StaleRevision", "StaleObservation"].includes(error.code)
        )
          throw error;
      } finally {
        this.journal.cancel(attempt);
      }
    };
    signal.addEventListener("abort", retire, { once: true });
    try {
      requireSameBase(snapshot.head, attempt.head);
      signal.throwIfAborted();
      const specialist = this.execution.specialist ?? "generation";
      trace?.({ specialist, phase: "specialist", outcome: "started" });
      let checked: { readonly proposal: Proposal; readonly handle: Prepared } | undefined;
      /** @param proposal - Delta for this exact attempt.
       * @param continueOnRejection - Whether the caller has budgeted alternative trials.
       * @returns Approval or an independently reported refusal, never a writer handle. */
      const prepare = async (
        proposal: Proposal,
        continueOnRejection: boolean,
      ): Promise<true | GenerationUnresolved> => {
        let verified: GenerationVerification | undefined;
        try {
          const handle = await this.journal.prepare(attempt, proposal, async (candidate) => {
            const evidence = await this.execution.verify(candidate, context);
            verified = evidence;
            trace?.({
              specialist,
              phase: "verification",
              outcome:
                evidence === true
                  ? "verified"
                  : evidence === false || evidence.reason === "RejectedAssignment"
                    ? "rejected"
                    : "unresolved",
              ...(typeof evidence !== "boolean" && { reason: evidence.reason }),
            });
            return evidence === true;
          });
          checked = { proposal, handle };
          return true;
        } catch (error) {
          // A malformed proposal or verifier exception is an execution fault.
          // Only a verdict returned from the trusted verifier can classify a
          // validly prepared trial. A writer fence always wins, even after a refusal.
          if (error instanceof WorldFault && error.code === "InvalidProposal") {
            if (verified !== undefined && typeof verified !== "boolean") return verified;
            if (continueOnRejection && verified === false)
              return { kind: "Unresolved", reason: "RejectedAssignment" };
          }
          throw error;
        }
      };
      const context: GenerationAttemptContext = {
        ...(trace && { trace }),
        delivery,
        ticket,
        attempt,
        snapshot,
        signal,
        checkCandidate: (proposal) => prepare(proposal, true),
        ...(span === undefined
          ? {}
          : { observe: (phase: string) => childObservation(span, phase) }),
      };
      const plan = await this.execution.solve(context);
      signal.throwIfAborted();
      if (plan.kind === "Unresolved") {
        requireSameBase(attempt.head, this.journal.head());
        return plan;
      }
      // An alternative search already verified the winning frozen journal delta.
      // A direct execution still goes through the same verifier here.
      if (checked?.proposal !== plan.proposal) {
        const verdict = await prepare(plan.proposal, false);
        signal.throwIfAborted();
        if (verdict !== true) return verdict;
      }
      signal.throwIfAborted();
      if (!checked) throw Error("Missing prepared generation proposal");
      const outcome = this.journal.commit(checked.handle, review?.head);
      try {
        const reported = this.execution.committed?.(outcome, context);
        if (reported)
          void reported.catch(() => {
            /* An asynchronous observer may also fail. */
          });
      } catch {
        /* Losing diagnostic evidence cannot change a stored receipt or trigger a retry. */
      }
      return { kind: "Committed", outcome };
    } finally {
      signal.removeEventListener("abort", retire);
      // This covers cancellation even when a caller stopped during the
      // claim barrier, before the solve callback acquired context. After
      // successful publication the changed head keeps its receipt intact.
      retire();
    }
  }
}

/**
 * @param parent - Optional parent observation supplied by the composition root.
 * @param phase - Stable operation name.
 * @returns Child observation when diagnostics are available.
 */
function childObservation(
  parent: OperationObservation | undefined,
  phase: string,
): OperationObservation | undefined {
  try {
    return parent?.child(phase);
  } catch {
    return undefined;
  }
}

/**
 * @param expected - Head used for reading and authorizing work.
 * @param current - Current journal head.
 * @throws A classified fence fault. Pure receipt order does not change read facts.
 */
function requireSameBase(expected: WorldHead, current: WorldHead): void {
  if (
    current.world !== expected.world ||
    current.timeline !== expected.timeline ||
    current.writerEpoch !== expected.writerEpoch
  )
    throw new WorldFault("StaleWriter", "Generation writer identity changed");
  if (current.revision !== expected.revision || current.catalog !== expected.catalog)
    throw new WorldFault("StaleRevision", "Generation read base changed");
}

/**
 * @param error - Original planning or writer failure.
 * @param ticket - Admitted request including any exact client precondition.
 * @returns Whether an unchanged delivery can safely start fresh work.
 */
function canRefresh(error: unknown, ticket: GenerationTicket): boolean {
  if (!(error instanceof WorldFault)) return false;
  return (
    error.code === "StaleWriter" ||
    error.code === "StaleObservation" ||
    (error.code === "StaleRevision" && ticket.intent.expectedRevision === undefined)
  );
}
