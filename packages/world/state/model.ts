import type { DurableId, WorldSeed } from "@scenurgy/contracts";
import type { PlanarReservation, PlanarReservationUse } from "./reservations";
import type { WorldMechanismWrite } from "./mechanism";
import type { AssetBinding } from "../history/asset-binding";

/** Durable authority head; a writer fence may advance without a semantic revision. */
export interface WorldHead {
  readonly world: DurableId; readonly timeline: DurableId; readonly seed: WorldSeed;
  readonly catalog: string; readonly revision: number; readonly nextSequence: number; readonly writerEpoch: number;
  /** Number of finalized command receipts, including those without domain events. */
  readonly commandCursor: number;
  /** Exact read-only parent prefix for a continuation timeline. */
  readonly parent?: TimelineForkPoint;
}

/** Revision-zero admission also accepts a legacy head without the empty receipt cursor. */
export type WorldGenesis = Omit<WorldHead,"commandCursor"|"parent"> & { readonly commandCursor?:number };

/** Parent head coordinates used to recover a fork without reinterpreting inherited receipts. */
export interface TimelineForkPoint {
  /** Parent timeline whose events and outcomes retain their original identity. */
  readonly timeline: DurableId;
  /** Parent logical revision at the split. */
  readonly revision: number;
  /** First event sequence outside the parent's inherited prefix. */
  readonly nextSequence: number;
  /** Last finalized command cursor inside the inherited prefix. */
  readonly commandCursor: number;
}

/** A named individual is keyed by continuity and subject, not its mesh or design class. */
export interface SubjectKey { readonly continuity: DurableId; readonly subject: string }

/** Immutable committed logical identity, including a tombstone after destruction. */
export interface EntityRecord {
  readonly id: DurableId; readonly types: readonly string[]; readonly design?: string;
  readonly subject?: SubjectKey; readonly status: "live" | "destroyed";
}

/** A typed logical edge between stable identities; neither endpoint needs a resident mesh. */
export interface RelationRecord {
  readonly from:DurableId; readonly relation:string; readonly to:DurableId;
}

/** Exact direct-membership selector. Closure does not imply spatial or physical completeness. */
export interface RelationScope {
  readonly owner:DurableId; readonly relation:string; readonly direction:"out"|"in";
}

/** A trusted witness covers one exact logical membership selector. */
export interface ScopeEvidence {
  readonly scope:RelationScope;
  /** Immutable proof digest checked by the host-owned proposal verifier. */
  readonly witness:string;
}

/** Empty and unknown are deliberately distinct; pagination is orthogonal to completeness. */
export type ScopeCompleteness = {readonly kind:"unknown"} | {readonly kind:"closed";readonly witness:string};

/** Exact, host-authorized transition between retained SHA-256 metadata locks. */
export interface CatalogTransition {
  /** Catalog that authorized the maintenance command. */
  readonly previous: string;
  /** Independently verified catalog pinned by the resulting World head. */
  readonly next: string;
}

/** A domain interpretation of an appended constraint belongs to its pinned verifier.
 * World owns the subject, command identity and revision. A receipt alone cannot carry
 * a durable promise that a future planning attempt must still respect. */
export interface ConstraintWitness {
  /** Envelope version independent of the installed proof language. */
  readonly schemaVersion: 1;
  /** Existing subject whose immutable evidence stream receives this record. */
  readonly owner: DurableId;
  /** Namespaced proof language, authorized separately for each subject. */
  readonly type: string;
  /** Catalog used to interpret the body when this record was admitted. */
  readonly catalog: string;
  /** Revision that first makes this evidence visible. */
  readonly revision: number;
  /** Original normalized command hash, including the director's hard pins. */
  readonly intent: string;
  /** Canonical hash of the detached payload. Cold readers must recompute it. */
  readonly digest: string;
  /** Strict JSON data with meaning checked by the installation at publication and readback. */
  readonly data: Readonly<Record<string, unknown>>;
}

/** Versioned logical events. No Babylon objects or runtime effects enter the journal. */
export type WorldEvent =
  | { readonly kind: "Entity.Genesis"; readonly entity: Omit<EntityRecord,"status"> }
  | { readonly kind: "Entity.Destroy"; readonly entity: DurableId }
  | { readonly kind: "Relation.Add" | "Relation.Remove"; readonly edge:RelationRecord }
  | { readonly kind: "Constraint.Append"; readonly constraint: ConstraintWitness }
  | { readonly kind: "Scope.Close"; readonly evidence:ScopeEvidence }
  | { readonly kind: "Reservation.Claim"; readonly reservation: PlanarReservation }
  | { readonly kind: "Reservation.Use"; readonly use: PlanarReservationUse }
  | { readonly kind: "Asset.Bind"; readonly binding: AssetBinding }
  | { readonly kind: "Mechanism.Command"; readonly mechanism: WorldMechanismWrite }
  | { readonly kind: "Catalog.Update"; readonly transition: CatalogTransition };

/** Bound command result. Roles are local to this command and refer to stable IDs. */
export interface CommandIdentityOutcome {
  /** Stable command identity in the originating timeline. */
  readonly commandId: DurableId;
  /** Original canonical request hash. */
  readonly hash: string;
  /** World revision at the winning publication or cancellation. */
  readonly revision: number;
}

/** Original binding of a successfully verified command. */
export interface CommandOutcome extends CommandIdentityOutcome {
  readonly bindings: Readonly<Record<string,DurableId>>;
}

/** Versioned terminal record stored independently of the optional domain event batch. */
interface ReceiptMetadata {
  /** Receipt persistence schema, separate from the public request and event schemas. */
  readonly schemaVersion: 1;
  /** One-based order among all finalized receipts for this timeline. */
  readonly cursor: number;
  /** Durable identity of the authoritative World. */
  readonly world: DurableId;
  /** Timeline whose mutable history accepted the command. */
  readonly timeline: DurableId;
  /** Writer fence that finalized the receipt. */
  readonly writerEpoch: number;
  /** Exact catalog lock used for admission and publication. */
  readonly catalog: string;
  /** Request schema and normalizer pin. Legacy event-only history has no stored pin. */
  readonly admission?: { readonly schemaVersion: 1; readonly normalizerVersion: 1 };
}

/** Successful finalization, which may be receipt-only. */
export interface CommittedReceipt extends ReceiptMetadata {
  /** Finalized successful result. Receipt-only success still has verified bindings. */
  readonly kind: "Committed";
  /** First event sequence when the result has a World delta. */
  readonly firstSequence?: number;
  /** Original published outcome, retained even when a bound identity later becomes a tombstone. */
  readonly outcome: CommandOutcome;
}

/** Terminal cancellation won the serialized command race. */
export interface CancelledReceipt extends ReceiptMetadata {
  /** The command can no longer authorize any new proposal. */
  readonly kind: "Cancelled";
  /** Immutable attempted command identity. Cancellation publishes no bindings. */
  readonly outcome: CommandIdentityOutcome;
}

/** Exactly one terminal winner per command, persisted under the independent cursor. */
export type CommandReceipt = CommittedReceipt | CancelledReceipt;

/** Independently retrieved, integrity-verified prefixes paired by one frozen head. */
export interface WorldReplayCheckpoint {
  /** Authoritative checkpoint with both cursors and pins. */
  readonly head: WorldHead;
  /** Ordered event prefix through the head's next sequence. */
  readonly batches: readonly EventBatch[];
  /** Ordered terminal receipt prefix through the head's command cursor. */
  readonly receipts: readonly CommandReceipt[];
}
/** One atomic immutable event batch; sequence bounds are half-open. */
export interface EventBatch {
  readonly schemaVersion: 1; readonly world: DurableId; readonly timeline: DurableId; readonly catalog: string;
  readonly priorRevision: number; readonly revision: number; readonly writerEpoch: number;
  readonly firstSequence: number; readonly nextSequence: number;
  readonly events: readonly WorldEvent[]; readonly outcome: CommandOutcome;
}

/** Boundary classifications do not claim solver infeasibility. */
export type WorldFaultCode = "InvalidProposal" | "StaleRevision" | "StaleObservation" | "StaleWriter" | "Cancelled" | "CommandConflict" | "Unauthorized" | "SubjectBound" | "ReservationConflict" | "BudgetExceeded";

/** Transaction failure leaves the previous authoritative snapshot intact. */
export class WorldFault extends Error {
  /** @param code - Stable failure classification. @param message - Diagnostic. */
  public constructor(public readonly code: WorldFaultCode,message:string) { super(message); this.name="WorldFault"; }
}
