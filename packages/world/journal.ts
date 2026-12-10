import { canonicalHash, canonicalJson, parseDurableId, parseLocalId, parseSymbol } from "@scenurgy/contracts";
import type { DurableId } from "@scenurgy/contracts";
import { PersistentIndex } from "./index-tree";
import { WorldFault } from "./model";
import type { CommandOutcome, EventBatch, WorldEvent, WorldHead } from "./model";
import { WorldView } from "./reducer";

/** Trusted normalized command identity. Hash comes from the validated public gateway. */
export interface CommandIntent {
  readonly world:DurableId; readonly timeline:DurableId; readonly catalog:string;
  readonly commandId:DurableId; readonly hash:string; readonly expectedRevision?:number;
}

/** Host grant, not accepted from director JSON. This first slice authorizes specific types and IDs. */
export interface MutationGrant {
  readonly world:DurableId; readonly timeline:DurableId;
  readonly continuity:DurableId;
  readonly genesisTypes:readonly string[];
  readonly destroyIds:readonly DurableId[];
  readonly roles:readonly string[];
}

/** Opaque attempt/prepared handles are checked by journal-local object identity. */
export interface Attempt { readonly intent:CommandIntent; readonly head:WorldHead }
export interface Proposal { readonly events:readonly WorldEvent[]; readonly bindings:Readonly<Record<string,DurableId>> }
export interface CheckedProposal {
  readonly head:WorldHead; readonly hash:string; readonly proposal:Proposal;
  readonly before:WorldView; readonly after:WorldView;
}
export type ProposalVerifier = (candidate:CheckedProposal)=>boolean|Promise<boolean>;
export interface Prepared { readonly fingerprint:string }
export type BeginResult = {readonly kind:"Duplicate";readonly outcome:CommandOutcome}|{readonly kind:"Attempt";readonly attempt:Attempt};

interface AttemptState { readonly grant:MutationGrant; cancelled:boolean }
interface PreparedState { readonly attempt:Attempt;readonly candidate:CheckedProposal }
interface State {
  readonly head:WorldHead; readonly view:WorldView; readonly outcomes:PersistentIndex<CommandOutcome>;
  readonly batches:PersistentIndex<EventBatch>;
}

/** @param data - Owned acyclic plain-data snapshot. @returns Recursively frozen data. */
function freeze<T>(data:T):T {
  if(typeof data!=="object"||data===null||Object.isFrozen(data))return data;
  for(const value of Object.values(data))freeze(value);
  return Object.freeze(data);
}

/** @param value - Raw SHA-256 string. @returns Whether canonical digest. */
function digest(value:string):boolean { return value.length===64&&/^[0-9a-f]{64}$/u.test(value); }

/** @param value - Sequence start. @returns Lexically sortable key for safe integers. */
function sequenceKey(value:number):string { return String(value).padStart(16,"0"); }

/** @param head - Current head. @param events - Batch size. @returns Next safe counters. */
function nextHead(head:WorldHead,events:number):WorldHead {
  const revision=head.revision+1,nextSequence=head.nextSequence+events;
  if(!Number.isSafeInteger(revision)||!Number.isSafeInteger(nextSequence))throw new WorldFault("BudgetExceeded","World counter exhausted");
  return Object.freeze({...head,revision,nextSequence});
}

/**
 * In-memory serialized publication boundary. No await occurs during commit:
 * expensive verification operates on immutable captured input outside the
 * publication barrier. The whole state pointer changes only after all checks.
 * A later storage adapter must provide equivalent transactional guarantees.
 */
export class WorldJournal {
  private state:State;
  private readonly attempts=new WeakMap<Attempt,AttemptState>();
  private readonly prepared=new WeakMap<Prepared,PreparedState>();

  /** @param genesis - Authorized revision-zero head; seed/catalog fixed for this slice. */
  public constructor(genesis:WorldHead) {
    if(genesis.revision!==0||genesis.nextSequence!==1||!Number.isSafeInteger(genesis.writerEpoch)||genesis.writerEpoch<1||!digest(genesis.catalog))throw new WorldFault("InvalidProposal","Invalid revision-zero head");
    this.state={head:freeze(structuredClone(genesis)),view:WorldView.empty(),outcomes:PersistentIndex.empty(),batches:PersistentIndex.empty()};
  }

  /** @returns Current immutable head. */
  public head():WorldHead { return this.state.head; }
  /** @returns Current immutable logical read view; old views stay valid. */
  public read():WorldView { return this.state.view; }
  /** @param commandId - Authorized command identity. @returns Durable completed result, or unknown. */
  public outcome(commandId:DurableId):CommandOutcome|undefined { return this.state.outcomes.get(commandId); }

  /** @param after - Exclusive first-sequence cursor. @param limit - Bounded batch count. @returns Immutable batch page. */
  public batches(after:number|undefined,limit:number):readonly EventBatch[] {
    if(!Number.isSafeInteger(limit)||limit<1||limit>100)throw new WorldFault("BudgetExceeded","Invalid journal page size");
    return Object.freeze(this.state.batches.page("",after===undefined?undefined:sequenceKey(after),limit).map(([,batch])=>batch));
  }

  /** Advance writer fence; old attempts fail even at the same semantic revision. @returns New epoch. */
  public acquireWriter():number {
    const writerEpoch=this.state.head.writerEpoch+1;
    if(!Number.isSafeInteger(writerEpoch))throw new WorldFault("BudgetExceeded","Writer epoch exhausted");
    this.state={...this.state,head:Object.freeze({...this.state.head,writerEpoch})};
    return writerEpoch;
  }

  /** @param intent - Authorized command identity. @returns Stored result or undefined; hash reuse fails. */
  private duplicate(intent:CommandIntent):CommandOutcome|undefined {
    const outcome=this.outcome(intent.commandId);
    if(outcome!==undefined&&outcome.hash!==intent.hash)throw new WorldFault("CommandConflict","Command ID reused with different hash");
    return outcome;
  }

  /**
   * Check identity and authorization before dedup, then check dedup before stale
   * revision. This lets a retry after lost reply return its original outcome.
   * @param intent - Gateway-derived command identity. @param grant - Host-issued scope.
   * @returns Existing outcome or newly fenced attempt.
   */
  public begin(intent:CommandIntent,grant:MutationGrant):BeginResult {
    const head=this.state.head;
    if(intent.world!==head.world||intent.timeline!==head.timeline||grant.world!==head.world||grant.timeline!==head.timeline)throw new WorldFault("Unauthorized","World or timeline mismatch");
    if(intent.catalog!==head.catalog||!digest(intent.hash))throw new WorldFault("InvalidProposal","Invalid command pin");
    const previous=this.duplicate(intent);
    if(previous!==undefined)return {kind:"Duplicate",outcome:previous};
    if(intent.expectedRevision!==undefined&&intent.expectedRevision!==head.revision)throw new WorldFault("StaleRevision","Explicit revision mismatch");
    const attempt=Object.freeze({intent:freeze(structuredClone(intent)),head});
    this.attempts.set(attempt,{grant:freeze(structuredClone(grant)),cancelled:false});
    return {kind:"Attempt",attempt};
  }

  /** @param attempt - Owned attempt handle. @returns Current admission state. */
  private active(attempt:Attempt):AttemptState {
    const state=this.attempts.get(attempt);
    if(state===undefined)throw new WorldFault("Unauthorized","Unknown attempt");
    if(state.cancelled)throw new WorldFault("Cancelled","Attempt cancelled");
    if(attempt.head.writerEpoch!==this.state.head.writerEpoch)throw new WorldFault("StaleWriter","Writer fence changed");
    if(attempt.head.revision!==this.state.head.revision)throw new WorldFault("StaleRevision","Exact revision changed");
    return state;
  }

  /** @param attempt - Owned attempt handle. @returns Whether cancellation was recorded before publication. */
  public cancel(attempt:Attempt):boolean {
    const state=this.attempts.get(attempt);
    if(state===undefined||state.cancelled||this.outcome(attempt.intent.commandId)!==undefined)return false;
    state.cancelled=true;
    return true;
  }

  /**
   * Validate the initial event vocabulary and explicit host grant. This is
   * not a substitute for the later independent joint geometry/evidence verifier.
   * @param proposal - Captured proposal. @param grant - Captured host scope.
   * @param after - Pure post-state. 
   */
  private validate(proposal:Proposal,grant:MutationGrant,after:WorldView):void {
    if(proposal.events.length<1)throw new WorldFault("InvalidProposal","Empty mutation batch");
    for(const event of proposal.events) {
      if(event.kind==="Entity.Genesis") {
        const e=event.entity;
        parseDurableId(e.id,"/entity/id");
        if(e.types.length===0||new Set(e.types).size!==e.types.length)throw new WorldFault("InvalidProposal","Invalid type set");
        for(const type of e.types) {
          parseSymbol(type,"/entity/types");
          if(!grant.genesisTypes.includes(type))throw new WorldFault("Unauthorized","Genesis type outside grant");
        }
        if(e.design!==undefined)parseSymbol(e.design,"/entity/design");
        if(e.subject!==undefined) {
          parseSymbol(e.subject.subject,"/entity/subject");
          if(e.subject.continuity!==grant.continuity)throw new WorldFault("Unauthorized","Subject continuity outside grant");
        }
      } else if(!grant.destroyIds.includes(event.entity))throw new WorldFault("Unauthorized","Destruction outside grant");
    }
    const keys=Object.keys(proposal.bindings);
    if(keys.length!==grant.roles.length||new Set(grant.roles).size!==grant.roles.length)throw new WorldFault("InvalidProposal","Missing or additional role bindings");
    for(const [key,value] of Object.entries(proposal.bindings)) {
      parseLocalId(key,"/bindings");
      if(!grant.roles.includes(key)||after.entity(value)?.status!=="live")throw new WorldFault("InvalidProposal","Invalid role binding");
    }
  }

  /**
   * Compute immutable candidate/post-state outside publication, and ask a
   * trusted independent verifier to approve exactly this candidate. An
   * untrusted worker cannot manufacture the journal-local prepared handle.
   * @param attempt - Fenced admission. @param proposal - Typed proposed events and bindings.
   * @param verify - Host-owned verifier (never director-provided code).
   * @returns Opaque checked handle; no state is mutated.
   */
  public async prepare(attempt:Attempt,proposal:Proposal,verify:ProposalVerifier):Promise<Prepared> {
    const state=this.active(attempt);
    canonicalJson(proposal); // Bound the raw data before cloning.
    const snapshot=freeze(structuredClone(proposal));
    const before=this.state.view;
    const after=before.reduce(snapshot.events);
    this.validate(snapshot,state.grant,after);
    const hash=await canonicalHash({head:attempt.head,intent:attempt.intent,proposal:snapshot});
    this.active(attempt);
    const candidate=Object.freeze({head:attempt.head,hash,proposal:snapshot,before,after});
    if(!await verify(candidate))throw new WorldFault("InvalidProposal","Independent verifier rejected candidate");
    this.active(attempt);
    const handle=Object.freeze({fingerprint:hash});
    this.prepared.set(handle,{attempt,candidate});
    return handle;
  }

  /**
   * Synchronous atomic publication. Compare exact revision and writer epoch,
   * check live cancellation, then install new view, batch and dedup result
   * together. No network, worker, renderer or verifier is awaited here.
   * @param handle - Journal-issued prepared candidate.
   * @returns Stored outcome, including idempotent retry.
   */
  public commit(handle:Prepared):CommandOutcome {
    const checked=this.prepared.get(handle);
    if(checked===undefined)throw new WorldFault("Unauthorized","Unknown prepared handle");
    const {attempt,candidate}=checked;
    const previous=this.duplicate(attempt.intent);
    if(previous!==undefined)return previous;
    this.active(attempt);
    const head=nextHead(this.state.head,candidate.proposal.events.length);
    const outcome=Object.freeze({commandId:attempt.intent.commandId,hash:attempt.intent.hash,revision:head.revision,bindings:candidate.proposal.bindings});
    const batch:EventBatch=Object.freeze({schemaVersion:1,world:head.world,timeline:head.timeline,catalog:head.catalog,
      priorRevision:attempt.head.revision,revision:head.revision,writerEpoch:head.writerEpoch,
      firstSequence:attempt.head.nextSequence,nextSequence:head.nextSequence,events:candidate.proposal.events,outcome});
    const next:State={head,view:candidate.after,outcomes:this.state.outcomes.set(outcome.commandId,outcome),
      batches:this.state.batches.set(sequenceKey(batch.firstSequence),batch)};
    this.state=next; // Single synchronous publication point.
    return outcome;
  }
}
