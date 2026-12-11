import type { OperationObservation } from "@scenurgy/telemetry";
import type { GenerationUnresolved } from "../execution/coordinator";
import { defaultLimits, planSpecialists } from "./specialist-graph";
import type {
  SpecialistGraphLimits,
  SpecialistGraphResult,
  SpecialistGroup,
  SpecialistJob,
} from "./specialist-graph";

type Output<Value> = { readonly kind: "Produced"; readonly value: Value };
type Demand = { readonly kind: "Needs"; readonly reads: readonly string[] };
type MaybeAsync<T> = T | Promise<T>;
type Plan = Extract<SpecialistGraphResult, { kind: "Planned" }>;

/** A specialist can suspend for new reads before it has produced any evidence. */
export type SpecialistReply<Value> = Output<Value> | Demand | GenerationUnresolved;

/** Only declared direct reads from this attempt, in stable producer order. */
export interface SpecialistInputs<Value> {
  /** Stable direct inputs. The caller retains ownership of each immutable value. */
  readonly inputs: ReadonlyMap<string, Value>;
  /** Same cooperative lifetime as the parent attempt. */
  readonly signal: AbortSignal;
}

/** Trusted host port. Return immutable evidence and release any worker slot before requesting reads. */
export interface SpecialistTask<Value> extends SpecialistJob {
  /** @param context - Current direct inputs and attempt lifetime. @returns Evidence, feedback or refusal. */
  readonly run: (context: SpecialistInputs<Value>) => MaybeAsync<SpecialistReply<Value>>;
}

/** Attempt-local ports. None of these callbacks may come from a director or from worker data. */
export interface SpecialistExecutionOptions<Value> {
  /** Cancellation from the host that submitted this projection. */
  readonly signal: AbortSignal;
  /** @returns Whether the original revision, writer and host context still authorize work. */
  readonly current: () => boolean;
  /** Maximum concurrent component calls. Defaults to one. */
  readonly parallelism?: number;
  /** Job invocations including resumed consumers and every member of a joint solve. */
  readonly maxRuns?: number;
  /** Maximum graph rebuilds after the initial projection. */
  readonly maxReplans?: number;
  /** Maximum final closure including the reads of discovered jobs. */
  readonly limits?: SpecialistGraphLimits;
  /** @param key - New prerequisite of a suspended task.
   * @returns Trusted producer for this exact key, including its own reads, if installed. */
  readonly resolve?: (key: string) => SpecialistTask<Value> | undefined;
  /** @param members - Entire cyclic component, including every internal edge.
   * @param context - Only its external inputs.
   * @returns One complete set of joint outputs or a refusal. The solver owns its internal work cap. */
  readonly joint?: (
    members: readonly SpecialistJob[],
    context: SpecialistInputs<Value>,
  ) => MaybeAsync<Output<ReadonlyMap<string, Value>> | GenerationUnresolved>;
  /** @param phase - Stable operation name. @returns Optional attempt observation. */
  readonly observe?: (phase: "generation.specialists.execute") => OperationObservation | undefined;
}

/** No partial results cross a failure, cancellation or freshness boundary. */
export type SpecialistExecutionResult<Value> =
  | {
      readonly kind: "Complete";
      /** Exactly one value per initial or discovered job. */
      readonly values: ReadonlyMap<string, Value>;
      /** Member invocations, including every suspension and its resume. */
      readonly runs: number;
      /** Additional graph compilations after the initial one. */
      readonly replans: number;
    }
  | GenerationUnresolved;

const incomplete = Object.freeze({ kind: "Unresolved", reason: "IncompleteContext" } as const);
const exhausted = Object.freeze({ kind: "Unresolved", reason: "BudgetExceeded" } as const);
const stale = Object.freeze({ kind: "Unresolved", reason: "Stale" } as const);

/** @param value - An indexed key, group or job guaranteed by the compiled plan.
 * @returns This entry, failing closed on an implementation error. */
function required<T>(value: T | undefined): T {
  if (value === undefined) throw Error("Missing planned specialist");
  return value;
}

/** @param keys - Exact declared reads in delivery order.
 * @param values - Evidence table. An opaque value can itself be undefined.
 * @returns A private projection, or no inputs if any declaration lacks evidence. */
function project<Value>(keys: readonly string[], values: ReadonlyMap<string, Value>) {
  const result = new Map<string, Value>();
  for (const key of keys) {
    if (!values.has(key)) return undefined;
    result.set(key, values.get(key) as Value);
  }
  return result;
}

/** @param plan - Immutable acyclic component graph.
 * @yields Stable topological layers. Each dependent enters once, after all of its inputs. */
function* layers(plan: Plan): Generator<SpecialistGroup[]> {
  const groups = new Map(plan.groups.map((group) => [group.key, group]));
  const remaining = new Map(plan.groups.map((group) => [group.key, group.prerequisites.length]));
  let ready = plan.ready;
  while (ready.length) {
    const layer = ready.map((key) => required(groups.get(key)));
    yield layer;
    const next: string[] = [];
    for (const group of layer) {
      for (const key of group.dependents) {
        const left = required(remaining.get(key)) - 1;
        remaining.set(key, left);
        if (!left) next.push(key);
      }
    }
    ready = next.sort();
  }
}

/** Snapshot structural inputs only. Opaque evidence belongs to the attempt's trusted ports.
 * @param task - Validated or size-bounded producer. @returns Detached declaration. */
function capture<Value>({ key, reads, run }: SpecialistTask<Value>): SpecialistTask<Value> {
  return { key, reads: [...reads].sort(), run };
}

/** @param tasks - Current private projection.
 * @param consumer - Suspended job that can still change its own prerequisites.
 * @param reads - Requested additions, charged before deduplication.
 * @param limits - Total closure caps.
 * @param budget - Remaining reads shared by every wave and discovered producer.
 * @param options - Current lifetime and resolver for previously unknown producer keys.
 * @returns A classified refusal if expansion cannot close under those limits. */
function expand<Value>(
  tasks: Map<string, SpecialistTask<Value>>,
  consumer: string,
  reads: readonly string[],
  limits: SpecialistGraphLimits,
  budget: { reads: number },
  options: SpecialistExecutionOptions<Value>,
): GenerationUnresolved | undefined {
  const task = required(tasks.get(consumer));
  if (reads.length > budget.reads || reads.some((key) => key.length > limits.maxKeyUnits))
    return exhausted;
  const prior = new Set(task.reads);
  if (!reads.some((key) => !prior.has(key))) return incomplete;
  const pending = [...reads].sort();
  tasks.set(consumer, { ...task, reads: [...task.reads, ...pending].sort() });
  budget.reads -= reads.length;
  // Extend the producer closure iteratively. Back edges remain visible to the SCC pass.
  for (const key of pending) {
    if (tasks.has(key)) continue;
    if (tasks.size >= limits.maxJobs) return exhausted;
    // A resolver may itself observe revocation. Do not walk another dependency
    // into a revoked context, even within this synchronous closure pass.
    options.signal.throwIfAborted();
    if (!options.current()) return stale;
    const next = key && options.resolve?.(key);
    if (!next || next.key !== key) return incomplete;
    if (
      next.reads.length > budget.reads ||
      next.reads.some((read) => read.length > limits.maxKeyUnits)
    )
      return exhausted;
    budget.reads -= next.reads.length;
    const producer = capture(next);
    tasks.set(key, producer);
    for (const read of producer.reads) pending.push(read);
  }
  return undefined;
}

/** @param group - Ready job or complete feedback component.
 * @param tasks - Captured task declarations.
 * @param values - Completed upstream evidence.
 * @param options - Attempt fence and explicit cyclic solver.
 * @returns All outputs for the group, new reads of a singleton, or a refusal. */
async function dispatch<Value>(
  group: SpecialistGroup,
  tasks: ReadonlyMap<string, SpecialistTask<Value>>,
  values: ReadonlyMap<string, Value>,
  options: SpecialistExecutionOptions<Value>,
): Promise<SpecialistReply<ReadonlyMap<string, Value>>> {
  const { signal, current, joint } = options;
  signal.throwIfAborted();
  if (!current()) return stale;
  const members = group.jobs.map((key) => ({ key, reads: [...required(tasks.get(key)).reads] }));
  const keys = new Set(members.flatMap((member) => member.reads));
  for (const member of group.jobs) keys.delete(member);
  const inputs = project([...keys].sort(), values);
  if (!inputs) return incomplete;
  if (group.cyclic) {
    if (!joint) return { kind: "Unresolved", reason: "Unsupported" };
    const result = await joint(members, { signal, inputs });
    if (result.kind === "Unresolved") return result;
    if (result.value.size !== group.jobs.length) return incomplete;
    const outputs = project(group.jobs, result.value);
    return outputs ? { kind: "Produced", value: outputs } : incomplete;
  }
  const result = await required(tasks.get(group.key)).run({ signal, inputs });
  return result.kind === "Produced"
    ? { kind: "Produced", value: new Map([[group.key, result.value]]) }
    : result;
}

/**
 * Execute a resolved projection for one immutable attempt. Components in the same layer may run
 * together, but all observations are consumed in key order. Discovered reads only extend a
 * suspended consumer, so already completed producers remain valid across replans.
 * @param initial - Closed declarations from the trusted host.
 * @param options - Cooperative cancellation, freshness fence, budgets and optional joint solver.
 * @returns Stable detached evidence for the whole projection, or a retryable refusal.
 * @throws On cancellation, invalid host limits or a failed port, after draining the active batch.
 */
export async function executeSpecialists<Value>(
  initial: readonly SpecialistTask<Value>[],
  options: SpecialistExecutionOptions<Value>,
): Promise<SpecialistExecutionResult<Value>> {
  const { signal, current, parallelism = 1, maxRuns = 4096, maxReplans = 8 } = options;
  const limits = { ...(options.limits ?? defaultLimits) };
  if (
    !Number.isSafeInteger(parallelism) ||
    parallelism < 1 ||
    !Number.isSafeInteger(maxRuns) ||
    maxRuns < 0 ||
    !Number.isSafeInteger(maxReplans) ||
    maxReplans < 0
  )
    throw new RangeError("Invalid specialist execution budget");
  let runs = 0,
    replans = 0;
  let span: OperationObservation | undefined;
  try {
    span = options.observe?.("generation.specialists.execute");
  } catch {
    // The attempt owns diagnostics independently of specialist results.
  }
  let result: SpecialistExecutionResult<Value> | undefined;
  try {
    result = await execute();
    signal.throwIfAborted();
    if (!current()) result = stale;
    return result;
  } finally {
    try {
      span?.finish(
        signal.aborted ? "cancelled" : result ? "ok" : "error",
        signal.aborted
          ? "Cancelled"
          : result?.kind === "Unresolved"
            ? result.reason
            : (result?.kind ?? "InternalError"),
        { "scenurgy.specialists.runs": runs, "scenurgy.specialists.replans": replans },
      );
    } catch {
      // A broken observer must not discard evidence or replace the original exception.
    }
  }

  /** @returns All outputs from this one execution, never a partial prefix. */
  async function execute(): Promise<SpecialistExecutionResult<Value>> {
    signal.throwIfAborted();
    if (!current()) return stale;
    let graph = planSpecialists(initial, { limits });
    if (graph.kind !== "Planned") return graph.kind === "BudgetExceeded" ? exhausted : incomplete;
    const tasks = new Map(initial.map((job) => [job.key, capture(job)]));
    const values = new Map<string, Value>();
    const budget = { reads: initial.reduce((sum, job) => sum - job.reads.length, limits.maxReads) };
    for (;;) {
      const before = budget.reads;
      for (const layer of layers(graph)) {
        // Completed components cannot merge with suspended ones. Adding prerequisites
        // only to consumers without output leaves all finished input closures fixed.
        const work = layer.filter((group) => !values.has(group.key));
        if (work.reduce((sum, group) => sum + group.jobs.length, runs) > maxRuns) return exhausted;
        for (let offset = 0; offset < work.length; offset += parallelism) {
          const batch = work.slice(offset, offset + parallelism);
          for (const group of batch) runs += group.jobs.length;
          // Drain admitted calls on failure so a rejected attempt never strands sibling work.
          const settled = await Promise.allSettled(
            batch.map((group) => dispatch(group, tasks, values, options)),
          );
          signal.throwIfAborted();
          if (!current()) return stale;
          for (const [index, reply] of settled.entries()) {
            if (reply.status === "rejected") throw reply.reason;
            const output = reply.value;
            if (output.kind === "Unresolved") return output;
            if (output.kind === "Needs") {
              if (replans >= maxReplans) return exhausted;
              const refusal = expand(
                tasks,
                required(batch[index]).key,
                output.reads,
                limits,
                budget,
                options,
              );
              if (refusal) return refusal;
            } else {
              for (const [key, value] of output.value) values.set(key, value);
            }
          }
        }
        // All suspensions in one layer share a replan regardless of worker count.
        // Every accepted request has consumed at least one previously unknown edge.
        if (budget.reads !== before) break;
      }
      if (budget.reads === before) break;
      replans++;
      graph = planSpecialists([...tasks.values()], { limits });
      if (graph.kind !== "Planned") return graph.kind === "BudgetExceeded" ? exhausted : incomplete;
    }
    if (values.size !== tasks.size) return incomplete;
    const sorted = required(project([...values.keys()].sort(), values));
    return { kind: "Complete", values: sorted, runs, replans };
  }
}
