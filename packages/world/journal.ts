import { canonicalHash, canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import type { DurableId } from "@scenurgy/contracts";
import { PersistentIndex } from "./index-tree";
import { WorldFault } from "./model";
import type { CommandOutcome, EventBatch, WorldEvent, WorldHead, RelationScope } from "./model";
import { WorldView } from "./reducer";
import { decodeProposal, freezeWorldData } from "./proposal";
import { observeClaim } from "./command-observation";
import type { CommandInstrumentation } from "./command-observation";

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
  /** Named genesis is explicitly granted; an unknown binding is not permission. */
  readonly subjectGenesis:readonly string[];
  readonly destroyIds:readonly DurableId[];
  /** Explicit relation edge write permissions, independent of type genesis. */
  /** Explicit logical scope closure permissions; independent witness verification is still required. */
  readonly closeScopes?:readonly RelationScope[];
  readonly relationWrites?:readonly {readonly from:DurableId;readonly relation:string;readonly to:DurableId}[];
  readonly roles:readonly string[];
}

/** Opaque attempt/prepared handles are checked by journal-local object identity. */
export interface Attempt { readonly intent:CommandIntent; readonly head:WorldHead; readonly observationEpoch:number }
export interface Proposal { readonly events:readonly WorldEvent[]; readonly bindings:Readonly<Record<string,DurableId>> }
export interface CheckedProposal {
  readonly head:WorldHead; readonly hash:string; readonly proposal:Proposal;
  readonly before:WorldView; readonly after:WorldView;
}
export type ProposalVerifier = (candidate:CheckedProposal)=>boolean|Promise<boolean>;
export interface Prepared { readonly fingerprint:string }
/** Admission distinguishes a claim owner's work from matching deliveries. */
export type BeginResult =
  | {readonly kind:"Duplicate";readonly outcome:CommandOutcome}
  | {readonly kind:"Attempt";readonly attempt:Attempt}
  | {readonly kind:"Active";readonly revision:number;readonly writerEpoch:number};

/** Trusted resources and telemetry for one in-memory writer. */
export interface WorldJournalOptions {
  /** Maximum unresolved command identities retained at once. */
  readonly maxActiveCommands?: number;
  /** Optional World command observability adapter. */
  readonly instrumentation?: CommandInstrumentation;
}

interface AttemptState { readonly grant:MutationGrant; cancelled:boolean }
interface PreparedState { readonly attempt:Attempt;readonly candidate:CheckedProposal }
interface State {
  readonly head:WorldHead; readonly view:WorldView; readonly outcomes:PersistentIndex<CommandOutcome>;
  readonly batches:PersistentIndex<EventBatch>;
  /** Active canonical command identity and the only attempt that can produce evidence for it. */
  readonly claims:PersistentIndex<Attempt>;
  /** Number of unresolved identity claims, excluding terminal receipts. */
  readonly claimCount:number;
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
  private observationEpoch=0;
  private readonly attempts=new WeakMap<Attempt,AttemptState>();
  private readonly prepared=new WeakMap<Prepared,PreparedState>();
  /** Host admission cap applied before retaining another command identity. */
  private readonly claimLimit:number;
  /** Bounded synchronous diagnostics under the caller's trace. */
  private readonly instrumentation:CommandInstrumentation|undefined;

  /**
   * @param genesis - Authorized revision-zero head; seed/catalog fixed for this slice.
   * @param options - Admission resources and telemetry selected by the World host.
   */
  public constructor(genesis:WorldHead,options:WorldJournalOptions={}) {
    if(genesis.revision!==0||genesis.nextSequence!==1||!Number.isSafeInteger(genesis.writerEpoch)||genesis.writerEpoch<1||!digest(genesis.catalog))throw new WorldFault("InvalidProposal","Invalid revision-zero head");
    parseDurableId(genesis.world,"/world");
    parseDurableId(genesis.timeline,"/timeline");
    if(parseWorldSeed(genesis.seed)!==genesis.seed)throw new WorldFault("InvalidProposal","Noncanonical World seed");
    this.claimLimit=options.maxActiveCommands??128;
    if(!Number.isSafeInteger(this.claimLimit)||this.claimLimit<1)throw new RangeError("Invalid command claim budget");
    this.instrumentation=options.instrumentation;
    this.state={
      head:freezeWorldData(structuredClone(genesis)),view:WorldView.empty(),outcomes:PersistentIndex.empty(),
      batches:PersistentIndex.empty(),claims:PersistentIndex.empty(),claimCount:0,
    };
  }

  /**
   * Rebuild derived indexes and dedup outcomes from an already integrity-verified
   * event stream. Structural/counter checks catch inconsistent records; this is
   * not yet the checkpoint hash/resource verification or IndexedDB adapter.
   * @param genesis - Revision-zero head.
   * @param batches - Ordered committed event batches from storage.
   * @param writerEpoch - Durable final writer fence, including acquisitions without a batch.
   * @returns Restored in-memory journal; historical effects are not executed.
   */
  public static replay(genesis:WorldHead,batches:readonly EventBatch[],writerEpoch:number):WorldJournal {
    const journal=new WorldJournal(genesis);
    for(const batch of batches) {
      const current=journal.state;
      const head=current.head;
      if(![1].includes(batch.schemaVersion)||batch.world!==head.world||batch.timeline!==head.timeline||batch.catalog!==head.catalog||
        batch.priorRevision!==head.revision||batch.revision!==head.revision+1||batch.firstSequence!==head.nextSequence||
        !Number.isSafeInteger(batch.writerEpoch)||batch.writerEpoch<head.writerEpoch||batch.nextSequence!==head.nextSequence+batch.events.length||
        batch.outcome.revision!==batch.revision||!digest(batch.outcome.hash)||current.outcomes.get(batch.outcome.commandId)!==undefined)
        throw new WorldFault("InvalidProposal","Invalid replay batch chain");
      parseDurableId(batch.outcome.commandId,"/outcome/commandId");
      const proposal=decodeProposal({events:batch.events,bindings:batch.outcome.bindings});
      if(canonicalJson(proposal.events)!==canonicalJson(batch.events))throw new WorldFault("InvalidProposal","Noncanonical event batch");
      const view=current.view.reduce(proposal.events);
      for(const id of Object.values(proposal.bindings))if(view.entity(id)?.status!=="live")throw new WorldFault("InvalidProposal","Invalid replay binding");
      const next=nextHead({...head,writerEpoch:batch.writerEpoch},proposal.events.length);
      const outcome=Object.freeze({...batch.outcome,bindings:proposal.bindings});
      const restored:EventBatch=Object.freeze({...batch,events:proposal.events,outcome});
      journal.state={...current,head:next,view,outcomes:current.outcomes.set(outcome.commandId,outcome),batches:current.batches.set(sequenceKey(restored.firstSequence),restored)};
    }
    if(!Number.isSafeInteger(writerEpoch)||writerEpoch<journal.state.head.writerEpoch)throw new WorldFault("InvalidProposal","Invalid restored writer fence");
    journal.state={...journal.state,head:Object.freeze({...journal.state.head,writerEpoch})};
    return journal;
  }

  /** @returns One consistent head/view pair, captured without yielding. */
  public snapshot(): { readonly head:WorldHead; readonly view:WorldView } { return Object.freeze({head:this.state.head,view:this.state.view}); }

  /**
   * Invalidate current-observation certificates without a durable event.
   * The host must call this at the authoritative simulation barrier for
   * relevant moving-obstruction or other transient precondition changes.
   * Conservatively fences every outstanding attempt in this first slice.
   * @returns New observation epoch.
   */
  public invalidateObservations():number {
    if(!Number.isSafeInteger(this.observationEpoch+1))throw new WorldFault("BudgetExceeded","Observation epoch exhausted");
    return ++this.observationEpoch;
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
   * @returns Historical outcome, active progress or a new fenced owner.
   */
  public begin(intent:CommandIntent,grant:MutationGrant):BeginResult {
    return observeClaim(this.instrumentation,()=>this.claim(intent,grant),()=>this.state.claimCount);
  }

  /**
   * Atomically claim an unchanged command without yielding. Matching active
   * deliveries receive progress without a second dispatch handle. When a
   * transient, revision or writer fence retires work, one authorized retry
   * can replace its attempt under the original identity and hash.
   *
   * @param intent - Canonical command identity authenticated by the host.
   * @param grant - Revalidated authority for this delivery.
   * @returns Historical receipt, existing progress or the new owned attempt.
   */
  private claim(intent:CommandIntent,grant:MutationGrant):BeginResult {
    const head=this.state.head;
    if(intent.world!==head.world||intent.timeline!==head.timeline||grant.world!==head.world||grant.timeline!==head.timeline)throw new WorldFault("Unauthorized","World or timeline mismatch");
    if(intent.catalog!==head.catalog||!digest(intent.hash))throw new WorldFault("InvalidProposal","Invalid command pin");
    const previous=this.duplicate(intent);
    if(previous!==undefined)return {kind:"Duplicate",outcome:previous};
    const claimed=this.state.claims.get(intent.commandId);
    if(claimed!==undefined&&claimed.intent.hash!==intent.hash)
      throw new WorldFault("CommandConflict","Command ID reused with different hash");
    if(intent.expectedRevision!==undefined&&intent.expectedRevision!==head.revision)throw new WorldFault("StaleRevision","Explicit revision mismatch");
    if(claimed!==undefined&&claimed.head.revision===head.revision&&claimed.head.writerEpoch===head.writerEpoch&&
      claimed.observationEpoch===this.observationEpoch&&this.attempts.get(claimed)?.cancelled===false)
      return {kind:"Active",revision:head.revision,writerEpoch:head.writerEpoch};
    if(claimed===undefined&&this.state.claimCount>=this.claimLimit)
      throw new WorldFault("BudgetExceeded","Active command claim limit exceeded");
    const attempt=Object.freeze({intent:freezeWorldData(structuredClone(intent)),head,observationEpoch:this.observationEpoch});
    this.attempts.set(attempt,{grant:freezeWorldData(structuredClone(grant)),cancelled:false});
    this.state={...this.state,claims:this.state.claims.set(intent.commandId,attempt),claimCount:this.state.claimCount+Number(claimed===undefined)};
    return {kind:"Attempt",attempt};
  }

  /** @param attempt - Owned attempt handle. @returns Current admission state. */
  private active(attempt:Attempt):AttemptState {
    const state=this.attempts.get(attempt);
    if(state===undefined)throw new WorldFault("Unauthorized","Unknown attempt");
    if(state.cancelled)throw new WorldFault("Cancelled","Attempt cancelled");
    if(attempt.head.writerEpoch!==this.state.head.writerEpoch)throw new WorldFault("StaleWriter","Writer fence changed");
    if(attempt.head.revision!==this.state.head.revision)throw new WorldFault("StaleRevision","Exact revision changed");
    if(attempt.observationEpoch!==this.observationEpoch)throw new WorldFault("StaleObservation","Current observation epoch changed");
    if(this.state.claims.get(attempt.intent.commandId)!==attempt)throw new WorldFault("Unauthorized","Attempt no longer owns command claim");
    return state;
  }

  /**
   * Retire one owned attempt. The immutable command identity remains claimed,
   * so a later authorized retry can begin with the same hash.
   * @param attempt - Owned attempt handle.
   * @returns Whether this attempt was retired before publication.
   */
  public cancel(attempt:Attempt):boolean {
    const state=this.attempts.get(attempt);
    if(state===undefined||state.cancelled||this.state.claims.get(attempt.intent.commandId)!==attempt)return false;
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
    for(const event of proposal.events) {
      if(event.kind==="Entity.Genesis") {
        const e=event.entity;
        for(const type of e.types) {
          if(!grant.genesisTypes.includes(type))throw new WorldFault("Unauthorized","Genesis type outside grant");
        }
        if(e.subject!==undefined) {
          if(!grant.subjectGenesis.includes(e.subject.subject))throw new WorldFault("Unauthorized","Named genesis outside grant");
          if(e.subject.continuity!==grant.continuity)throw new WorldFault("Unauthorized","Subject continuity outside grant");
        }
      } else if(event.kind==="Entity.Destroy") {
        if(!grant.destroyIds.includes(event.entity))throw new WorldFault("Unauthorized","Destruction outside grant");
      } else if(event.kind==="Scope.Close") {
        const scope=event.evidence.scope;
        if(grant.closeScopes?.some(item=>item.owner===scope.owner&&item.relation===scope.relation&&item.direction===scope.direction)!==true)throw new WorldFault("Unauthorized","Scope closure outside grant");
      } else {
        if(grant.relationWrites?.some(edge=>edge.from===event.edge.from&&edge.to===event.edge.to&&edge.relation===event.edge.relation)!==true)throw new WorldFault("Unauthorized","Relation write outside grant");
      }
    }
    const keys=Object.keys(proposal.bindings);
    if(keys.length!==grant.roles.length||new Set(grant.roles).size!==grant.roles.length)throw new WorldFault("InvalidProposal","Missing or additional role bindings");
    for(const [key,value] of Object.entries(proposal.bindings)) {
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
    const snapshot=decodeProposal(proposal);
    const before=this.state.view;
    const after=before.reduce(snapshot.events);
    this.validate(snapshot,state.grant,after);
    const hash=await canonicalHash({head:attempt.head,intent:attempt.intent,observationEpoch:attempt.observationEpoch,proposal:snapshot});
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
      batches:this.state.batches.set(sequenceKey(batch.firstSequence),batch),
      claims:this.state.claims.delete(outcome.commandId),claimCount:this.state.claimCount-1};
    this.state=next; // Single synchronous publication point.
    return outcome;
  }
}
