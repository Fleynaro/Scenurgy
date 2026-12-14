import { parseDurableId, parseSymbol } from "@scenurgy/contracts";
import type { Catalog, DurableId, GenerationIR, Role } from "@scenurgy/contracts";
import type { EntityRecord, SubjectKey, WorldHead } from "@scenurgy/world";
import { finiteDomain } from "../evaluation/domain";
import type { FiniteDomain } from "../evaluation/domain";
import { FreshReservations } from "./fresh-reservations";

/** Host-enumerated scope, not a caller-supplied authority claim. */
export interface RoleScope {
  readonly role: string;
  readonly existing: readonly DurableId[];
  /** Host proves this enumeration covers all eligible existing candidates. */
  readonly existingComplete: boolean;
  /** Fresh offers authorized for this role. Named offers identify a continuity and subject. */
  readonly fresh: readonly Omit<EntityRecord, "status">[];
  /** All permitted fresh alternatives were enumerated; not merely sampled. */
  readonly freshComplete: boolean;
}

export interface RoleCandidates {
  readonly domains: readonly FiniteDomain[];
  /** Candidate records are lookup-only; no proposed record is installed in World. */
  readonly records: ReadonlyMap<string, EntityRecord>;
  readonly fresh: ReadonlySet<string>;
}

/** Scoped logical identity reads shared by the journal view and detached worker input. */
export interface RoleReadView {
  /** @param id - Candidate identity. @returns Live or destroyed record, or checked absence. */
  entity(id: DurableId): EntityRecord | undefined;
  /** @param key - Authorized subject in continuity. @returns Stable binding including tombstones, or checked absence. */
  subject(key: SubjectKey): DurableId | undefined;
}

/** Exact semantic facts and writer authority needed to bind roles. */
export type RoleEvaluationHead = Pick<
  WorldHead,
  "world" | "timeline" | "catalog" | "seed" | "revision" | "writerEpoch"
>;

/** @param ir - Admitted generation request. @param head - Attempt fence. @throws RangeError on incompatible input. */
export function requireRoleHead(ir: GenerationIR, head: RoleEvaluationHead): void {
  if (
    ir.world !== head.world ||
    ir.timeline !== head.timeline ||
    ir.catalog !== head.catalog ||
    ir.effectiveSeed !== head.seed ||
    (ir.expectedRevision !== undefined && ir.expectedRevision !== head.revision)
  )
    throw new RangeError("Role snapshot mismatch");
}

/** @param role - Admitted role. @param record - Candidate entity. @param catalog - Exact type vocabulary. @param ir - Context. @returns Compatibility. */
function compatible(role: Role, record: EntityRecord, catalog: Catalog, ir: GenerationIR): boolean {
  if (record.status !== "live" || !record.types.some((type) => catalog.isSubtype(type, role.type)))
    return false;
  if (role.design !== undefined && role.design !== record.design) return false;
  if (
    role.subject !== undefined &&
    (record.subject?.subject !== role.subject ||
      record.subject.continuity !== ir.context.continuity)
  )
    return false;
  return true;
}

/**
 * Enumerate eligible existing identities and explicit fresh alternatives
 * without greedy reuse, mutation, or inference of permission from absence.
 * Scope completeness is supplied by a trusted host; an unclosed spatial
 * enumeration must remain incomplete. Named tombstones retain their binding.
 * @param ir - Admitted normalized command. @param head - Captured head.
 * @param view - Matching immutable World projection. @param catalog - Pinned vocabulary.
 * @param scopes - Host-authorized bounded candidate sets.
 * @param maxCandidates - Aggregate enumeration cap.
 * @returns Finite role domains plus candidate records.
 */
export function enumerateRoles(
  ir: GenerationIR,
  head: RoleEvaluationHead,
  view: RoleReadView,
  catalog: Catalog,
  scopes: readonly RoleScope[],
  maxCandidates = 10000,
): RoleCandidates {
  requireRoleHead(ir, head);
  if (catalog.lock !== head.catalog) throw new RangeError("Role snapshot mismatch");
  if (
    !Number.isSafeInteger(maxCandidates) ||
    maxCandidates < 1 ||
    scopes.length > 128 ||
    ir.entities.length > 128 ||
    scopes.reduce((n, s) => n + s.existing.length + s.fresh.length, 0) > maxCandidates
  )
    throw new RangeError("Role enumeration budget exceeded");
  const scopeMap = new Map(scopes.map((s) => [s.role, s]));
  if (scopeMap.size !== scopes.length || scopes.length !== ir.entities.length)
    throw new RangeError("Invalid role scope table");
  const records = new Map<string, EntityRecord>();
  const reservations = new FreshReservations();
  // Finalize role domains after all offers are interned so an earlier role
  // also sees the canonical representative discovered through a later role.
  const offeredDomains: {
    readonly id: string;
    readonly values: ReadonlySet<DurableId>;
    readonly complete: boolean;
  }[] = [];
  for (const role of ir.entities) {
    const scope = scopeMap.get(role.id);
    if (scope === undefined) throw new RangeError("Missing role scope");
    const values = new Set<DurableId>();
    const named =
      role.subject === undefined
        ? undefined
        : view.subject({ continuity: ir.context.continuity, subject: role.subject });
    const existingAllowed = role.reuse !== "new";
    const freshAllowed =
      role.reuse !== "existing-only" && role.worldRef === undefined && named === undefined;
    let complete =
      (!existingAllowed || scope.existingComplete) && (!freshAllowed || scope.freshComplete);
    if (existingAllowed) {
      for (const id of scope.existing) {
        parseDurableId(id, "/scope/existing");
        if (
          (role.worldRef !== undefined && id !== role.worldRef) ||
          (named !== undefined && id !== named)
        )
          continue;
        const record = view.entity(id);
        // Missing logical state is not evidence of an impossible candidate.
        if (record === undefined) {
          complete = false;
          continue;
        }
        if (!compatible(role, record, catalog, ir)) continue;
        values.add(id);
        records.set(id, record);
      }
    }
    if (freshAllowed) {
      for (const candidate of scope.fresh) {
        const id = parseDurableId(candidate.id, "/scope/fresh/id");
        if (view.entity(id) !== undefined) throw new RangeError("Fresh ID is already reserved");
        const types = candidate.types
          .map((type, index) => parseSymbol(type, "/scope/fresh/types/" + String(index)))
          .sort();
        if (types.length === 0 || new Set(types).size !== types.length)
          throw new RangeError("Invalid fresh candidate types");
        const record: EntityRecord = Object.freeze({
          ...candidate,
          types: Object.freeze(types),
          ...(candidate.subject === undefined
            ? {}
            : { subject: Object.freeze({ ...candidate.subject }) }),
          status: "live",
        });
        // A general role cannot silently create a named individual.
        if (
          candidate.subject !== undefined &&
          (role.subject !== candidate.subject.subject ||
            candidate.subject.continuity !== ir.context.continuity)
        )
          throw new RangeError("Fresh subject outside role");
        if (!compatible(role, record, catalog, ir))
          throw new RangeError("Incompatible fresh role candidate");
        reservations.add(record);
        values.add(id);
      }
    }
    offeredDomains.push({ id: role.id, values, complete });
  }
  const fresh = new Set<string>();
  const domains = offeredDomains.map((domain) => {
    const values = new Set<DurableId>();
    for (const id of domain.values) {
      const proposed = reservations.resolve(id);
      if (proposed !== undefined) {
        values.add(proposed.id);
        fresh.add(proposed.id);
        records.set(proposed.id, proposed);
      } else {
        values.add(id);
      }
    }
    return finiteDomain({ id: domain.id, values: [...values], complete: domain.complete });
  });
  return { domains: Object.freeze(domains), records, fresh };
}
