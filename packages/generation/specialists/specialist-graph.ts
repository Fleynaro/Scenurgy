import type { OperationObservation } from "@scenurgy/telemetry";
import { stronglyConnectedComponents } from "./components";
import type { SpecialistVertex } from "./components";

/** One already resolved planning job in the current attempt's dependency closure. */
export interface SpecialistJob {
  /** Stable opaque key derived by the coordinator from the job's logical identity. */
  readonly key: string;
  /** Keys of prerequisite jobs, with one entry for each declared dependency read. */
  readonly reads: readonly string[];
}

/** A strongly connected group in the condensation of the job graph. */
export interface SpecialistGroup {
  /** The smallest member key, used to address the group during this attempt. */
  readonly key: string;
  /** Stable sorted member keys. The coordinator must solve a cyclic group jointly. */
  readonly jobs: readonly string[];
  /** Distinct producer groups, sorted by stable key. */
  readonly prerequisites: readonly string[];
  /** Distinct groups that wait for this group's output, sorted by stable key. */
  readonly dependents: readonly string[];
  /** A multi-job component or a singleton that reads its own output. */
  readonly cyclic: boolean;
}

/** Host size limits applied before allocating adjacency or traversal state. */
export interface SpecialistGraphLimits {
  /** Maximum number of jobs in this attempt's projection. */
  readonly maxJobs: number;
  /** Maximum declared reads, including repeated reads from the same producer. */
  readonly maxReads: number;
  /** Maximum UTF-16 code units per opaque job key. */
  readonly maxKeyUnits: number;
}

/** Trusted host controls for graph compilation. */
export interface SpecialistGraphOptions {
  /** Per-attempt input caps. */
  readonly limits?: SpecialistGraphLimits;
  /**
   * @param name - Stable diagnostic operation name.
   * @returns Observation explicitly parented by the host.
   */
  readonly observe?: (name: "generation.specialists.plan") => OperationObservation;
}

/** Classified structural rejection. It is never evidence about hard feasibility. */
type InvalidGraph =
  | { readonly kind: "InvalidGraph"; readonly reason: "EmptyJobKey" }
  | { readonly kind: "InvalidGraph"; readonly reason: "DuplicateJob"; readonly job: string }
  | {
      readonly kind: "InvalidGraph";
      readonly reason: "MissingProducer";
      readonly job: string;
      readonly producer: string;
    };

/** An attempt exceeded a host size limit before compiling its graph. */
type GraphBudget = {
  readonly kind: "BudgetExceeded";
  readonly reason: "JobCount" | "ReadCount" | "KeyLength";
};

/** The structural execution plan or a classified failure without a partial graph. */
export type SpecialistGraphResult =
  | {
      readonly kind: "Planned";
      /** Components in stable key order. The graph between them is acyclic. */
      readonly groups: readonly SpecialistGroup[];
      /** Groups without external prerequisites, sorted by stable key. */
      readonly ready: readonly string[];
      /** Distinct job-to-job edges, including feedback edges within components. */
      readonly edges: number;
    }
  | InvalidGraph
  | GraphBudget;

/** Shared static and incremental graph bounds for one planning attempt. */
export const defaultLimits: SpecialistGraphLimits = Object.freeze({
  maxJobs: 2048,
  maxReads: 8192,
  maxKeyUnits: 256,
});

/**
 * Compile resolved job dependencies into deterministic groups for F05.
 * A cycle authorizes coupled planning inside a component. Only the scheduler
 * can dispatch jobs or declare dependencies complete.
 *
 * @param jobs - Trusted job declarations in the same attempt scope.
 * @param options - Work limits and optional host diagnostics.
 * @returns Immutable condensation and initial ready groups, or a classified input rejection.
 */
export function planSpecialists(
  jobs: readonly SpecialistJob[],
  options: SpecialistGraphOptions = {},
): SpecialistGraphResult {
  let observation: OperationObservation | undefined;
  try {
    observation = options.observe?.("generation.specialists.plan");
  } catch {
    // A diagnostic failure must leave scheduling decisions reproducible.
  }
  let result: SpecialistGraphResult | undefined;
  try {
    result = buildPlan(jobs, options.limits ?? defaultLimits);
    return result;
  } finally {
    try {
      if (result?.kind === "Planned") {
        observation?.finish("ok", "Planned", {
          "scenurgy.specialists.jobs": jobs.length,
          "scenurgy.specialists.edges": result.edges,
          "scenurgy.specialists.groups": result.groups.length,
          "scenurgy.specialists.ready": result.ready.length,
        });
      } else {
        observation?.finish(
          result === undefined ? "error" : "ok",
          result?.reason ?? "InternalError",
        );
      }
    } catch {
      // Preserve the structural result or original exception if closing diagnostics fails.
    }
  }
}

/**
 * Bound and index the projection, then collapse the mutually reachable sets.
 *
 * @param jobs - Attempt-local producer and consumer declarations.
 * @param limits - Positive work envelope selected by the host.
 * @returns Complete plan or an explicit reason the projection could not be compiled.
 */
function buildPlan(
  jobs: readonly SpecialistJob[],
  limits: SpecialistGraphLimits,
): SpecialistGraphResult {
  for (const cap of [limits.maxJobs, limits.maxReads, limits.maxKeyUnits]) {
    if (!Number.isSafeInteger(cap) || cap < 1)
      throw new RangeError("Invalid specialist graph budget");
  }
  if (jobs.length > limits.maxJobs) return { kind: "BudgetExceeded", reason: "JobCount" };
  let reads = 0;
  for (const job of jobs) {
    reads += job.reads.length;
    // Charge declared reads even when several ports use the same producer.
    if (reads > limits.maxReads) return { kind: "BudgetExceeded", reason: "ReadCount" };
    // Check the key lengths before hashing producer keys into the read sets.
    if (
      job.key.length > limits.maxKeyUnits ||
      job.reads.some((key) => key.length > limits.maxKeyUnits)
    )
      return { kind: "BudgetExceeded", reason: "KeyLength" };
  }

  const vertices = new Map<string, SpecialistVertex>();
  for (const { key } of jobs) {
    if (key.length === 0) return { kind: "InvalidGraph", reason: "EmptyJobKey" };
    if (vertices.has(key)) return { kind: "InvalidGraph", reason: "DuplicateJob", job: key };
    vertices.set(key, { key, outgoing: [], incoming: [] });
  }
  let edges = 0;
  for (const { key, reads: prerequisites } of jobs) {
    const consumer = vertices.get(key);
    if (consumer === undefined) throw new Error("Missing indexed specialist");
    for (const producerKey of new Set(prerequisites)) {
      const producer = vertices.get(producerKey);
      // A missing producer is an incomplete or invalid job projection. Dropping
      // its edge would publish a false ready group.
      if (producer === undefined)
        return { kind: "InvalidGraph", reason: "MissingProducer", job: key, producer: producerKey };
      producer.outgoing.push(consumer);
      consumer.incoming.push(producer);
      edges++;
    }
  }

  const groups = condense(vertices.values());
  return Object.freeze({
    kind: "Planned",
    groups: Object.freeze(groups),
    ready: Object.freeze(
      groups.filter((group) => group.prerequisites.length === 0).map((group) => group.key),
    ),
    edges,
  });
}

/** Mutable only while collecting distinct edges between component-owned jobs. */
interface GroupBuilder {
  /** Stable group key and sorted members. */
  readonly key: string;
  /** Every member of this component. */
  readonly members: readonly SpecialistVertex[];
  /** Distinct external producers discovered from incoming edges. */
  readonly prerequisites: Set<string>;
  /** Distinct external consumers discovered from outgoing edges. */
  readonly dependents: Set<string>;
  /** Whether component-internal feedback requires a joint iteration. */
  readonly cyclic: boolean;
}

/**
 * Collapse internal feedback and deduplicate edges crossing group boundaries.
 *
 * @param vertices - Complete indexed graph with forward and reversed adjacency.
 * @returns Immutable group records in stable key order.
 */
function condense(vertices: Iterable<SpecialistVertex>): SpecialistGroup[] {
  const groupOf = new Map<SpecialistVertex, GroupBuilder>();
  const groups = stronglyConnectedComponents(vertices).map((members): GroupBuilder => {
    const first = members[0];
    if (first === undefined) throw new Error("Empty specialist component");
    const group = {
      key: first.key,
      members,
      cyclic: members.length > 1 || first.outgoing.includes(first),
      prerequisites: new Set<string>(),
      dependents: new Set<string>(),
    };
    for (const member of members) groupOf.set(member, group);
    return group;
  });
  for (const group of groups) {
    for (const member of group.members) {
      for (const consumer of member.outgoing) {
        const target = groupOf.get(consumer);
        if (target === undefined) throw new Error("Unassigned specialist component");
        if (target === group) continue;
        group.dependents.add(target.key);
        target.prerequisites.add(group.key);
      }
    }
  }
  groups.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  return groups.map((group) =>
    Object.freeze({
      key: group.key,
      jobs: Object.freeze(group.members.map((member) => member.key)),
      prerequisites: Object.freeze([...group.prerequisites].sort()),
      dependents: Object.freeze([...group.dependents].sort()),
      cyclic: group.cyclic,
    }),
  );
}
