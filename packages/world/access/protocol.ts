import { canonicalJson,ContractFault,decodeStrictJson,GenerationGateway,parseDurableId } from "@scenurgy/contracts";
import type { Admission,AdmissionInstrumentation,Catalog,GenerationAuthority,GenerationIR } from "@scenurgy/contracts";
import type { Attempt,CommandCancellation,CommandCancellationGrant,CommandIntent,WorldJournal } from "../history/journal";
import { WorldFault } from "../state/model";
import type { CommandReceipt,WorldHead } from "../state/model";
import { WorldQuery } from "./query";
import type { QueryResult,ReadGrant } from "./query";
import { freezeWorldData } from "../state/proposal";

/** Explicit host authority; a read-only caller cannot turn a query into genesis. */
export interface ProtocolAuthority {
  readonly generation:GenerationAuthority;
  readonly read:ReadGrant;
  readonly canGenerate:boolean;
}

/** Dependencies for reconciling a completed delivery under its recorded metadata. */
export interface WorldProtocolOptions {
  /** Host-verified immutable metadata, keyed by exact historical lock. */
  readonly historicalCatalogs?: ReadonlyMap<string,Catalog>;
  /** Optional trusted read policy for objects created after this protocol was opened.
   * @param snapshot - Same immutable revision queried before any asynchronous work.
   * @returns Replacement visibility lists only. The caller cannot alter World, setting,
   * continuity, timeline or any generation authority by submitting a selector. */
  readonly readVisibility?: (snapshot:ReturnType<WorldJournal["snapshot"]>) =>
    Pick<ReadGrant,"entities"|"relations"|"subjects">;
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
  private readonly visibility:WorldProtocolOptions["readVisibility"];
  /** Detached index so an asynchronous admission sees a stable set of pins. */
  private readonly historicalCatalogs:ReadonlyMap<string,Catalog>;

  /**
   * @param journal - Host-owned World.
   * @param catalog - Pinned metadata for new work and current queries.
   * @param authority - Trusted read/generation envelope, also checked on redelivery.
   * @param instrumentation - Optional admission tracing for current and historical normalization.
   * @param options - Exact historical dependency source supplied by the host.
   */
  public constructor(private readonly journal:WorldJournal,private readonly catalog:Catalog,
    authority:ProtocolAuthority,private readonly instrumentation?:AdmissionInstrumentation,options:WorldProtocolOptions={}) {
    this.authority=freezeWorldData(structuredClone(authority));
    this.gateway=new GenerationGateway(catalog,this.authority.generation,instrumentation);
    this.queries=new WorldQuery(journal,catalog,this.authority.read);
    this.visibility=options.readVisibility;
    this.historicalCatalogs=new Map(options.historicalCatalogs);
  }

  /**
   * A historical catalog is usable for canonicalization only after matching an
   * authorized command's own envelope and retained pin. Ordinary requests use
   * the active gateway and never gain permission from a retained artifact.
   * @param raw - Decoded routing envelope; the gateway still validates the complete request.
   * @returns The applicable current or historical admission gateway.
   */
  private generationGateway(raw:object):GenerationGateway {
    const authority=this.authority.generation;
    const head=this.journal.head();
    if(!this.authority.canGenerate||!("world" in raw)||raw.world!==head.world||raw.world!==authority.world||
      !("timeline" in raw)||raw.timeline!==head.timeline||raw.timeline!==authority.timeline)
      throw new WorldFault("Unauthorized","Generation outside authority");
    const id=parseDurableId("commandId" in raw?raw.commandId:undefined,"/commandId");
    const receipt=this.journal.receipt(id);
    if(receipt===undefined||!("catalog" in raw)||raw.catalog!==receipt.catalog)return this.gateway;
    // Journal publication and recovery both validate the one supported
    // version pair. Event-only legacy imports intentionally carry no pair.
    if(receipt.admission===undefined)
      throw new ContractFault("PackageUnavailable","/schemaVersion","Historical admission policy unavailable");
    if(receipt.catalog===this.catalog.lock&&receipt.catalog===authority.catalogId)return this.gateway;
    const pinned=this.historicalCatalogs.get(receipt.catalog);
    if(pinned?.lock!==receipt.catalog)
      throw new ContractFault("PackageUnavailable","/catalog",`Historical catalog unavailable: ${receipt.catalog}`);
    return new GenerationGateway(pinned,{...authority,catalogId:receipt.catalog},this.instrumentation);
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
    if(raw.op==="World.Query") {
      if(!this.visibility)return this.queries.query(raw);
      // Derive visibility from the host's snapshot, never from the requested IDs.
      // A reentrant writer must not lend the previous grant to a different head.
      const snapshot=this.journal.snapshot();
      const {entities,relations,subjects}=this.visibility(snapshot);
      if(snapshot.head!==this.journal.head())throw new WorldFault("StaleRevision","Read policy changed its source");
      return new WorldQuery(this.journal,this.catalog,{...this.authority.read,entities,relations,subjects}).query(raw);
    }
    const gateway=raw.op==="World.Generate"?this.generationGateway(raw):this.gateway;
    // Dispatch needs only the operation discriminator. For raw JSON the
    // gateway must still see the original numeric lexemes before comparing
    // hard bounds or hashing the canonical values.
    const result=await gateway.admit(typeof input==="string"?input:raw);
    if(result.kind==="Discovery")return result;
    const ir=result.ir;
    const head=this.journal.head();
    if(ir.world!==head.world||ir.timeline!==head.timeline||ir.effectiveSeed!==head.seed)
      throw new WorldFault("Unauthorized","Generation ticket does not match World head");
    // Read again after asynchronous hashing. A command may have finalized in
    // the interim, even if another write has already changed the active pin.
    const previous=this.journal.receipt(ir.commandId);
    if(previous!==undefined){
      if(previous.catalog!==ir.catalog||previous.outcome.hash!==result.hash)
        throw new WorldFault("CommandConflict","Command ID reused with different catalog lock or hash");
      return Object.freeze({kind:"GenerationFinalized",receipt:previous});
    }
    if(ir.catalog!==head.catalog||this.catalog.lock!==head.catalog)
      throw new WorldFault("Unauthorized","Generation ticket does not match World head catalog");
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
   * @param expected - Optional exact attempt, not a serialized command field.
   * @returns The winning terminal receipt from the writer.
   */
  public cancelGeneration(cancellation:CommandCancellation,grant:CommandCancellationGrant,expected?:Attempt):CommandReceipt {
    const authority=this.authority.generation;
    if(!this.authority.canGenerate||cancellation.world!==authority.world||cancellation.timeline!==authority.timeline)
      throw new WorldFault("Unauthorized","Generation cancellation outside authority");
    return this.journal.cancelCommand(cancellation,grant,expected);
  }
}
