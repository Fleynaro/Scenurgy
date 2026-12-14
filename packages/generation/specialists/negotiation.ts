import { strongerTrialFailure, type ProviderTrial } from "@scenurgy/solver";
import type { OperationObservation } from "@scenurgy/telemetry";
import type { GenerationUnresolved } from "../execution/coordinator";

type Reason = GenerationUnresolved["reason"];

/** A scoped resource has one *observed remaining* capacity, never a capacity per consumer. */
export interface ResourceClaim {
  /** Stable frame/owner/port key, shared by all uses of this particular resource. */
  readonly key: string;
  /** Positive integer units. The installation defines what one unit measures. */
  readonly units: number;
}

/** Direct read dependencies can depend on the currently measured upstream evidence. */
export type SpecialistFeedback<Value> =
  | { readonly kind: "Needs"; readonly reads: readonly string[] }
  | { readonly kind: "Produced"; readonly value: Value; readonly claims?: readonly ResourceClaim[] }
  | GenerationUnresolved;

/** A single finite realization. Closures capture only immutable projections for this attempt.
 * These synchronous ports run in the compute worker, with no nested queue or writer access. */
export interface SpecialistMethod<Value> {
  /** Unique producer/parameter variant within a job. */
  readonly id: string;
  /** Prefer lower costs. Cost cannot override an unmet hard demand. */
  readonly cost: number;
  /** Direct, scoped producer keys required by this method before it can run.
   * Other alternatives for the same goal may have different prerequisites. */
  readonly reads?: readonly string[];
  /** @param inputs - Declared witnesses and any additional reads obtained during this branch.
   * @returns A detached result, a demand for further evidence or an exact branch refusal. */
  readonly propose: (inputs: ReadonlyMap<string, Value>) => SpecialistFeedback<Value>;
  /** @param value - Selected output. @param inputs - Direct evidence for this specific branch.
   * @returns Independent local acceptance, or a classified refusal. */
  readonly verify: (
    value: Value,
    inputs: ReadonlyMap<string, Value>,
  ) => true | GenerationUnresolved;
}

/** Detached choices. The receiving host still owns final verification and F11 admission. */
export interface JointSolution<Value> {
  /** Scoped job key to the realized method ID. */
  readonly choices: ReadonlyMap<string, string>;
  /** Includes dynamically reached dependencies only on the winning branch. */
  readonly values: ReadonlyMap<string, Value>;
  /** Aggregate claims against the observed resource snapshot. */
  readonly usage: ReadonlyMap<string, number>;
}

/** A bounded, revision-local network. Solver counters can also debit a delivery-wide budget. */
export interface SpecialistNetwork<Value> {
  /** Demanded operation keys, already qualified by the caller's frame, scope and operands. */
  readonly goals: readonly string[];
  /** @param key - One admitted demand. @returns Trusted finite implementations, or none. */
  readonly methods: (key: string) => readonly SpecialistMethod<Value>[];
  /** @param key - Named resource. @returns Known free units, or undefined for incomplete evidence. */
  readonly available?: (key: string) => number | undefined;
  /** Joint checks can invalidate earlier choices, including independent sibling jobs.
   * @param solution - All transitive witnesses. @returns Approval or the branch-specific gap. */
  readonly check: (solution: JointSolution<Value>) => true | GenerationUnresolved;
  /** Charge alternatives, reads, activations, claims and checks, including failed rebuilds. */
  readonly maxWork: number;
  /** Optional cumulative worker accounting, e.g. a shared spatial probe budget. */
  readonly debit?: (units: number) => void;
  readonly signal?: AbortSignal;
  /** @returns Whether the authoritative assumptions are still current. */
  readonly current?: () => boolean;
  /** Attempt-local records, never fed back to the solver as authoritative evidence. */
  readonly trace?: (event: {
    job: string;
    method?: string;
    reason?: Reason;
    branch: number;
  }) => void;
  readonly observe?: (
    phase: "generation.specialists.negotiate",
  ) => OperationObservation | undefined;
}

interface Frame<Value> {
  readonly key: string;
  readonly method: SpecialistMethod<Value>;
  readonly inputs: Map<string, Value>;
  pending: string[];
}

const failure = (reason: Reason): GenerationUnresolved => ({ kind: "Unresolved", reason });

/**
 * Explore a branch-dependent AND/OR graph without materializing a Cartesian product. One
 * path digit is allocated on first demand for an identity. Further consumers see the same
 * outcome and pay against the same port. Changing a digit discards every dependent digit,
 * provisional read and reservation. Nothing is cached across revisions.
 * @param network - Closed installation and immutable snapshot of the current attempt.
 * @returns First verified joint realization or the strongest unresolved classification.
 */
export function negotiateSpecialists<Value>(
  network: SpecialistNetwork<Value>,
): ProviderTrial<JointSolution<Value>> & { readonly work: number; readonly branches: number } {
  if (!Number.isSafeInteger(network.maxWork) || network.maxWork < 0)
    throw RangeError("Invalid joint planning quota");
  let work = 0,
    branches = 0;
  const path: number[] = [];
  const domains = new Map<string, readonly SpecialistMethod<Value>[]>();
  const exhausted = Error("Joint budget"),
    stale = Error("Stale evidence");
  let status: Reason | "Witness" | "Error" = "Error";
  let span: OperationObservation | undefined;
  try {
    span = network.observe?.("generation.specialists.negotiate");
  } catch {
    /* Optional sink. */
  }
  /** Check before sorting, invoking or allocating from a provider-sized list. */
  function spend(units = 1) {
    network.signal?.throwIfAborted();
    if (network.current?.() === false) {
      status = "Stale";
      throw stale;
    }
    if (network.maxWork - work < units) {
      status = "BudgetExceeded";
      throw exhausted;
    }
    work += units;
    network.debit?.(units);
  }
  /** @param reads - Declared or newly requested producer keys.
   * @param known - This consumer's verified direct inputs.
   * @returns New keys in reverse canonical order for the traversal stack.
   * Charge duplicate reads before deduplication to bound provider declarations. */
  function unread(reads: readonly string[], known: ReadonlyMap<string, Value>): string[] {
    spend(reads.length);
    return [...new Set(reads)]
      .filter((key) => !known.has(key))
      .sort()
      .reverse();
  }
  /** @param job - Selected effect. @param method - Chosen operation. @param reason - Optional rejection. */
  function report(job: string, method?: string, reason?: Reason) {
    try {
      network.trace?.({
        job,
        ...(method && { method }),
        ...(reason && { reason }),
        branch: branches,
      });
    } catch {
      /* Diagnostics cannot grant a witness or suppress a rejection. */
    }
  }
  /** @param radices - Choices reached under this exact prefix. @returns Complete proof or refusal. */
  function attempt(radices: number[]): ProviderTrial<JointSolution<Value>> {
    const choices = new Map<string, string>(),
      values = new Map<string, Value>();
    const usage = new Map<string, number>();
    const stack: Frame<Value>[] = [];
    let root = 0;
    const reject = (key: string, refusal: GenerationUnresolved) => {
      report(key, choices.get(key), refusal.reason);
      return refusal;
    };
    while (root < roots.length || stack.length) {
      spend();
      const frame = stack.at(-1);
      const key = frame ? frame.pending.at(-1) : roots[root++];
      if (key !== undefined) {
        if (frame) frame.pending.pop();
        if (values.has(key)) {
          if (frame) frame.inputs.set(key, values.get(key) as Value);
          continue;
        }
        // A read into the active stack is an ungrounded cycle. A different method
        // may break it. A genuine cyclic numerical solve must be one bounded method.
        if (choices.has(key)) return reject(key, failure("Unsupported"));
        let methods = domains.get(key);
        if (!methods) {
          const rows = network.methods(key);
          spend(rows.length);
          if (
            rows.some((m) => !m.id || !Number.isFinite(m.cost)) ||
            new Set(rows.map((m) => m.id)).size !== rows.length
          )
            throw RangeError("Invalid alternative domain for " + key);
          methods = [...rows].sort(
            (a, b) => a.cost - b.cost || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
          );
          domains.set(key, methods);
        }
        if (!methods.length) return reject(key, failure("Unsupported"));
        const method = methods[path[radices.length] ?? 0];
        if (!method) throw Error("Unstable joint domain");
        radices.push(methods.length);
        report(key, method.id);
        choices.set(key, method.id);
        const inputs = new Map<string, Value>();
        stack.push({ key, method, inputs, pending: unread(method.reads ?? [], inputs) });
        continue;
      }
      if (!frame) throw Error("Missing job");
      const output = frame.method.propose(frame.inputs);
      if (output.kind === "Unresolved") return reject(frame.key, output);
      if (output.kind === "Needs") {
        // A producer repeating only known inputs cannot advance this branch.
        frame.pending = unread(output.reads, frame.inputs);
        if (!frame.pending.length) return reject(frame.key, failure("IncompleteContext"));
        continue;
      }
      spend(1 + (output.claims?.length ?? 0));
      const valid = frame.method.verify(output.value, frame.inputs);
      if (valid !== true) return reject(frame.key, valid);
      for (const { key, units } of output.claims ?? []) {
        const capacity = network.available?.(key);
        if (capacity === undefined) return reject(frame.key, failure("IncompleteContext"));
        if (
          !Number.isSafeInteger(capacity) ||
          capacity < 0 ||
          !Number.isSafeInteger(units) ||
          units <= 0
        )
          throw RangeError("Invalid resource accounting");
        const previous = usage.get(key) ?? 0;
        if (units > capacity - previous) return reject(frame.key, failure("RejectedAssignment"));
        usage.set(key, previous + units);
      }
      values.set(frame.key, output.value);
      stack.pop();
      stack.at(-1)?.inputs.set(frame.key, output.value);
    }
    spend();
    const value = { choices, values, usage };
    const checked = network.check(value);
    return checked === true ? { kind: "Witness", value } : reject("joint", checked);
  }
  let roots: string[] = [];
  try {
    spend(network.goals.length);
    roots = [...new Set(network.goals)].sort();
    let pending: Reason = "RejectedAssignment";
    for (;;) {
      const radices: number[] = [];
      branches++;
      const trial = attempt(radices);
      spend(0);
      if (trial.kind === "Witness" || trial.reason === "Stale") {
        status = trial.kind === "Witness" ? "Witness" : trial.reason;
        return { ...trial, work, branches };
      }
      pending = strongerTrialFailure(pending, trial.reason);
      // Carry only through explored digits. Conditional reads that disappear
      // in another branch never constrain its feasible alternatives.
      let i = radices.length - 1;
      while (i >= 0 && (path[i] ?? 0) + 1 >= (radices[i] ?? 0)) i--;
      if (i < 0) {
        status = pending;
        return { ...failure(pending), work, branches };
      }
      path.length = i + 1;
      path[i] = (path[i] ?? 0) + 1;
    }
  } catch (error) {
    if (error !== exhausted && error !== stale) throw error;
    return { ...failure(error === stale ? "Stale" : "BudgetExceeded"), work, branches };
  } finally {
    try {
      span?.finish(
        network.signal?.aborted ? "cancelled" : status === "Witness" ? "ok" : "error",
        status,
        {
          "scenurgy.specialists.work": work,
          "scenurgy.specialists.branches": branches,
        },
      );
    } catch {
      /* Export is independent of publication. */
    }
  }
}
