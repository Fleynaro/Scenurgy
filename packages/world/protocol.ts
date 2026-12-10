import { canonicalJson,decodeStrictJson,GenerationGateway } from "@scenurgy/contracts";
import type { Admission,AdmissionInstrumentation,Catalog,GenerationAuthority,GenerationIR } from "@scenurgy/contracts";
import type { CommandCancellation,CommandCancellationGrant,CommandIntent,WorldJournal } from "./journal";
import { WorldFault } from "./model";
import type { CommandReceipt,WorldHead } from "./model";
import { WorldQuery } from "./query";
import type { QueryResult,ReadGrant } from "./query";
import { freezeWorldData } from "./proposal";

/** Explicit host authority; a read-only caller cannot turn a query into genesis. */
export interface ProtocolAuthority {
  readonly generation:GenerationAuthority;
  readonly read:ReadGrant;
  readonly canGenerate:boolean;
}

/** Admission is not a generated-world receipt. T04/T05 will consume this immutable ticket. */
export interface GenerationTicket {
  readonly kind:"GenerationPending";
  readonly head:WorldHead;
  readonly ir:GenerationIR;
  readonly intent:CommandIntent;
}

/** Historical result returned for an unchanged, authorized terminal delivery. */
export interface GenerationFinalized {
  /** The command is already finalized under its original World cursor. */
  readonly kind:"GenerationFinalized";
  /** Success or cancellation retained by the authoritative writer. */
  readonly receipt:CommandReceipt;
}
export type ProtocolResult = Extract<Admission,{kind:"Discovery"}> | QueryResult | GenerationTicket | GenerationFinalized;

/**
 * Common director/GUI entry for metadata, read-only queries and generation
 * admission. It deliberately does not execute an unimplemented solver or
 * claim static geometry evidence. Publication remains in WorldJournal.
 */
export class WorldProtocol {
  private readonly authority:ProtocolAuthority;
  private readonly gateway:GenerationGateway;
  private readonly queries:WorldQuery;

  /** @param journal - Host-owned World. @param catalog - Pinned metadata. @param authority - Trusted read/generation envelope. @param instrumentation - Optional admission tracing. */
  public constructor(private readonly journal:WorldJournal,private readonly catalog:Catalog,
    authority:ProtocolAuthority,instrumentation?:AdmissionInstrumentation) {
    this.authority=freezeWorldData(structuredClone(authority));
    this.gateway=new GenerationGateway(catalog,this.authority.generation,instrumentation);
    this.queries=new WorldQuery(journal,catalog,this.authority.read);
  }

  /**
   * Route a bounded plain-data request through the appropriate strict validator.
   * Generation tickets contain the normalized hash and a consistent current head;
   * a consumer must still call begin/prepare/commit with host-issued grants.
   * @param input - JSON text or TS/form draft.
   * @returns Discovery, read facts, a new generation ticket or an authorized historical receipt.
   */
  public async handle(input:unknown):Promise<ProtocolResult> {
    const raw=typeof input==="string"?decodeStrictJson(input):decodeStrictJson(canonicalJson(input));
    if(typeof raw!=="object"||raw===null||!("op" in raw))throw new WorldFault("InvalidProposal","Missing public operation");
    if(raw.op==="World.Query")return this.queries.query(raw);
    if(raw.op==="World.Generate"&&!this.authority.canGenerate)throw new WorldFault("Unauthorized","Generation outside authority");
    // Dispatch needs only the operation discriminator. For raw JSON the
    // gateway must still see the original numeric lexemes before comparing
    // hard bounds or hashing the canonical values.
    const result=await this.gateway.admit(typeof input==="string"?input:raw);
    if(result.kind==="Discovery")return result;
    const ir=result.ir;
    const head=this.journal.head();
    if(ir.world!==head.world||ir.timeline!==head.timeline||ir.catalog!==head.catalog||this.catalog.lock!==head.catalog||ir.effectiveSeed!==head.seed)
      throw new WorldFault("Unauthorized","Generation ticket does not match World head");
    // Existing outcomes must be checked before an old explicit precondition.
    // No new attempt or commit is made in this public admission-only slice.
    const previous=this.journal.receipt(ir.commandId);
    if(previous!==undefined){
      if(previous.outcome.hash!==result.hash)throw new WorldFault("CommandConflict","Command ID reused with different hash");
      return Object.freeze({kind:"GenerationFinalized",receipt:previous});
    }
    this.journal.requireFreshTimelineCommandId(ir.commandId);
    if(ir.expectedRevision!==undefined&&ir.expectedRevision!==head.revision)
      throw new WorldFault("StaleRevision","Explicit revision mismatch");
    // Keep the captured base on the ticket. Inserting it into the canonical
    // intent would change the identity of an otherwise unchanged retry.
    return freezeWorldData({kind:"GenerationPending",head,ir,intent:{
      world:ir.world,timeline:ir.timeline,catalog:ir.catalog,commandId:ir.commandId,hash:result.hash,
      ...(ir.expectedRevision===undefined?{}:{expectedRevision:ir.expectedRevision}),
    }});
  }

  /**
   * Host entry point for terminal cancellation. Releasing a UI or worker
   * lease continues to use attempt retirement. Only this authorized operation
   * can declare that no new attempt may publish the same command.
   *
   * @param cancellation - Exact admitted command identity to cancel.
   * @param grant - Trusted authorization under the current writer fence.
   * @returns The winning terminal receipt from the writer.
   */
  public cancelGeneration(cancellation:CommandCancellation,grant:CommandCancellationGrant):CommandReceipt {
    const authority=this.authority.generation;
    if(!this.authority.canGenerate||cancellation.world!==authority.world||cancellation.timeline!==authority.timeline)
      throw new WorldFault("Unauthorized","Generation cancellation outside authority");
    return this.journal.cancelCommand(cancellation,grant);
  }
}
