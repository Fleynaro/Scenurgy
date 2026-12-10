import type { DurableId, WorldSeed } from "@scenurgy/contracts";

/** Durable authority head; a writer fence may advance without a semantic revision. */
export interface WorldHead {
  readonly world: DurableId; readonly timeline: DurableId; readonly seed: WorldSeed;
  readonly catalog: string; readonly revision: number; readonly nextSequence: number; readonly writerEpoch: number;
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

/** Versioned logical events. No Babylon objects or runtime effects enter the journal. */
export type WorldEvent =
  | { readonly kind: "Entity.Genesis"; readonly entity: Omit<EntityRecord,"status"> }
  | { readonly kind: "Entity.Destroy"; readonly entity: DurableId }
  | { readonly kind: "Relation.Add" | "Relation.Remove"; readonly edge:RelationRecord }
  | { readonly kind: "Scope.Close"; readonly evidence:ScopeEvidence };

/** Bound command result. Roles are local to this command and refer to stable IDs. */
export interface CommandOutcome {
  readonly commandId: DurableId; readonly hash: string; readonly revision: number;
  readonly bindings: Readonly<Record<string,DurableId>>;
}

/** One atomic immutable event batch; sequence bounds are half-open. */
export interface EventBatch {
  readonly schemaVersion: 1; readonly world: DurableId; readonly timeline: DurableId; readonly catalog: string;
  readonly priorRevision: number; readonly revision: number; readonly writerEpoch: number;
  readonly firstSequence: number; readonly nextSequence: number;
  readonly events: readonly WorldEvent[]; readonly outcome: CommandOutcome;
}

/** Boundary classifications do not claim solver infeasibility. */
export type WorldFaultCode = "InvalidProposal" | "StaleRevision" | "StaleObservation" | "StaleWriter" | "Cancelled" | "CommandConflict" | "Unauthorized" | "SubjectBound" | "BudgetExceeded";

/** Transaction failure leaves the previous authoritative snapshot intact. */
export class WorldFault extends Error {
  /** @param code - Stable failure classification. @param message - Diagnostic. */
  public constructor(public readonly code: WorldFaultCode,message:string) { super(message); this.name="WorldFault"; }
}
