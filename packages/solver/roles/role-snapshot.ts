import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import type { DurableId, GenerationIR, WorldSeed } from "@scenurgy/contracts";
import type { EntityRecord, SubjectKey } from "@scenurgy/world";
import { requireRoleHead } from "./roles";
import type { RoleEvaluationHead, RoleReadView, RoleScope } from "./roles";
import { observeLogical } from "../solving/instrumentation";
import type { LogicalInstrumentation } from "../solving/instrumentation";

/** Exact identity dependencies of the captured attempt. Receipt order is not a logical dependency. */
export interface RoleSnapshotStamp {
  /** Original authoritative World. */ readonly world: DurableId;
  /** Original mutable timeline. */ readonly timeline: DurableId;
  /** Exact World facts revision. */ readonly revision: number;
  /** Current authorized writer fence. */ readonly writerEpoch: number;
  /** Metadata lock used for role compatibility. */ readonly catalog: string;
  /** Immutable seed used by the admitted command. */ readonly seed: WorldSeed;
}

/** One explicitly addressed candidate, including a confirmed miss in the retained view. */
export interface CapturedRoleEntity {
  /** Exact durable key used by the authorized scope. */ readonly id: DurableId;
  /** Identity record or checked absence. Missing rows are never treated as absence. */
  readonly record: EntityRecord | null;
}

/** Checked first-binding state for one particular subject in a particular continuity. */
export interface CapturedRoleSubject {
  /** Scoped semantic subject key. */ readonly key: SubjectKey;
  /** Stable binding, including destroyed identities, or explicit absence. */ readonly binding: DurableId | null;
}

/** Serializable, bounded identity slice. No World indexes, views or callbacks cross the worker boundary. */
export interface RoleSnapshot {
  /** Snapshot transport format. */ readonly version: 1;
  /** Exact source head identity and catalog pins. */ readonly stamp: RoleSnapshotStamp;
  /** Candidate keys in canonical order. */ readonly entities: readonly CapturedRoleEntity[];
  /** Named subject lookups in canonical order. */ readonly subjects: readonly CapturedRoleSubject[];
}

interface RequiredReads {
  /** Candidate IDs verified at least once against the same snapshot. */ readonly entities: readonly DurableId[];
  /** Exact named roles in the current continuity, deduplicated. */ readonly subjects: readonly SubjectKey[];
}

/** Limits and diagnostics for bounded identity input across the compute boundary. */
export interface RoleSnapshotOptions {
  /** Aggregate candidate lookups including repeated offers. */ readonly maxCandidates?: number;
  /** Explicitly parented observation adapter. */ readonly instrumentation?: LogicalInstrumentation;
}

/** @param head - Fenced World head. @returns The facts and authority fields relevant to role enumeration. */
function stamp(head: RoleEvaluationHead): RoleSnapshotStamp {
  const { world, timeline, revision, writerEpoch, catalog, seed } = head;
  return { world, timeline, revision, writerEpoch, catalog, seed };
}

/** @param key - Subject identity. @returns Immutable composite index key. */
function subjectKey(key: SubjectKey): string {
  return key.continuity + "\0" + key.subject;
}

/**
 * Determine the complete identity read set before touching World indexes. All
 * declared fresh keys need an absence check. Only named roles need subject
 * reads. No arbitrary entity IDs can be added by a returned worker result.
 * @param ir - Admitted role declarations for this attempt.
 * @param scopes - Host-authorized candidate offers and completeness.
 * @param maxCandidates - Aggregate input work cap including duplicated offers.
 * @returns Canonically ordered unique lookups.
 */
function reads(
  ir: GenerationIR,
  scopes: readonly RoleScope[],
  maxCandidates: number,
): RequiredReads {
  if (
    !Number.isSafeInteger(maxCandidates) ||
    maxCandidates < 1 ||
    ir.entities.length > 128 ||
    scopes.length > 128 ||
    scopes.reduce((sum, scope) => sum + scope.existing.length + scope.fresh.length, 0) >
      maxCandidates
  )
    throw new RangeError("Role snapshot candidate budget exceeded");
  const remaining = new Set<string>(ir.entities.map((role) => role.id));
  const entities = new Set<DurableId>();
  for (const scope of scopes) {
    if (!remaining.delete(scope.role)) throw new RangeError("Unknown or duplicate role scope");
    for (const value of scope.existing) entities.add(parseDurableId(value, "/scope/existing"));
    for (const value of scope.fresh) entities.add(parseDurableId(value.id, "/scope/fresh/id"));
  }
  if (remaining.size !== 0) throw new RangeError("Role scope projection incomplete");
  const names = new Set(
    ir.entities.flatMap((role) => (role.subject === undefined ? [] : [role.subject])),
  );
  return {
    entities: [...entities].sort(),
    subjects: [...names].sort().map((subject) => ({ continuity: ir.context.continuity, subject })),
  };
}

/**
 * Capture only the planned solver's read set. Every fresh candidate keeps a
 * checked ID absence or existing record, so worker code cannot allocate an
 * ID just because the producer omitted a row.
 * @param ir - Admitted command for the selected attempt.
 * @param head - Exact synchronous source head.
 * @param view - Matching immutable World view.
 * @param scopes - Trusted candidate grants to transport beside the slice.
 * @param options - Host limits and optional trace adapter.
 * @returns Detached transport data ordered independently of scope enumeration order.
 */
export function captureRoleSnapshot(
  ir: GenerationIR,
  head: RoleEvaluationHead,
  view: RoleReadView,
  scopes: readonly RoleScope[],
  options: RoleSnapshotOptions = {},
): RoleSnapshot {
  return observeLogical(
    options.instrumentation,
    "solver.roles.capture",
    (): RoleSnapshot => {
      requireRoleHead(ir, head);
      const required = reads(ir, scopes, options.maxCandidates ?? 10000);
      return {
        version: 1,
        stamp: stamp(head),
        entities: required.entities.map((id) => ({
          id,
          record: structuredClone(view.entity(id) ?? null),
        })),
        subjects: required.subjects.map((key) => ({ key, binding: view.subject(key) ?? null })),
      };
    },
    (result) => ({
      reason: "Prepared",
      attributes: {
        "scenurgy.solver.projected_entities": result.entities.length,
        "scenurgy.solver.projected_subjects": result.subjects.length,
      },
    }),
  );
}

/**
 * Reconstruct the pure read interface after a trusted transport decodes the
 * snapshot payload. Compare the exact expected keys and head, and make any
 * later unscheduled lookup fail closed rather than appear absent.
 * @param snapshot - Typed host-owned transport slice.
 * @param ir - Admitted command used to check expected dependencies.
 * @param head - Current bound attempt head on the receiving side.
 * @param scopes - Same bounded grants used by capture and enumeration.
 * @param options - Receiver limits and optional trace adapter.
 * @returns Scoped validated reader with immutable private identity records.
 */
export function readRoleSnapshot(
  snapshot: RoleSnapshot,
  ir: GenerationIR,
  head: RoleEvaluationHead,
  scopes: readonly RoleScope[],
  options: RoleSnapshotOptions = {},
): RoleReadView {
  return observeLogical(
    options.instrumentation,
    "solver.roles.open",
    () => openSnapshot(snapshot, ir, head, scopes, options.maxCandidates ?? 10000),
    () => ({
      reason: "Prepared",
      attributes: {
        "scenurgy.solver.projected_entities": snapshot.entities.length,
        "scenurgy.solver.projected_subjects": snapshot.subjects.length,
      },
    }),
  );
}

/**
 * @param snapshot - Decoded identity projection.
 * @param ir - Canonical command.
 * @param head - Exact retained World head.
 * @param scopes - Expected scope table.
 * @param maxCandidates - Aggregate candidate work budget.
 * @returns A private read index with fail-closed exact lookups.
 */
function openSnapshot(
  snapshot: RoleSnapshot,
  ir: GenerationIR,
  head: RoleEvaluationHead,
  scopes: readonly RoleScope[],
  maxCandidates: number,
): RoleReadView {
  requireRoleHead(ir, head);
  const required = reads(ir, scopes, maxCandidates);
  if (
    ![1].includes(snapshot.version) ||
    parseWorldSeed(snapshot.stamp.seed) !== head.seed ||
    canonicalJson(snapshot.stamp) !== canonicalJson(stamp(head))
  )
    throw new RangeError("Role snapshot stamp mismatch");
  if (
    required.entities.length !== snapshot.entities.length ||
    required.subjects.length !== snapshot.subjects.length
  )
    throw new RangeError("Role snapshot read set mismatch");
  const entities = new Map<DurableId, EntityRecord | null>();
  for (const [index, row] of snapshot.entities.entries()) {
    if (row.id !== required.entities[index] || (row.record !== null && row.record.id !== row.id))
      throw new RangeError("Role snapshot entity mismatch");
    const record = row.record;
    entities.set(
      row.id,
      record === null
        ? null
        : Object.freeze({
            ...record,
            types: Object.freeze([...record.types]),
            ...(record.subject === undefined
              ? {}
              : { subject: Object.freeze({ ...record.subject }) }),
          }),
    );
  }
  const subjects = new Map<string, DurableId | null>();
  for (const [index, row] of snapshot.subjects.entries()) {
    const expected = required.subjects[index];
    if (row.key.continuity !== expected?.continuity || row.key.subject !== expected.subject)
      throw new RangeError("Role snapshot subject mismatch");
    subjects.set(
      subjectKey(row.key),
      row.binding === null ? null : parseDurableId(row.binding, "/subjects/binding"),
    );
  }
  return Object.freeze({
    entity: (id: DurableId) => {
      const match = entities.get(id);
      if (match === undefined)
        throw new RangeError("Entity read outside the captured role snapshot");
      return match ?? undefined;
    },
    subject: (key: SubjectKey) => {
      const match = subjects.get(subjectKey(key));
      if (match === undefined)
        throw new RangeError("Subject read outside the captured role snapshot");
      return match ?? undefined;
    },
  });
}
