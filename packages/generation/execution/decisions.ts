/** A live planning observation, separate from authoritative events and successful rule effects. */
export interface GenerationDecision {
  readonly phase:
    | "expansion"
    | "providers"
    | "specialist"
    | "verification"
    | "resolution"
    | "limit";
  readonly outcome:
    | "considered"
    | "rejected"
    | "accepted"
    | "unresolved"
    | "started"
    | "verified"
    | "truncated";
  readonly specialist: string;
  /** One-based attempt within the joint provider search, including unsuccessful candidates. */
  readonly branch?: number;
  readonly reason?: string;
  readonly offers?: readonly {
    readonly role: string;
    readonly provider: string;
    readonly type: string;
  }[];
  readonly detail?: unknown;
}

/** @param observer - Untrusted read-only diagnostics. @returns A detached per-delivery observer.
 * Reserve the last two observations for independent verification and the receipt. Even when the
 * search is expensive an observer can neither grow the log indefinitely nor reject the World. */
export function decisionReporter(observer?: (event: GenerationDecision) => unknown) {
  if (!observer) return undefined;
  let count = 0;
  let pendingCheck: GenerationDecision | undefined;
  const emit = (event: GenerationDecision) => {
    if (count >= 128) return;
    count++;
    try {
      void Promise.resolve(observer(structuredClone(event))).catch(() => {});
    } catch {
      // A detached explanation is optional, including when cloning diagnostics fails.
    }
  };
  return (event: GenerationDecision, retrying = false) => {
    if (count < 125) {
      emit(event);
      return;
    }
    // A verified candidate may still lose the publication race. After truncation,
    // buffer its check until we know whether this particular attempt is terminal.
    if (event.phase === "verification") {
      pendingCheck = event;
      return;
    }
    if (event.phase === "resolution" && !retrying) {
      if (pendingCheck) emit(pendingCheck);
      emit(event);
      return;
    }
    pendingCheck = undefined;
    if (count === 125) emit({ phase: "limit", outcome: "truncated", specialist: event.specialist });
  };
}
