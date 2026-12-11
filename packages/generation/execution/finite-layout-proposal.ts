import { canonicalJson, defaultInputLimits, freezeData } from "@scenurgy/contracts";
import type { DurableId, LocalId } from "@scenurgy/contracts";
import { WorldFault } from "@scenurgy/world";
import type {
  EntityRecord,
  PlanarReservation,
  Proposal,
  RelationRecord,
  WorldEvent,
} from "@scenurgy/world";

/** A chosen new identity. Existing entities and subject lookup remain solver concerns, not inferred here. */
type LayoutGenesis = Omit<EntityRecord, "status">;

/** Complete yields of a finite layout assignment; none of them, including a reservation, constitute proof. */
export interface FiniteLayoutAssignment {
  /** Admitted caller role paired with its selected durable declaration; distinct roles may alias one identity. */
  readonly roles: readonly { readonly role: LocalId; readonly entity: LayoutGenesis }[];
  /** Explicit directed topology in the recipe's stable order; no structural relations are inferred. */
  readonly relations: readonly RelationRecord[];
  /** Exact constructive claims, including revision and witness supplied by the edition's plan. */
  readonly reservations: readonly PlanarReservation[];
}

/**
 * Build the same narrow genesis/edge/claim delta from any finite recipe's solved role assignment.
 * It neither chooses roles nor proves a measurement or a claim. The actual geometry, joined
 * post-state and coverage must still pass the independent verifier in WorldJournal.prepare.
 * @param assignment - Already selected, host-side declarations and edges, not untrusted worker messages.
 * @returns A detached immutable candidate, preserving the first occurrence of each entity, then edges,
 * then claims. Multiple semantic roles may bind one identical new entity without a second genesis.
 * @throws WorldFault for duplicate role names, incompatible declarations for one durable ID, or a
 * role/event count exceeding the corresponding World wire limit. No partial projection is returned.
 */
export function buildFiniteLayoutProposal(assignment: FiniteLayoutAssignment): Proposal {
  const { roles, relations, reservations } = assignment;
  const edgeAndClaimCount = relations.length + reservations.length;
  if (
    roles.length > defaultInputLimits.maxObjectFields ||
    edgeAndClaimCount > defaultInputLimits.maxArrayItems
  )
    throw new WorldFault("BudgetExceeded", "Finite layout exceeds the World proposal envelope");

  const bindings = new Map<LocalId, DurableId>(),
    declarations = new Map<DurableId, LayoutGenesis>();
  const events: WorldEvent[] = [];
  for (const { role, entity } of roles) {
    // Object.fromEntries is the appropriate plain-data projection only after checking uniqueness.
    // Otherwise a repeated local name would silently rebind an earlier required role.
    if (bindings.has(role)) throw new WorldFault("InvalidProposal", "Duplicate finite layout role");
    bindings.set(role, entity.id);
    // World normalizes semantic types as a set. Do the same for strict joined-candidate equality;
    // different type ordering is not disagreement about the identity. Never union conflicting types.
    const normalized = { ...entity, types: [...entity.types].sort() };
    const existing = declarations.get(entity.id);
    if (existing !== undefined) {
      if (canonicalJson(existing) !== canonicalJson(normalized))
        throw new WorldFault("InvalidProposal", "Conflicting finite layout entity declarations");
      continue;
    }
    if (events.length + edgeAndClaimCount >= defaultInputLimits.maxArrayItems)
      throw new WorldFault("BudgetExceeded", "Finite layout exceeds the World event envelope");
    declarations.set(entity.id, normalized);
    events.push({ kind: "Entity.Genesis", entity: normalized });
  }
  for (const edge of relations) events.push({ kind: "Relation.Add", edge });
  for (const reservation of reservations) events.push({ kind: "Reservation.Claim", reservation });
  // The caller may own mutable arrays inside an otherwise readonly TypeScript declaration.
  // Freeze a copy, never the caller's data; the writer will independently decode and verify it.
  return freezeData(structuredClone({ events, bindings: Object.fromEntries(bindings) }));
}
