import { permitsPendingGroup } from "@scenurgy/contracts";
import type { GenerationAuthority, GenerationIR } from "@scenurgy/contracts";
import type { OperationObservation } from "@scenurgy/telemetry";
import { directRoleReads } from "./commitment-reads";

/** Namespaces distinguish overlapping authored IDs from opaque coordinator dependencies. */
export type CommitmentKey = `role:${string}` | `constraint:${string}` | `dependency:${string}`;

/** Evidence already checked against the exact joined proposal by the trusted host. */
export type CommitmentEvidence = "Verified" | "Witnessed" | "Pending";

/** Minimum accepted evidence after effective requirements propagate through the closure. */
type Minimum = "Verified" | "Witnessed";

/** One checked node, including roles, rules, provider ports or protected existing resources. */
export interface CommitmentNode {
  /** Unique key in this attempt's dependency projection. */
  readonly key: CommitmentKey;
  /** Verified actual evidence, constructive protected witness, or neither. */
  readonly evidence: CommitmentEvidence;
  /** Complete prerequisite list for this result, including opaque reads. Omit when incomplete. */
  readonly reads?: readonly CommitmentKey[];
}

/** Checked projection limits bound input work independently of the candidate search budget. */
export interface CommitmentLimits {
  /** Maximum declared nodes, including intermediate requirements. */
  readonly maxNodes: number;
  /** Maximum supplied edges, including duplicate reads. */
  readonly maxReads: number;
}

/** Current authorization and resource controls for the coverage check. */
export interface CommitmentOptions {
  /** Host cap rechecked against the current grant, independently of admission. */
  readonly authority: Pick<GenerationAuthority, "allowPartial" | "partialGroups">;
  /** Optional trusted per-attempt bounds. */
  readonly limits?: CommitmentLimits;
  /** @param phase - Stable diagnostic operation name. @returns Explicitly parented observation. */
  readonly observe?: (phase: "generation.commitment.close") => Pick<OperationObservation, "finish">;
}

/** A pending root has no verified outcome and remains part of a named optional commitment. */
export interface PendingCommitment {
  /** Exact optional group named in the admitted command. */
  readonly group: string;
  /** Outstanding authored roots. Their goals remain in the original IR. */
  readonly roots: readonly CommitmentKey[];
}

/** Coverage identifies publication blockers without inferring a physical contradiction. */
export type CommitmentClosure =
  | {
      readonly kind: "Covered";
      /** Stable closure, including promoted prerequisites and their minimum evidence. */
      readonly retained: readonly { readonly key: CommitmentKey; readonly minimum: Minimum }[];
      /** Empty for complete coverage. Any outstanding group makes the command partial. */
      readonly pending: readonly PendingCommitment[];
    }
  | {
      readonly kind: "Unresolved";
      readonly reason: "IncompleteDependencies" | "EvidenceMissing";
      readonly key: CommitmentKey;
      readonly minimum: Minimum;
      readonly requiredBy?: CommitmentKey;
    }
  | {
      readonly kind: "InvalidProjection";
      readonly reason: "DuplicateNode";
      readonly key: CommitmentKey;
    }
  | { readonly kind: "BudgetExceeded"; readonly reason: "Nodes" | "Reads" };

interface Requirement {
  /** Node being promoted or checked. */
  readonly key: CommitmentKey;
  /** Prerequisites inherit this minimum. */
  readonly minimum: Minimum;
  /** Immediate consumer for a dependency-derived requirement. */
  readonly requiredBy?: CommitmentKey;
}

const defaults = Object.freeze({ maxNodes: 2048, maxReads: 8192 });

/** @param left - Key and payload. @param right - Another entry. @returns Locale-independent key order. */
function compareKeys(
  [left]: readonly [string, unknown],
  [right]: readonly [string, unknown],
): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

/**
 * Check dependency and timing coverage for an admitted commitment. Checked
 * evidence supplied here already belongs to one independently verified joint
 * candidate. This function does not mint witnesses or authorize publication.
 *
 * @param ir - Admitted roots, conditions and explicit optional groups.
 * @param nodes - Bounded host projection for the accepted candidate and its input facts.
 * @param options - Current deferral authority, work bounds and trace adapter.
 * @returns Stable coverage or the first classified obstruction.
 */
export function closeCommitment(
  ir: GenerationIR,
  nodes: readonly CommitmentNode[],
  options: CommitmentOptions,
): CommitmentClosure {
  let span: Pick<OperationObservation, "finish"> | undefined;
  try {
    span = options.observe?.("generation.commitment.close");
  } catch {
    /* Telemetry stays outside the evidence contract. */
  }
  let result: CommitmentClosure | undefined;
  try {
    result = computeClosure(ir, nodes, options);
    return result;
  } finally {
    try {
      const covered = result?.kind === "Covered" ? result : undefined;
      span?.finish(
        result === undefined ? "error" : "ok",
        result === undefined
          ? "InternalError"
          : result.kind === "Covered"
            ? "Covered"
            : result.reason,
        {
          "scenurgy.commitment.nodes": nodes.length,
          "scenurgy.commitment.retained": covered?.retained.length ?? 0,
          "scenurgy.commitment.pending_groups": covered?.pending.length ?? 0,
        },
      );
    } catch {
      /* An exporter failure cannot change the checked result. */
    }
  }
}

/**
 * Propagate strongest-first. Mandatory-now roots are exhausted before the
 * constructive-witness pass. A node is therefore visited once even with
 * shared inputs or cyclic dependencies, and a later pass cannot weaken it.
 * @param ir - Canonical generation intent.
 * @param nodes - Host-verified node evidence and complete read sets where known.
 * @param options - Trusted limits and the current partial group grant.
 * @returns Policy coverage or a classified incomplete projection.
 */
function computeClosure(
  ir: GenerationIR,
  nodes: readonly CommitmentNode[],
  options: CommitmentOptions,
): CommitmentClosure {
  const { maxNodes, maxReads } = options.limits ?? defaults;
  if (![maxNodes, maxReads].every((value) => Number.isSafeInteger(value) && value >= 0))
    throw new RangeError("Invalid commitment projection limits");
  if (nodes.length > maxNodes) return { kind: "BudgetExceeded", reason: "Nodes" };
  const index = new Map<CommitmentKey, CommitmentNode>();
  let readCount = 0;
  for (const node of nodes) {
    if (index.has(node.key))
      return { kind: "InvalidProjection", reason: "DuplicateNode", key: node.key };
    readCount += node.reads?.length ?? 0;
    if (readCount > maxReads) return { kind: "BudgetExceeded", reason: "Reads" };
    index.set(node.key, node);
  }

  const hard = ir.constraints.filter((constraint) => constraint.strength === "hard");
  const roots: CommitmentKey[] = [
    ...ir.entities.map((role) => `role:${role.id}` as const),
    ...hard.map((constraint) => `constraint:${constraint.id}` as const),
  ].sort();
  if (roots.length > maxNodes) return { kind: "BudgetExceeded", reason: "Nodes" };
  const direct = new Map<CommitmentKey, readonly CommitmentKey[]>(
    hard.map((item) => [`constraint:${item.id}`, directRoleReads(item.expression)]),
  );
  const groupByRoot = new Map<CommitmentKey, { readonly id: string; readonly minimum?: Minimum }>();
  for (const group of ir.commit.groups ?? []) {
    const canDefer = ir.commit.allowPartial && permitsPendingGroup(group, options.authority);
    const timing =
      group.policy === "guaranteedLater"
        ? ({ minimum: "Witnessed" } as const)
        : canDefer
          ? {}
          : ({ minimum: "Verified" } as const);
    const rule = { id: group.id, ...timing };
    for (const role of group.roles) groupByRoot.set(`role:${role}`, rule);
    for (const constraint of group.constraints) groupByRoot.set(`constraint:${constraint}`, rule);
  }

  const verifyNow: Requirement[] = [];
  const witnessLater: Requirement[] = [];
  const optional = new Map<CommitmentKey, string>();
  for (const key of roots) {
    const group = groupByRoot.get(key);
    if (group?.minimum === "Witnessed") witnessLater.push({ key, minimum: "Witnessed" });
    else if (
      group === undefined ||
      group.minimum === "Verified" ||
      index.get(key)?.evidence === "Verified"
    )
      verifyNow.push({ key, minimum: "Verified" });
    else optional.set(key, group.id);
  }

  const retained = new Map<CommitmentKey, Minimum>();
  for (const queue of [verifyNow, witnessLater]) {
    // Queued consumers traverse their prerequisites after checking their own
    // evidence. The first queued path is stable because every fan-out is sorted.
    for (const requirement of queue) {
      const { key, minimum } = requirement;
      if (retained.has(key)) continue;
      const node = index.get(key);
      if (
        node?.evidence === undefined ||
        node.evidence === "Pending" ||
        (minimum === "Verified" && node.evidence !== "Verified")
      )
        return { kind: "Unresolved", reason: "EvidenceMissing", ...requirement };
      if (node.reads === undefined)
        return { kind: "Unresolved", reason: "IncompleteDependencies", ...requirement };
      const implicit = direct.get(key) ?? [];
      readCount += implicit.length;
      if (readCount > maxReads) return { kind: "BudgetExceeded", reason: "Reads" };
      retained.set(key, minimum);
      for (const prerequisite of [...new Set([...node.reads, ...implicit])].sort())
        if (!retained.has(prerequisite))
          queue.push({ key: prerequisite, minimum, requiredBy: key });
    }
  }

  const byGroup = new Map<string, CommitmentKey[]>();
  for (const [key, group] of optional) {
    if (retained.has(key)) continue;
    // Pending roots are outside both verified closures. They preserve the
    // original goal while contributing no evidence to the accepted candidate.
    const rootsForGroup = byGroup.get(group) ?? [];
    rootsForGroup.push(key);
    byGroup.set(group, rootsForGroup);
  }
  return Object.freeze({
    kind: "Covered",
    retained: Object.freeze(
      [...retained].sort(compareKeys).map(([key, minimum]) => Object.freeze({ key, minimum })),
    ),
    pending: Object.freeze(
      [...byGroup]
        .sort(compareKeys)
        .map(([group, roots]) => Object.freeze({ group, roots: Object.freeze(roots) })),
    ),
  });
}
