import type { WorldMechanismWrite } from "../state/mechanism";
import { canonicalHash, canonicalJson, parseDurableId, parseWorldSeed, planarContains, planarTicks } from "@scenurgy/contracts";
import type { DurableId } from "@scenurgy/contracts";
import { hashAssetRecipe } from "@scenurgy/asset-sdk";
import { PersistentIndex } from "../access/index-tree";
import { WorldFault } from "../state/model";
import type { CancelledReceipt, CatalogTransition, CommandOutcome, CommandReceipt, CommittedReceipt, EventBatch, WorldEvent, WorldGenesis, WorldHead, WorldReplayCheckpoint, RelationScope } from "../state/model";
import type { WorldView } from "../state/reducer";
import { decodeProposal, digest, freezeWorldData } from "../state/proposal";
import { observeCommand } from "./command-observation";
import type { CommandInstrumentation } from "./command-observation";
import { appendHistory, catalogAfter, emptyHistory, nextHead, replayHistory, sequenceKey } from "./history";
import type { WorldHistory } from "./history";
import type { PlanarReservationGrant, PlanarReservationUseGrant } from "../state/reservations";
import type { AssetBindingGrant } from "./asset-binding";

/** Trusted normalized command identity. Hash comes from the validated public gateway. */
export interface CommandIntent {
  readonly world:DurableId; readonly timeline:DurableId; readonly catalog:string;
  readonly commandId:DurableId; readonly hash:string; readonly expectedRevision?:number;
}

/** Canonical command reference for the host's terminal cancellation action. */
export type CommandCancellation = Pick<CommandIntent,"world"|"timeline"|"commandId"|"hash">;

/** Authorization for cancelling one exact command under the current writer fence. */
export interface CommandCancellationGrant {
  /** Authoritative World. */
  readonly world: DurableId;
  /** Exact originating timeline. */
  readonly timeline: DurableId;
  /** Specific command authorized for terminal cancellation. */
  readonly commandId: DurableId;
  /** Writer epoch observed when the host authorized this action. */
  readonly writerEpoch: number;
}

/** Host grant, not accepted from director JSON. This first slice authorizes specific types and IDs. */
export interface MutationGrant {
  readonly world:DurableId; readonly timeline:DurableId;
  readonly continuity:DurableId;
  readonly genesisTypes:readonly string[];
  /** Named genesis is explicitly granted; an unknown binding is not permission. */
  readonly subjectGenesis:readonly string[];
  readonly destroyIds:readonly DurableId[];
  /** Explicit logical scope closure permissions; independent witness verification is still required. */
  readonly closeScopes?:readonly RelationScope[];
  /** Explicit relation edge write permissions, independent of type genesis. */
  readonly relationWrites?:readonly {readonly from:DurableId;readonly relation:string;readonly to:DurableId}[];
  /** Exact pin transition authorized by the host for an isolated maintenance command. */
  readonly catalogTransition?: CatalogTransition;
  /** Scoped permission to create exclusive planar claims, separate from genesis. */
  readonly planarClaims?: readonly PlanarReservationGrant[];
  /** Exact hold, source IDs, destination recipe and footprint authorized by the host. */
  readonly planarUses?: readonly PlanarReservationUseGrant[];
  /** Scoped permission to publish an initial asset, separate from genesis or type authority. */
  readonly assetBindings?: readonly AssetBindingGrant[];
  /** Permission for an installed verifier to append one subject-specific proof language. */
  readonly constraintWrites?: readonly {readonly owner:DurableId; readonly type:string}[];
  /** Exact detached command resolved by the host from its binding registry and clock. */
  readonly mechanismWrite?: WorldMechanismWrite;
  readonly roles:readonly string[];
  /** Additional complete authorizations on this same fenced root. A candidate must
   * satisfy ONE whole grant. Neither role sets nor write permissions are unioned. */
  readonly alternatives?: readonly MutationGrant[];
}

/** Opaque attempt/prepared handles are checked by journal-local object identity. */
export interface Attempt { readonly intent:CommandIntent; readonly head:WorldHead; readonly observationEpoch:number }
export interface Proposal { readonly events:readonly WorldEvent[]; readonly bindings:Readonly<Record<string,DurableId>> }
export interface CheckedProposal {
  readonly head:WorldHead; readonly hash:string; readonly proposal:Proposal;
  readonly before:WorldView; readonly after:WorldView;
  /** Lock the independent verifier must confirm is available for the resulting head. */
  readonly resultingCatalog:string;
}
export type ProposalVerifier = (candidate:CheckedProposal)=>boolean|Promise<boolean>;
export interface Prepared { readonly fingerprint:string }
/** Admission distinguishes a claim owner's work from matching deliveries. */
export type BeginResult =
  | {readonly kind:"Duplicate";readonly outcome:CommandOutcome}
  | {readonly kind:"Cancelled";readonly receipt:CancelledReceipt}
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
interface State extends WorldHistory {
  /** Original root authority, retained privately across later catalog transitions and forks. */
  readonly genesis: WorldGenesis;
  /** Active canonical command identity and the only attempt that can produce evidence for it. */
  readonly claims:PersistentIndex<Attempt>;
  /** Number of unresolved identity claims, excluding terminal receipts. */
  readonly claimCount:number;
  /** Timeline IDs already represented on this immutable branch lineage. */
  readonly lineage:PersistentIndex<true>;
}

/** Query-only historical projection. No live claim, grant, or writer can cross this facade. */
export type WorldHistoryReader = Pick<
  WorldJournal,
  "head" | "read" | "snapshot" | "receipt" | "inheritedReceipt" |
  "birthBatch" | "batchAtRevision" | "batches" | "commandReceipts"
>;

/** One authority-checked root publication with a read-only snapshot on an exact side of it. */
export interface WorldPublicationBoundary {
  /** Original terminal admission, including its independent command cursor and normalizer. */
  readonly receipt: CommittedReceipt;
  /** Original batch identity, not an event list reassembled by a consumer. */
  readonly batch: EventBatch;
  /** The selected historical view with no World mutation methods. */
  readonly source: WorldHistoryReader;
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
   * @param genesis - Authorized revision-zero head, including immutable seed and initial catalog.
   * @param options - Admission resources and telemetry selected by the World host.
   */
  public constructor(genesis:WorldGenesis,options:WorldJournalOptions={}) {
    if(genesis.revision!==0||genesis.nextSequence!==1||(genesis.commandCursor??0)!==0||
      !Number.isSafeInteger(genesis.writerEpoch)||genesis.writerEpoch<1||!digest(genesis.catalog))
      throw new WorldFault("InvalidProposal","Invalid revision-zero head");
    parseDurableId(genesis.world,"/world");
    parseDurableId(genesis.timeline,"/timeline");
    if(parseWorldSeed(genesis.seed)!==genesis.seed)throw new WorldFault("InvalidProposal","Noncanonical World seed");
    this.claimLimit=options.maxActiveCommands??128;
    if(!Number.isSafeInteger(this.claimLimit)||this.claimLimit<1)throw new RangeError("Invalid command claim budget");
    this.instrumentation=options.instrumentation;
    const {world,timeline,seed,catalog,revision,nextSequence,writerEpoch}=genesis;
    const initial = Object.freeze({world,timeline,seed,catalog,revision,nextSequence,writerEpoch,commandCursor:0});
    this.state={
      ...emptyHistory(initial),genesis:initial,
      claims:PersistentIndex.empty(),claimCount:0,lineage:PersistentIndex.empty<true>().set(genesis.timeline,true),
    };
  }

  /**
   * Import the earlier event-only stream with one successful command per
   * nonempty batch. Use recover for explicit paired event and receipt prefixes.
   * @param genesis - Revision-zero head.
   * @param batches - Ordered committed event batches from storage.
   * @param writerEpoch - Durable final writer fence, including acquisitions without a batch.
   * @returns Restored in-memory journal; historical effects are not executed.
   */
  public static replay(genesis:WorldGenesis,batches:readonly EventBatch[],writerEpoch:number):WorldJournal {
    const journal=new WorldJournal(genesis);
    journal.state={...journal.state,...replayHistory(journal.state,batches,writerEpoch)};
    return journal;
  }

  /**
   * Restore an integrity-verified checkpoint using both saved prefixes. A
   * truncated receipt tail is detectable even when its World revision is right.
   *
   * @param genesis - Original revision-zero head.
   * @param checkpoint - Captured head and event/receipt prefixes through it.
   * @returns Restored in-memory World. No historical effects are invoked.
   */
  public static recover(genesis:WorldGenesis,checkpoint:WorldReplayCheckpoint):WorldJournal {
    const journal=new WorldJournal(genesis);
    const history=replayHistory(journal.state,checkpoint.batches,checkpoint.head.writerEpoch,checkpoint.receipts);
    if(canonicalJson(history.head)!==canonicalJson(checkpoint.head))
      throw new WorldFault("InvalidProposal","Checkpoint cursors or pins do not match replay");
    journal.state={...journal.state,...history};
    return journal;
  }

  /**
   * Restore a child tail against its exact recovered parent, including the
   * parent command cursor even when two parent saves share one revision.
   *
   * @param parent - Already recovered journal at the checkpoint's parent prefix.
   * @param tail - Child head and only the child-owned event and receipt suffixes.
   * @param options - Child writer limits and instrumentation.
   * @returns Continued in-memory journal with inherited immutable history.
   */
  public static recoverFork(parent:WorldJournal,tail:WorldReplayCheckpoint,options?:WorldJournalOptions):WorldJournal {
    const journal=parent.fork(tail.head.timeline,options);
    if(tail.head.parent===undefined||canonicalJson(tail.head.parent)!==canonicalJson(journal.state.head.parent))
      throw new WorldFault("InvalidProposal","Fork parent cursors do not match recovered parent");
    const history=replayHistory(journal.state,tail.batches,tail.head.writerEpoch,tail.receipts);
    if(canonicalJson(history.head)!==canonicalJson(tail.head))
      throw new WorldFault("InvalidProposal","Fork checkpoint cursors or pins do not match replay");
    journal.state={...journal.state,...history};
    return journal;
  }

  /**
   * Open a continuation from this exact visible head. Persistent indexes are
   * shared with the parent and gain separate write paths. Worker attempts and
   * observation leases stay with the original journal.
   *
   * @param timeline - Fresh continuation timeline allocated by the trusted host.
   * @param options - Child writer limits and instrumentation.
   * @returns Independent writer with the same seed and inherited history.
   */
  public fork(timeline:DurableId,options?:WorldJournalOptions):WorldJournal {
    return observeCommand(this.instrumentation,"world.timeline.fork",()=>this.createFork(timeline,options),()=>"Forked",
      ()=>({"scenurgy.world.command_cursor":this.state.head.commandCursor,"scenurgy.world.revision":this.state.head.revision}));
  }

  /**
   * @param timeline - Hosted continuation timeline unique within its lineage.
   * @param options - Child writer configuration.
   * @returns Child owning no active parent attempts.
   */
  private createFork(timeline:DurableId,options?:WorldJournalOptions):WorldJournal {
    parseDurableId(timeline,"/fork/timeline");
    const parent=this.state.head;
    if(this.state.lineage.get(timeline)!==undefined)
      throw new WorldFault("CommandConflict","Fork timeline is already in its lineage");
    const writerEpoch=parent.writerEpoch+1;
    if(!Number.isSafeInteger(writerEpoch))throw new WorldFault("BudgetExceeded","Writer epoch exhausted");
    const journal=new WorldJournal({
      world:parent.world,timeline,seed:parent.seed,catalog:parent.catalog,revision:0,nextSequence:1,writerEpoch,
    },options);
    const head=freezeWorldData({
      ...parent,timeline,writerEpoch,parent:{
        timeline:parent.timeline,revision:parent.revision,nextSequence:parent.nextSequence,commandCursor:parent.commandCursor,
      },
    });
    journal.state={
      ...this.state,head,claims:journal.state.claims,claimCount:0,lineage:this.state.lineage.set(timeline,true),
    };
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

  /**
   * Capture a bounded root-timeline save at a single synchronous writer barrier.
   * An active or retired-but-retryable command cannot be represented by a
   * terminal receipt: silently dropping it would change redelivery semantics.
   * The host must additionally quiesce any non-journal simulation effects.
   * @param receiptBudget - Host-authorized maximum count for this capture. The
   * default retains the small-root contract. Larger archives should be captured
   * and encoded by a worker with an explicit memory budget.
   * @returns Frozen head and both complete prefixes, including receipt-only commands.
   */
  public captureRootCheckpoint(receiptBudget = 100): WorldReplayCheckpoint {
    const { head, claimCount } = this.state;
    if (head.parent !== undefined)
      throw new WorldFault("InvalidProposal", "Root checkpoint cannot discard fork ancestry");
    if (claimCount !== 0)
      throw new WorldFault("CommandConflict", "Cannot checkpoint unresolved command claims");
    // One authorized writer barrier pins both immutable indexes. Each nonempty
    // batch has one receipt, but cancellation and idempotent observations can
    // advance the receipt cursor without consuming an event revision. Neither
    // count may be inferred by truncating the other index to a public query page.
    if (!Number.isSafeInteger(receiptBudget) || receiptBudget < 0 || head.commandCursor > receiptBudget)
      throw new WorldFault("BudgetExceeded", "Root checkpoint receipt limit exceeded");
    const batches = this.state.batches.page("", undefined, head.revision).map(([, item]) => item);
    const receipts = this.state.receipts.page("", undefined, head.commandCursor).map(([, item]) => item);
    if (batches.length !== head.revision || receipts.length !== head.commandCursor)
      throw new WorldFault("InvalidProposal", "Incomplete root history");
    return Object.freeze({
      head,
      batches: Object.freeze(batches),
      receipts: Object.freeze(receipts),
    });
  }

  /** Capture only the local suffix. Root archive integrity and parent-head
   * equality are checked by the caller before attaching this child record. */
  public captureForkCheckpoint(receiptBudget = 100): WorldReplayCheckpoint {
    const { head, claimCount } = this.state;
    const parent = head.parent;
    if (!parent) throw new WorldFault("InvalidProposal", "Expected a fork checkpoint");
    if (claimCount !== 0)
      throw new WorldFault("CommandConflict", "Cannot checkpoint unresolved command claims");
    const revisions = head.revision - parent.revision;
    const commands = head.commandCursor - parent.commandCursor;
    if (
      !Number.isSafeInteger(receiptBudget) || receiptBudget < 0 ||
      commands < 0 || commands > receiptBudget || revisions < 0 || revisions > commands
    ) throw new WorldFault("BudgetExceeded", "Fork checkpoint receipt limit exceeded");
    const batches = this.state.batches.page("", sequenceKey(parent.nextSequence - 1), revisions).map(([, batch]) => batch);
    const receipts = this.state.receipts.page("", sequenceKey(parent.commandCursor), commands).map(([, receipt]) => receipt);
    if (
      batches.length !== revisions || receipts.length !== commands ||
      batches.some((batch) => batch.timeline !== head.timeline) ||
      receipts.some((receipt) => receipt.timeline !== head.timeline)
    ) throw new WorldFault("InvalidProposal", "Incomplete fork suffix");
    return Object.freeze({ head, batches: Object.freeze(batches), receipts: Object.freeze(receipts) });
  }

  /** @returns Current immutable head. */
  public head():WorldHead { return this.state.head; }
  /** @returns Current immutable logical read view; old views stay valid. */
  public read():WorldView { return this.state.view; }
  /** @param commandId - Authorized command identity. @returns Successful outcome when one exists. */
  public outcome(commandId:DurableId):CommandOutcome|undefined {
    const receipt=this.receipt(commandId);
    return receipt?.kind==="Committed"?receipt.outcome:undefined;
  }
  /** @param commandId - Authorized command identity. @returns Terminal success or cancellation, if finalized. */
  public receipt(commandId:DurableId):CommandReceipt|undefined {
    const receipt=this.state.byCommand.get(commandId);
    return receipt?.timeline===this.state.head.timeline?receipt:undefined;
  }

  /**
   * @param timeline - Authorized ancestor timeline for checkpoint reconciliation.
   * @param commandId - Historical command key in that timeline.
   * @returns Receipt from the inherited prefix, after checking its original timeline.
   */
  public inheritedReceipt(timeline:DurableId,commandId:DurableId):CommandReceipt|undefined {
    if(timeline===this.state.head.timeline)return undefined;
    const receipt=this.state.byCommand.get(commandId);
    return receipt?.timeline===timeline?receipt:undefined;
  }

  /**
   * @param commandId - New command identity to validate against inherited history.
   * @throws WorldFault when an immutable parent command already owns that ID.
   */
  public requireFreshTimelineCommandId(commandId:DurableId):void {
    const previous=this.state.byCommand.get(commandId);
    if(previous!==undefined&&previous.timeline!==this.state.head.timeline)
      throw new WorldFault("CommandConflict","Command ID belongs to parent history");
  }

  /** @param owner - Durable identity at the captured writer prefix.
   * @returns Its immutable genesis batch. An unrelated preceding command or a receipt-only
   * success cannot become the provenance for an existing physical construction. */
  public birthBatch(owner:DurableId):EventBatch|undefined { return this.state.births.get(owner); }

  /** @param revision - Resulting semantic revision of a retained publication.
   * @returns Its original immutable batch, including on a fork. Receipt-only commands do not
   * create revisions, so use the receipt index independently when identifying one of those. */
  public batchAtRevision(revision:number):EventBatch|undefined {
    if(!Number.isSafeInteger(revision)||revision<0)throw new WorldFault("InvalidProposal","Invalid batch revision");
    return this.state.revisions.get(sequenceKey(revision));
  }

  /**
   * @param batch - Exact retained event batch obtained from this journal. An
   * equal clone or a foreign journal cannot nominate an authority boundary.
   * @returns Its paired writer receipt; synthesized event-only history has no
   * admission proof and cannot cross this boundary.
   */
  public admittedBatch(batch: EventBatch): CommittedReceipt | undefined {
    if (this.batchAtRevision(batch.revision) !== batch) return;
    const receipt = this.state.byCommand.get(batch.outcome.commandId);
    if (
      receipt?.kind === "Committed" &&
      receipt.admission?.normalizerVersion === 1 &&
      receipt.world === batch.world &&
      receipt.timeline === batch.timeline &&
      receipt.catalog === batch.catalog &&
      receipt.writerEpoch === batch.writerEpoch &&
      receipt.firstSequence === batch.firstSequence &&
      receipt.outcome === batch.outcome &&
      receipt.cursor <= this.state.head.commandCursor
    )
      return receipt;
    return undefined;
  }

  /**
   * Replay the complete bounded root prefix on one side of an authenticated
   * publication. "Before" describes the last semantic view before the winning
   * batch, not the attempt's earlier admission clock: receipt-only commands
   * may have finalized while the attempt was preparing. An inherited root
   * boundary remains readable; this first contract does not flatten a child
   * timeline or recreate its historical write authority.
   * @param batch - Exact retained World batch with a genuine admission receipt.
   * @param side - Before verification's published effects, or immediately after.
   * @param limit - Maximum terminal receipts to replay; at most one event
   * batch per receipt. A small caller may tighten the existing 100-row envelope.
   * @returns Authenticated source and read facade, or undefined when the
   * original admission/lineage is unavailable. No active claims are copied.
   * @throws WorldFault when the caller's budget or an internal cursor is invalid.
   */
  public readPublicationBoundary(
    batch: EventBatch,
    side: "before" | "after",
    limit = 100,
  ): WorldPublicationBoundary | undefined {
    if (!Number.isSafeInteger(limit) || limit < 0 || limit > 100)
      throw new WorldFault("BudgetExceeded", "Invalid publication boundary budget");
    const receipt = this.admittedBatch(batch);
    const { genesis } = this.state;
    if (!receipt || batch.timeline !== genesis.timeline) return;
    const before = side === "before";
    const revision = before ? batch.priorRevision : batch.revision;
    const sequence = before ? batch.firstSequence : batch.nextSequence;
    const cursor = receipt.cursor - Number(before);
    if (cursor > limit)
      throw new WorldFault("BudgetExceeded", "Publication boundary receipt limit exceeded");
    if (revision > cursor)
      throw new WorldFault("InvalidProposal", "Invalid publication boundary order");
    const received = cursor ? this.commandReceipts(undefined, cursor) : [];
    const published = revision ? this.batches(undefined, revision) : [];
    if (received.length !== cursor || published.length !== revision)
      throw new WorldFault("InvalidProposal", "Incomplete publication boundary");

    // Use the ordinary replay implementation: ordering, catalog transitions,
    // admission pins and projection invariants are exactly those of a save.
    // The detached implementation is reachable only through query closures.
    const journal = new WorldJournal(genesis);
    const history = replayHistory(journal.state, published, batch.writerEpoch, received);
    const { head } = history;
    if (
      head.revision !== revision ||
      head.commandCursor !== cursor ||
      head.nextSequence !== sequence ||
      (before && head.catalog !== batch.catalog)
    )
      throw new WorldFault("InvalidProposal", "Publication boundary replay mismatch");
    journal.state = { ...journal.state, ...history };
    const source: WorldHistoryReader = Object.freeze({
      head: journal.head.bind(journal),
      read: journal.read.bind(journal),
      snapshot: journal.snapshot.bind(journal),
      receipt: journal.receipt.bind(journal),
      inheritedReceipt: journal.inheritedReceipt.bind(journal),
      birthBatch: journal.birthBatch.bind(journal),
      batchAtRevision: journal.batchAtRevision.bind(journal),
      batches: journal.batches.bind(journal),
      commandReceipts: journal.commandReceipts.bind(journal),
    });
    return Object.freeze({ receipt, batch, source });
  }

  /** @param after - Exclusive first-sequence cursor. @param limit - Bounded batch count. @returns Immutable batch page. */
  public batches(after:number|undefined,limit:number):readonly EventBatch[] {
    if(!Number.isSafeInteger(limit)||limit<1||limit>100)throw new WorldFault("BudgetExceeded","Invalid journal page size");
    return Object.freeze(this.state.batches.page("",after===undefined?undefined:sequenceKey(after),limit).map(([,batch])=>batch));
  }

  /** @param after - Exclusive command cursor. @param limit - Bounded page size. @returns Ordered terminal receipt page. */
  public commandReceipts(after:number|undefined,limit:number):readonly CommandReceipt[] {
    if(!Number.isSafeInteger(limit)||limit<1||limit>100)throw new WorldFault("BudgetExceeded","Invalid receipt page size");
    if(after!==undefined&&(!Number.isSafeInteger(after)||after<0))throw new WorldFault("InvalidProposal","Invalid receipt cursor");
    return Object.freeze(this.state.receipts.page("",after===undefined?undefined:sequenceKey(after),limit).map(([,receipt])=>receipt));
  }

  /** Advance writer fence; old attempts fail even at the same semantic revision. @returns New epoch. */
  public acquireWriter():number {
    const writerEpoch=this.state.head.writerEpoch+1;
    if(!Number.isSafeInteger(writerEpoch))throw new WorldFault("BudgetExceeded","Writer epoch exhausted");
    this.state={...this.state,head:Object.freeze({...this.state.head,writerEpoch})};
    return writerEpoch;
  }

  /** @param intent - Authorized command identity. @returns Stored result or undefined; hash reuse fails. */
  private duplicate(intent:Pick<CommandIntent,"commandId"|"hash">):CommandReceipt|undefined {
    const receipt=this.receipt(intent.commandId);
    if(receipt!==undefined&&receipt.outcome.hash!==intent.hash)throw new WorldFault("CommandConflict","Command ID reused with different hash");
    return receipt;
  }

  /**
   * Check identity and authorization before dedup, then check dedup before stale
   * revision. This lets a retry after lost reply return its original outcome.
   * @param intent - Gateway-derived command identity. @param grant - Host-issued scope.
   * @param reviewed - Optional immutable head retained by the host during approval.
   * @returns Historical outcome, active progress or a new fenced owner.
   */
  public begin(intent:CommandIntent,grant:MutationGrant,reviewed?:WorldHead):BeginResult {
    return observeCommand(this.instrumentation,"world.command.claim",()=>{
      this.checkReview(reviewed);
      return this.claim(intent,grant);
    },result=>result.kind,
      ()=>({"scenurgy.world.active_claims":this.state.claimCount}));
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
    if(grant.alternatives && (grant.alternatives.length>31 || grant.alternatives.some(g=>
      g.alternatives!==undefined || g.world!==head.world || g.timeline!==head.timeline || g.continuity!==grant.continuity)))
      throw new WorldFault("Unauthorized","Invalid alternative authorization");
    if(!digest(intent.hash))throw new WorldFault("InvalidProposal","Invalid command hash");
    const previous=this.duplicate(intent);
    if(previous!==undefined&&previous.catalog!==intent.catalog)
      throw new WorldFault("CommandConflict","Command ID reused with different catalog lock");
    if(previous?.kind==="Committed")return {kind:"Duplicate",outcome:previous.outcome};
    if(previous?.kind==="Cancelled")return {kind:"Cancelled",receipt:previous};
    if(intent.catalog!==head.catalog)throw new WorldFault("InvalidProposal","Invalid command pin");
    this.requireFreshTimelineCommandId(intent.commandId);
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
    if(this.receipt(attempt.intent.commandId)?.kind==="Cancelled")
      throw new WorldFault("Cancelled","Command cancelled");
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
   * A host may preauthorize a single-use delivery: if it loses its publication
   * race, settle its exact claim rather than leaving an impossible retry that
   * would pin every subsequent save. A competing writer or a replacement
   * attempt must settle its own claim. Existing reviewed cancellation keeps
   * its stricter unchanged-head fence.
   * @param attempt - The original dispatch token, not just the command ID.
   * @param grant - Authority to record a terminal refusal under this writer.
   * @returns The cancellation receipt, or undefined if this token lost custody.
   */
  public settleUnpublished(attempt:Attempt, grant:CommandCancellationGrant):CommandReceipt|undefined {
    return observeCommand(this.instrumentation,"world.command.cancel",()=>{
      if (this.state.claims.get(attempt.intent.commandId) !== attempt ||
          attempt.head.writerEpoch !== this.state.head.writerEpoch) return;
      return this.finalizeCancellation(attempt.intent, grant);
    },receipt=>receipt?.kind ?? "Retired",()=>({"scenurgy.world.command_cursor":this.state.head.commandCursor}));
  }

  /**
   * Serialize terminal command cancellation against publication. The host
   * authorizes this command rather than passing a worker cancellation flag.
   *
   * @param cancellation - World, timeline, command ID and original hash.
   * @param grant - Trusted authorization under the current writer epoch.
   * @param expected - Optional exact claim owned by a single-use approved delivery.
   * @returns The single persisted in-memory winner, including prior success.
   */
  public cancelCommand(cancellation:CommandCancellation,grant:CommandCancellationGrant,expected?:Attempt):CommandReceipt {
    return observeCommand(this.instrumentation,"world.command.cancel",()=>this.finalizeCancellation(cancellation,grant,expected),
      receipt=>receipt.kind,()=>({"scenurgy.world.command_cursor":this.state.head.commandCursor}));
  }

  /**
   * @param cancellation - Canonical command reference.
   * @param grant - Host authorization to cancel this command.
   * @param expected - Optional exact claim and observed head, checked inside the same sync barrier.
   * @returns Terminal race winner without any domain writes.
   */
  private finalizeCancellation(cancellation:CommandCancellation,grant:CommandCancellationGrant,expected?:Attempt):CommandReceipt {
    const {head,view}=this.state;
    if(cancellation.world!==head.world||cancellation.timeline!==head.timeline||grant.world!==head.world||
      grant.timeline!==head.timeline||grant.commandId!==cancellation.commandId)
      throw new WorldFault("Unauthorized","Command cancellation outside authority");
    if(grant.writerEpoch!==head.writerEpoch)throw new WorldFault("StaleWriter","Writer fence changed");
    if(!digest(cancellation.hash))throw new WorldFault("InvalidProposal","Invalid command hash");
    if(expected!==undefined&&(!this.attempts.has(expected)||expected.intent.commandId!==cancellation.commandId))
      throw new WorldFault("StaleObservation","Cancellation no longer owns the exact command claim");
    const previous=this.duplicate(cancellation);
    if(previous!==undefined)return previous;
    const claimed=this.state.claims.get(cancellation.commandId);
    if(expected!==undefined) {
      // A retry can replace a retired claim at the same revision, cursor and
      // writer epoch. Check the actual token, not merely the stable intent.
      this.checkReview(expected.head);
      if(claimed!==expected||expected.observationEpoch!==this.observationEpoch)
        throw new WorldFault("StaleObservation","Cancellation no longer owns the exact command claim");
    }
    if(claimed===undefined)throw new WorldFault("InvalidProposal","No active command to cancel");
    if(claimed.intent.hash!==cancellation.hash)throw new WorldFault("CommandConflict","Command ID reused with different hash");
    const next=nextHead(head,0);
    const receipt:CancelledReceipt=freezeWorldData({
      schemaVersion:1,kind:"Cancelled",cursor:next.commandCursor,world:head.world,timeline:head.timeline,
      writerEpoch:head.writerEpoch,catalog:claimed.intent.catalog,admission:{schemaVersion:1,normalizerVersion:1},
      outcome:{commandId:cancellation.commandId,hash:cancellation.hash,revision:head.revision},
    });
    this.finalize(next,view,receipt);
    return receipt;
  }

  /**
   * Check host authority before the candidate can query protected occupancy.
   * The independent verifier still checks the actual joint witness.
   * @param proposal - Captured proposal. @param grant - Captured host scope.
   */
  private validateWrites(proposal:Proposal,grant:MutationGrant):void {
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
      } else if (event.kind === "Mechanism.Command") {
        if (!grant.mechanismWrite || canonicalJson(grant.mechanismWrite) !== canonicalJson(event.mechanism))
          throw new WorldFault("Unauthorized", "Mechanism command outside exact grant");
      } else if(event.kind==="Constraint.Append") {
        const {owner,type}=event.constraint;
        if(!grant.constraintWrites?.some(scope=>scope.owner===owner&&scope.type===type))
          throw new WorldFault("Unauthorized","Constraint write outside grant");
      } else if(event.kind==="Scope.Close") {
        const scope=event.evidence.scope;
        if(grant.closeScopes?.some(item=>item.owner===scope.owner&&item.relation===scope.relation&&item.direction===scope.direction)!==true)throw new WorldFault("Unauthorized","Scope closure outside grant");
      } else if(event.kind==="Catalog.Update") {
        if(grant.catalogTransition?.previous!==event.transition.previous||grant.catalogTransition.next!==event.transition.next)
          throw new WorldFault("Unauthorized","Catalog transition outside grant");
      } else if(event.kind==="Reservation.Claim") {
        const claim=event.reservation;
        const wanted=planarTicks(claim.bounds,"/reservation/bounds");
        if(grant.planarClaims?.some(allowed=>allowed.owner===claim.owner&&allowed.obligation===claim.obligation&&allowed.frame===claim.frame&&
          planarContains(wanted,planarTicks(allowed.bounds,"/grant/planarClaims/bounds")))!==true)
          throw new WorldFault("Unauthorized","Planar reservation outside grant");
      } else if (event.kind === "Reservation.Use") {
        const { id, obligation, frame, bounds, claims, witness, recipe } = event.use;
        const requested = canonicalJson({ id, obligation, frame, bounds, claims, witness, recipe });
        if (grant.planarUses?.some((allowed) => canonicalJson(allowed) === requested) !== true)
          throw new WorldFault("Unauthorized", "Reservation use outside exact grant");
      } else if(event.kind==="Asset.Bind") {
        const {owner,frame,recipe}=event.binding;
        if(grant.assetBindings?.some(allowed=>allowed.owner===owner&&allowed.frame===frame&&
          allowed.provider===recipe.provider&&allowed.packageDigest===recipe.packageDigest)!==true)
          throw new WorldFault("Unauthorized","Asset binding outside grant");
      } else {
        if(grant.relationWrites?.some(edge=>edge.from===event.edge.from&&edge.to===event.edge.to&&edge.relation===event.edge.relation)!==true)throw new WorldFault("Unauthorized","Relation write outside grant");
      }
    }
  }

  /** @param proposal - Decoded candidate with one concrete set of bindings.
   * @param scope - Immutable authorization captured at claim time.
   * @returns One complete matching authorization. Different resolutions can share a
   * role set but require different directed edges. Never pool permissions across them. */
  private selectGrant(proposal:Proposal,scope:MutationGrant):MutationGrant {
    if(!scope.alternatives?.length) {
      this.validateWrites(proposal,scope);
      return scope;
    }
    const roles=new Set(Object.keys(proposal.bindings));
    for(const candidate of [scope,...scope.alternatives]) {
      if(candidate.roles.length!==roles.size || new Set(candidate.roles).size!==roles.size ||
         !candidate.roles.every(role=>roles.has(role))) continue;
      try {
        this.validateWrites(proposal,candidate);
        return candidate;
      } catch(error) {
        if(!(error instanceof WorldFault) || error.code!=="Unauthorized") throw error;
      }
    }
    throw new WorldFault("Unauthorized","No complete authorization for this assignment");
  }

  /** @param proposal - Detached candidate. @param grant - Exact covered roles. @param after - Joined World view. */
  private validateBindings(proposal:Proposal,grant:MutationGrant,after:WorldView):void {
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
    if (snapshot.events.some(event => event.kind === "Mechanism.Command") &&
        attempt.intent.expectedRevision === undefined)
      throw new WorldFault("InvalidProposal", "Mechanism commands require an exact World revision");
    const before=this.state.view;
    if (snapshot.events.some(event => event.kind === "Mechanism.Command" &&
        event.mechanism.acceptedTick < before.latestMechanismTick))
      throw new WorldFault("InvalidProposal", "Mechanism command predates the World interaction clock");
    const selected=this.selectGrant(snapshot,state.grant);
    const resultingCatalog=catalogAfter(attempt.head,snapshot,attempt.intent.hash);
    // A receipt-only result and an isolated catalog update both preserve the
    // projection. The latter still advances the exact revision at publication.
    const claims=snapshot.events.filter(event=>event.kind==="Reservation.Claim").length;
    const uses=snapshot.events.filter(event=>event.kind==="Reservation.Use").length;
    const assets=snapshot.events.filter(event=>event.kind==="Asset.Bind");
    const project=()=>snapshot.events.length===0||resultingCatalog!==attempt.head.catalog?before:before.reduce(snapshot.events);
    const checkClaims=()=>claims===0&&uses===0?project():observeCommand(this.instrumentation,"world.reservation.check",project,
      ()=>"Checked",()=>({"scenurgy.world.reservation_claims":claims,"scenurgy.world.revision":attempt.head.revision,
        ...(uses>0&&{"scenurgy.world.reservation_uses":uses})}));
    const after=assets.length===0?checkClaims():observeCommand(this.instrumentation,"world.asset.check",checkClaims,
      ()=>"Checked",()=>({"scenurgy.world.asset_bindings":assets.length,"scenurgy.world.revision":attempt.head.revision}));
    this.validateBindings(snapshot,selected,after);
    // The worker cannot publish unpinned edits to its native recipe data.
    // Hash one detached recipe at a time outside commit to avoid an unbounded
    // queue of Web Crypto work. Recheck the same attempt after every yield.
    for (const event of assets) {
      const {digest:expected,...data}=event.binding.recipe;
      const actual=await hashAssetRecipe(data);
      this.active(attempt);
      if (actual!==expected) throw new WorldFault("InvalidProposal","Asset recipe digest mismatch");
    }
    for(const event of snapshot.events) {
      if(event.kind!=="Constraint.Append")continue;
      const actual=await canonicalHash(event.constraint.data);
      this.active(attempt);
      if(actual!==event.constraint.digest)throw new WorldFault("InvalidProposal","Constraint digest mismatch");
    }
    // Separate receipt order is not a dependency of a domain certificate.
    const {world,timeline,seed,catalog,revision,nextSequence,writerEpoch}=attempt.head;
    const hash=await canonicalHash({head:{world,timeline,seed,catalog,revision,nextSequence,writerEpoch},
      intent:attempt.intent,observationEpoch:attempt.observationEpoch,proposal:snapshot});
    this.active(attempt);
    const candidate=Object.freeze({head:attempt.head,hash,proposal:snapshot,before,after,resultingCatalog});
    const verified=await verify(candidate);
    // An observation or writer may change during the verifier. A stale result
    // carries no information about the newer base, even when it was negative.
    this.active(attempt);
    if(!verified)throw new WorldFault("InvalidProposal","Independent verifier rejected candidate");
    const handle=Object.freeze({fingerprint:hash});
    this.prepared.set(handle,{attempt,candidate});
    return handle;
  }

  /**
   * Synchronous atomic publication. Compare exact revision and writer epoch,
   * check live cancellation, then install new view, batch and dedup result
   * together. No network, worker, renderer or verifier is awaited here.
   * @param handle - Journal-issued prepared candidate.
   * @param reviewed - Optional exact host review baseline, not a wire precondition.
   * @param permit - Optional synchronous restriction at effect time. It may
   * deny but never replace an existing grant or bypass a writer/attempt fence.
   * @returns Stored outcome, including idempotent retry.
   */
  public commit(handle:Prepared,reviewed?:WorldHead,permit?:()=>boolean):CommandOutcome {
    const previousCatalog=this.state.head.catalog;
    return observeCommand(this.instrumentation,"world.command.commit",()=>{
      if (permit && !permit())
        throw new WorldFault("Unauthorized", "Command no longer permitted at publication");
      this.checkReview(reviewed);
      return this.publish(handle);
    },
      ()=>previousCatalog===this.state.head.catalog?"Committed":"CatalogUpdated",
      ()=>({"scenurgy.world.command_cursor":this.state.head.commandCursor,"scenurgy.world.revision":this.state.head.revision}));
  }

  /** @param reviewed - When supplied, compare the exact host snapshot inside the synchronous
   * barrier, after even a re-entrant diagnostic callback. This only restricts an existing grant.
   * No ordinary delivery depends on the separate receipt cursor. */
  private checkReview(reviewed:WorldHead|undefined):void {
    if(reviewed && reviewed!==this.state.head)
      throw new WorldFault("StaleRevision","Reviewed World head changed");
  }

  /**
   * @param handle - Journal-issued checked proposal.
   * @returns Original command outcome or newly published terminal result.
   */
  private publish(handle:Prepared):CommandOutcome {
    const checked=this.prepared.get(handle);
    if(checked===undefined)throw new WorldFault("Unauthorized","Unknown prepared handle");
    const {attempt,candidate}=checked;
    const previous=this.duplicate(attempt.intent);
    if(previous?.kind==="Committed")return previous.outcome;
    if(previous?.kind==="Cancelled")throw new WorldFault("Cancelled","Command cancelled");
    this.active(attempt);
    const head=nextHead(this.state.head,candidate.proposal.events.length,candidate.resultingCatalog);
    const outcome=Object.freeze({commandId:attempt.intent.commandId,hash:attempt.intent.hash,revision:head.revision,bindings:candidate.proposal.bindings});
    const batch:EventBatch|undefined=candidate.proposal.events.length===0?undefined:Object.freeze({schemaVersion:1,world:head.world,timeline:head.timeline,catalog:attempt.head.catalog,
      priorRevision:attempt.head.revision,revision:head.revision,writerEpoch:head.writerEpoch,
      firstSequence:attempt.head.nextSequence,nextSequence:head.nextSequence,events:candidate.proposal.events,outcome});
    const receipt:CommittedReceipt=freezeWorldData({
      schemaVersion:1,kind:"Committed",cursor:head.commandCursor,world:head.world,timeline:head.timeline,
      writerEpoch:head.writerEpoch,catalog:attempt.head.catalog,admission:{schemaVersion:1,normalizerVersion:1},outcome,
      ...(batch===undefined?{}:{firstSequence:batch.firstSequence}),
    });
    this.finalize(head,candidate.after,receipt,batch);
    return outcome;
  }

  /**
   * @param head - Already validated post-finalization counters.
   * @param view - Accepted logical projection.
   * @param receipt - Winning terminal record.
   * @param batch - Optional linked nonempty batch.
   */
  private finalize(head:WorldHead,view:WorldView,receipt:CommandReceipt,batch?:EventBatch):void {
    const next:State={...appendHistory(this.state,head,view,receipt,batch),lineage:this.state.lineage,
      genesis:this.state.genesis,claims:this.state.claims.delete(receipt.outcome.commandId),claimCount:this.state.claimCount-1};
    this.state=next; // Single synchronous publication point for either race winner.
  }
}
