import { canonicalJson } from "@scenurgy/contracts";
import type { DurableId } from "@scenurgy/contracts";
import type { EntityRecord } from "@scenurgy/world";

/** One provisional identity can be offered under several role reservation IDs. */
interface SharedReservation {
  /** Semantic identity of the reservation, distinct from the selected durable ID. */
  readonly key: string;
  /** Exact immutable type and design definition shared by all eligible roles. */
  readonly definition: string;
  /** Stable representative selected after collecting authorized offers. */
  representative: EntityRecord;
}

/**
 * Intern the host's bounded fresh offers. Named reservations use the subject
 * identity within its continuity. Anonymous reservations share only by
 * explicitly offered identity, so two instances of one design stay distinct.
 *
 * This table exists for one logical attempt. Its aliases never mutate World
 * and convey no permission to publish a reservation.
 */
export class FreshReservations {
  /** Each offered reservation ID maps to its semantic identity. */
  private readonly byId = new Map<DurableId, SharedReservation>();
  /** Index of distinct provisional entities for the attempt. */
  private readonly byIdentity = new Map<string, SharedReservation>();

  /**
   * Admit another already validated, scope-authorized offer for an identity.
   * Distinct definitions for one subject would make replay and role evidence
   * depend on admission order. Reject them before creating a finite domain.
   *
   * @param record - Fresh entity record with a canonical type list and no committed match.
   */
  public add(record: EntityRecord): void {
    const key =
      record.subject === undefined
        ? canonicalJson(["anonymous", record.id])
        : canonicalJson(["subject", record.subject.continuity, record.subject.subject]);
    const definition = canonicalJson([record.types, record.design ?? null]);
    const byId = this.byId.get(record.id);
    const shared = this.byIdentity.get(key);
    if (
      (byId !== undefined && byId.key !== key) ||
      (shared !== undefined && shared.definition !== definition)
    )
      throw new RangeError("Conflicting fresh reservation definition");
    if (shared === undefined) {
      const reservation = { key, definition, representative: record };
      this.byIdentity.set(key, reservation);
      this.byId.set(record.id, reservation);
    } else {
      // Offer order has no authority over identity. Every linked role already
      // has a grant for this subject and exact definition through its own offer.
      if (record.id < shared.representative.id) shared.representative = record;
      this.byId.set(record.id, shared);
    }
  }

  /**
   * @param offered - Role's originally authorized candidate ID.
   * @returns Its canonical fresh record, or undefined for an existing entity ID.
   */
  public resolve(offered: DurableId): EntityRecord | undefined {
    return this.byId.get(offered)?.representative;
  }
}
