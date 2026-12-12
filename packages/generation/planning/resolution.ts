import { searchProviderAlternatives, strongerTrialFailure } from "@scenurgy/solver";
import type { ProviderTrial } from "@scenurgy/solver";
import type {
  Attempt,
  CheckedProposal,
  CommandOutcome,
  GenerationTicket,
  MutationGrant,
  Proposal,
} from "@scenurgy/world";
import type {
  GenerationAttemptContext,
  GenerationExecution,
  GenerationSnapshot,
  GenerationUnresolved,
} from "../execution/coordinator";

type Reason = GenerationUnresolved["reason"];
interface Offer {
  readonly role: string;
  readonly provider: string;
  readonly type: string;
  readonly cost?: number;
}

/** An installation may expose multiple mutually exclusive symbolic closures. The writer
 * grants them separately. A failed closure never grants a union of its siblings' rights. */
export interface Alternatives<Branch> {
  readonly branches: readonly Branch[];
  readonly reason?: Reason | undefined;
}

/** Domain-specific operations for one bounded search, without control over publication,
 * iteration order, trial debits, refreshes or the previous candidate's proof. */
export interface ResolutionPorts<
  Row extends Offer,
  Branch extends { readonly domains: readonly (readonly Row[])[] },
  Setup,
  Proof extends { readonly proposal: Proposal; readonly workflow?: unknown },
> {
  readonly specialist: string;
  readonly maxTrials: number;
  readonly traversal?: "ordered" | "spread";
  /** Regenerate symbolic options from this revision only. */
  expand(
    ticket: GenerationTicket,
    snapshot: GenerationSnapshot,
    delivery: object,
  ): Alternatives<Branch>;
  /** The undefined case is an empty authorization for a failed expansion. */
  grant(branch: Branch | undefined, ticket: GenerationTicket): MutationGrant;
  /** Prepare shared immutable inputs, including any independent readback, once per attempt. */
  begin(context: GenerationAttemptContext, first: Branch): Promise<ProviderTrial<Setup>>;
  /** No writer is provided. Return only a detached candidate and branch-specific evidence. */
  evaluate(
    context: GenerationAttemptContext,
    branch: Branch,
    rows: readonly Row[],
    setup: Setup,
  ): Promise<ProviderTrial<Proof>>;
  /** Validate the joined writer view, even if the worker already checked its candidate. */
  verify(
    candidate: CheckedProposal,
    context: GenerationAttemptContext,
    proof: Proof,
  ): boolean | Promise<boolean>;
  committed?(
    outcome: CommandOutcome,
    context: GenerationAttemptContext,
    proof: Proof,
  ): void | Promise<void>;
  /** Read-only prepared branches can recheck existing owners with no genesis trial grant. */
  readonly retained?: (branch: Branch) => boolean;
  readonly operation?: (first: Branch) => string;
  readonly metrics?: (
    last: Branch,
    branches: readonly Branch[],
    trials: number,
    proof?: Proof,
  ) => Record<string, number>;
}

/** @param ports - Independently installed pack operations.
 * @returns Coordinator execution for a joint logical and physical search. Delivery identities
 * outlive a stale attempt, while the winning witness is usable only on its own fenced handle.
 */
export function resolveAlternatives<
  Row extends Offer,
  Branch extends { readonly domains: readonly (readonly Row[])[] },
  Setup,
  Proof extends { readonly proposal: Proposal; readonly workflow?: unknown },
>(ports: ResolutionPorts<Row, Branch, Setup, Proof>): GenerationExecution {
  if (!Number.isSafeInteger(ports.maxTrials) || ports.maxTrials < 0)
    throw new RangeError("Invalid joint trial limit");
  const plans = new WeakMap<GenerationTicket, Alternatives<Branch>>();
  const spent = new WeakMap<object, number>();
  const witnesses = new WeakMap<Attempt, Proof>();
  const { specialist } = ports;
  return {
    specialist,
    authorize(ticket, snapshot, delivery) {
      const plan = ports.expand(ticket, snapshot, delivery);
      plans.set(ticket, plan);
      const first = ports.grant(plan.branches[0], ticket);
      if (plan.branches.length < 2) return first;
      return {
        ...first,
        alternatives: plan.branches.slice(1).map((branch) => ports.grant(branch, ticket)),
      };
    },
    async solve(context) {
      const { ticket, attempt, signal, trace } = context;
      const plan = plans.get(ticket);
      const first = plan?.branches[0];
      trace?.({
        specialist,
        phase: "expansion",
        outcome: first ? "considered" : "unresolved",
        detail: { alternatives: plan?.branches.length ?? 0 },
        ...(plan?.reason && { reason: plan.reason }),
      });
      if (!plan || !first)
        return { kind: "Unresolved", reason: plan?.reason ?? "IncompleteContext" };
      const key = context.delivery ?? attempt;
      const span = context.observe?.(ports.operation?.(first) ?? "generation.resolve");
      let last = first,
        trials = 0;
      let reason: Reason | undefined;
      try {
        const setup = await ports.begin(context, first);
        signal.throwIfAborted();
        if (setup.kind === "Unresolved") {
          reason = setup.reason;
          return setup;
        }
        let pending = plan.reason ?? "RejectedAssignment";
        for (const [index, branch] of plan.branches.entries()) {
          last = branch;
          const retained = ports.retained?.(branch) ?? false;
          const remaining = ports.maxTrials - (spent.get(key) ?? 0);
          const budget =
            ports.traversal === "spread"
              ? Math.ceil(remaining / (plan.branches.length - index))
              : remaining;
          if (retained && branch.domains.length)
            throw Error("Readback cannot request new providers");
          const result = await searchProviderAlternatives<Row, Proof>(
            branch.domains,
            retained ? 1 : budget,
            signal,
            async (rows) => {
              if (!retained) spent.set(key, (spent.get(key) ?? 0) + 1);
              const ordinal = ++trials;
              trace?.({
                specialist,
                phase: "providers",
                branch: ordinal,
                outcome: "considered",
                detail: { alternative: index + 1, retained },
                offers: rows.map(({ role, provider, type }) => ({ role, provider, type })),
              });
              const checked = await ports.evaluate(context, branch, rows, setup.value);
              signal.throwIfAborted();
              trace?.({
                specialist,
                phase: "specialist",
                branch: ordinal,
                ...(checked.kind === "Witness"
                  ? {
                      outcome: "accepted",
                      ...(checked.value.workflow !== undefined && {
                        detail: checked.value.workflow,
                      }),
                    }
                  : {
                      outcome: checked.reason === "RejectedAssignment" ? "rejected" : "unresolved",
                      reason: checked.reason,
                    }),
              });
              if (checked.kind === "Unresolved" || !context.checkCandidate) return checked;
              // The writer independently verifies the reduced post-state against this
              // trial's evidence. Retiring the evidence on failure prevents any later
              // verification or diagnostic from treating it as the winning branch.
              witnesses.set(attempt, checked.value);
              let accepted = false;
              try {
                accepted = await context.checkCandidate(checked.value.proposal);
                return accepted ? checked : { kind: "Unresolved", reason: "RejectedAssignment" };
              } finally {
                if (!accepted) witnesses.delete(attempt);
              }
            },
            ports.traversal,
          );
          if (result.kind === "Witness") {
            witnesses.set(attempt, result.value);
            return { kind: "Candidate", proposal: result.value.proposal };
          }
          pending = strongerTrialFailure(pending, result.reason);
          if (pending === "Stale" || (!retained && (spent.get(key) ?? 0) >= ports.maxTrials)) {
            if (index + 1 < plan.branches.length)
              pending = strongerTrialFailure(pending, "BudgetExceeded");
            break;
          }
        }
        reason = pending;
        return { kind: "Unresolved", reason };
      } finally {
        if (span) {
          try {
            const proof = witnesses.get(attempt);
            span.finish(
              signal.aborted ? "cancelled" : proof ? "ok" : "error",
              reason ?? (proof ? "Measured" : "InternalError"),
              ports.metrics?.(last, plan.branches, trials, proof) ?? {
                "scenurgy.generation.trials": trials,
              },
            );
          } catch {
            /* Telemetry must not change a solver outcome. */
          }
        }
      }
    },
    verify(candidate, context) {
      const proof = witnesses.get(context.attempt);
      return !!proof && ports.verify(candidate, context, proof);
    },
    committed(outcome, context) {
      const proof = witnesses.get(context.attempt);
      if (proof) return ports.committed?.(outcome, context, proof);
    },
  };
}
