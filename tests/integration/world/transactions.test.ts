import { expect,it } from "vitest";
import { canonicalHash,parseDurableId,parseWorldSeed } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import type { Attempt,CommandIntent,MutationGrant,Proposal,WorldHead } from "@scenurgy/world";

const id=(value:string)=>parseDurableId(value,"");
const head:WorldHead={world:id("test:world"),timeline:id("test:timeline"),catalog:"a".repeat(64),seed:parseWorldSeed(41017),revision:0,nextSequence:1,writerEpoch:1,commandCursor:0};
const grant:MutationGrant={world:head.world,timeline:head.timeline,continuity:id("test:story"),genesisTypes:["fixture:Courier"],subjectGenesis:["fixture:ship"],destroyIds:[],roles:["ship"]};
const intent=async (key:string,revision=0):Promise<CommandIntent>=>({world:head.world,timeline:head.timeline,catalog:head.catalog,commandId:id(key),hash:await canonicalHash({key,revision}),expectedRevision:revision});
const proposal=(key:string):Proposal=>({events:[{kind:"Entity.Genesis",entity:{id:id(key),types:["fixture:Courier"],subject:{continuity:grant.continuity,subject:"fixture:ship"}}}],bindings:{ship:id(key)}});

/** @param journal - Journal under test. @param command - Command identity. @param scope - Trusted grant. @returns Fresh attempt. */
function begin(journal:WorldJournal,command:CommandIntent,scope=grant):Attempt {
  const result=journal.begin(command,scope);
  if(result.kind!=="Attempt")throw new Error("Expected fresh attempt");
  return result.attempt;
}

it("publishes exactly one of two same-revision named-subject candidates and deduplicates lost replies",async()=>{
  const journal=new WorldJournal(head);
  const a=await intent("cmd:a"),b=await intent("cmd:b");
  const first=begin(journal,a),second=begin(journal,b);
  const old=journal.read();
  const [p,q]=await Promise.all([
    journal.prepare(first,proposal("ship:a"),candidate=>candidate.after.entity(id("ship:a"))?.status==="live"),
    journal.prepare(second,proposal("ship:b"),candidate=>candidate.after.entity(id("ship:b"))?.status==="live"),
  ]);
  expect(journal.head().revision).toBe(0);
  const result=journal.commit(p);
  expect(result.revision).toBe(1);
  expect(old.entity(id("ship:a"))).toBeUndefined();
  expect(journal.commit(p)).toBe(result);
  expect(journal.begin(a,grant)).toEqual({kind:"Duplicate",outcome:result});
  expect(()=>journal.commit(q)).toThrow("Exact revision changed");
  expect(()=>journal.begin({...a,hash:"b".repeat(64)},grant)).toThrow("Command ID reused");
  expect(()=>journal.begin(b,grant)).toThrow("Explicit revision mismatch");
  expect(journal.batches(undefined,10)).toHaveLength(1);
  expect(journal.head().nextSequence).toBe(2);
  expect(journal.read().subject({continuity:grant.continuity,subject:"fixture:ship"})).toBe("ship:a");
  expect(journal.read().entity(id("ship:b"))).toBeUndefined();
  const retry=begin(journal,await intent("cmd:c",1));
  await expect(journal.prepare(retry,proposal("ship:b"),()=>true)).rejects.toMatchObject({code:"SubjectBound"});
});

it("fences writer changes and cancellation before/after the synchronous commit barrier",async()=>{
  const journal=new WorldJournal(head);
  const first=begin(journal,await intent("cmd:a"));
  const checked=await journal.prepare(first,proposal("ship:a"),()=>true);
  expect(journal.acquireWriter()).toBe(2);
  expect(()=>journal.commit(checked)).toThrow("Writer fence changed");
  const second=begin(journal,await intent("cmd:b"));
  const p=await journal.prepare(second,proposal("ship:b"),()=>true);
  expect(journal.cancel(second)).toBe(true);
  expect(()=>journal.commit(p)).toThrow("Attempt cancelled");
  const third=begin(journal,await intent("cmd:c"));
  const q=await journal.prepare(third,proposal("ship:c"),()=>true);
  journal.commit(q);
  expect(journal.cancel(third)).toBe(false);
  expect(journal.commit(q).revision).toBe(1);
  expect(journal.batches(undefined,10)).toHaveLength(1);
});

it("rejects unverified, unauthorized or forged work and keeps previous head intact",async()=>{
  const journal=new WorldJournal(head);
  const a=begin(journal,await intent("cmd:a"));
  await expect(journal.prepare(a,proposal("ship:a"),()=>false)).rejects.toMatchObject({code:"InvalidProposal"});
  await expect(journal.prepare(a,{events:[{kind:"Entity.Genesis",entity:{id:id("bad:house"),types:["urban:House"]}}],bindings:{ship:id("bad:house")}},()=>true)).rejects.toMatchObject({code:"Unauthorized"});
  expect(()=>journal.commit({fingerprint:"fake"})).toThrow("Unknown prepared handle");
  expect(()=>journal.begin({...a.intent,timeline:id("other:timeline")},grant)).toThrow("World or timeline mismatch");
  expect(journal.head()).toEqual(head);
  expect(journal.batches(undefined,10)).toEqual([]);
  expect(journal.outcome(a.intent.commandId)).toBeUndefined();
});


it("rejects undeclared worker event fields and named genesis without explicit authority",async()=>{
  const journal=new WorldJournal(head);
  const a=begin(journal,await intent("cmd:a"),{...grant,subjectGenesis:[]});
  await expect(journal.prepare(a,proposal("ship:a"),()=>true)).rejects.toMatchObject({code:"Unauthorized"});
  const b=begin(journal,await intent("cmd:b"));
  const extra={...proposal("ship:b"),events:[{kind:"Entity.Genesis",entity:{id:id("ship:b"),types:["fixture:Courier"],arbitraryState:{x:1}}}]} as const;
  await expect(journal.prepare(b,extra,()=>true)).rejects.toMatchObject({code:"InvalidProposal"});
  expect(journal.head().revision).toBe(0);
});

it("cancellation while the verifier is suspended prevents a checked candidate from escaping",async()=>{
  const journal=new WorldJournal(head);
  const attempt=begin(journal,await intent("cmd:a"));
  let enter:()=>void=()=>{throw new Error("Missing entry resolver");};
  let release:()=>void=()=>{throw new Error("Missing release resolver");};
  const entered=new Promise<void>(resolve=>{enter=resolve;});
  const barrier=new Promise<void>(resolve=>{release=resolve;});
  const pending=journal.prepare(attempt,proposal("ship:a"),async()=>{enter();await barrier;return true;});
  await entered;
  journal.cancel(attempt);
  release();
  await expect(pending).rejects.toMatchObject({code:"Cancelled"});
  expect(journal.head().revision).toBe(0);
});

it("purely replays event batches and historical outcomes including destroyed subject identities",async()=>{
  const journal=new WorldJournal(head);
  const a=await intent("cmd:a");
  journal.commit(await journal.prepare(begin(journal,a),proposal("ship:a"),()=>true));
  const b=await intent("cmd:b",1);
  const destroy=begin(journal,b,{...grant,roles:[],destroyIds:[id("ship:a")]});
  journal.commit(await journal.prepare(destroy,{events:[{kind:"Entity.Destroy",entity:id("ship:a")}],bindings:{}},()=>true));
  const epoch=journal.acquireWriter();
  const batches=journal.batches(undefined,100);
  const restored=WorldJournal.replay(head,batches,epoch);
  expect(restored.head()).toEqual(journal.head());
  expect(restored.read().entity(id("ship:a"))).toEqual(journal.read().entity(id("ship:a")));
  expect(restored.read().subject({continuity:grant.continuity,subject:"fixture:ship"})).toBe("ship:a");
  expect(restored.begin(a,grant)).toEqual({kind:"Duplicate",outcome:journal.outcome(a.commandId)});
  expect(restored.batches(1,100)).toEqual(batches.slice(1));
  expect(()=>WorldJournal.replay(head,[...batches].reverse(),epoch)).toThrow("Invalid replay batch chain");
  expect(()=>WorldJournal.replay(head,batches,0)).toThrow("Invalid restored writer fence");
});


it("atomically indexes typed edges in both directions and preserves earlier relation snapshots",async()=>{
  const journal=new WorldJournal(head);
  const city=id("city:1"),house=id("house:1");
  const edge={from:city,relation:"base:contains",to:house};
  const scope={...grant,genesisTypes:["urban:City","urban:House"],roles:["city","house"],relationWrites:[edge]};
  const request:Proposal={events:[
    {kind:"Entity.Genesis",entity:{id:city,types:["urban:City"]}},
    {kind:"Entity.Genesis",entity:{id:house,types:["urban:House"]}},
    {kind:"Relation.Add",edge},
  ],bindings:{city,house}};
  const a=begin(journal,await intent("cmd:a"),scope);
  const checked=await journal.prepare(a,request,candidate=>candidate.after.relations(city,"base:contains","out",undefined,10).length===1);
  journal.commit(checked);
  const old=journal.read();
  expect(old.relations(city,"base:contains","out",undefined,10)).toEqual([edge]);
  expect(old.relations(house,"base:contains","in",undefined,10)).toEqual([edge]);
  expect(old.relations(city,"base:contains","out",house,10)).toEqual([]);
  expect(old.relations(city,"base:unknown","out",undefined,10)).toEqual([]);
  expect(()=>old.relations(city,"base:contains","out",undefined,101)).toThrow();
  const b=begin(journal,await intent("cmd:b",1),{...scope,roles:[]});
  await expect(journal.prepare(b,{events:[{kind:"Relation.Add",edge}],bindings:{}},()=>true)).rejects.toMatchObject({code:"InvalidProposal"});
  const c=begin(journal,await intent("cmd:c",1),{...scope,roles:[],relationWrites:[]});
  const removal:Proposal={events:[{kind:"Relation.Remove",edge}],bindings:{}};
  await expect(journal.prepare(c,removal,()=>true)).rejects.toMatchObject({code:"Unauthorized"});
  journal.commit(await journal.prepare(b,removal,()=>true));
  expect(journal.read().relations(city,"base:contains","out",undefined,10)).toEqual([]);
  expect(old.relations(city,"base:contains","out",undefined,10)).toEqual([edge]);
  expect(WorldJournal.replay(head,journal.batches(undefined,10),1).read().relations(house,"base:contains","in",undefined,10)).toEqual([]);
});


it("distinguishes an open empty collection from verified closed membership and invalidates only affected witnesses",async()=>{
  const journal=new WorldJournal(head);
  const city=id("city:1"),house=id("house:1");
  const edge={from:city,relation:"base:contains",to:house};
  const selector={owner:city,relation:edge.relation,direction:"out"} as const;
  const other={owner:house,relation:"base:inside",direction:"out"} as const;
  const scope={...grant,genesisTypes:["urban:City","urban:House"],roles:[],relationWrites:[edge],closeScopes:[selector,other]};
  const a=begin(journal,await intent("cmd:a"),scope);
  journal.commit(await journal.prepare(a,{events:[
    {kind:"Entity.Genesis",entity:{id:city,types:["urban:City"]}},
    {kind:"Entity.Genesis",entity:{id:house,types:["urban:House"]}},
  ],bindings:{}},()=>true));
  const open=journal.read();
  expect(open.relations(city,edge.relation,"out",undefined,10)).toEqual([]);
  expect(open.completeness(selector)).toEqual({kind:"unknown"});
  const witness=await canonicalHash({selector,members:[]});
  const otherWitness=await canonicalHash({selector:other,members:[]});
  const b=begin(journal,await intent("cmd:b",1),scope);
  const close:Proposal={events:[{kind:"Scope.Close",evidence:{scope:selector,witness}},{kind:"Scope.Close",evidence:{scope:other,witness:otherWitness}}],bindings:{}};
  // Independent fixture verifier checks the exact intended member set and witness.
  journal.commit(await journal.prepare(b,close,async candidate=>
    candidate.after.relations(city,edge.relation,"out",undefined,10).length===0 &&
    witness===await canonicalHash({selector,members:[]}) &&
    candidate.after.completeness(selector).kind==="closed"));
  const closed=journal.read();
  expect(closed.completeness(selector)).toEqual({kind:"closed",witness});
  expect(closed.relations(city,edge.relation,"out",undefined,10)).toEqual([]);
  const c=begin(journal,await intent("cmd:c",2),{...scope,closeScopes:[]});
  await expect(journal.prepare(c,close,()=>true)).rejects.toMatchObject({code:"Unauthorized"});
  journal.commit(await journal.prepare(c,{events:[{kind:"Relation.Add",edge}],bindings:{}},()=>true));
  expect(journal.read().completeness(selector)).toEqual({kind:"unknown"});
  expect(journal.read().completeness(other)).toEqual({kind:"closed",witness:otherWitness});
  expect(closed.completeness(selector)).toEqual({kind:"closed",witness});
  expect(WorldJournal.replay(head,journal.batches(undefined,10),1).read().completeness(selector)).toEqual({kind:"unknown"});
});


it("fences checked proposals when transient observations change at the same durable revision",async()=>{
  const journal=new WorldJournal(head);
  const attempt=begin(journal,await intent("cmd:observation"));
  const checked=await journal.prepare(attempt,proposal("ship:a"),()=>true);
  expect(journal.invalidateObservations()).toBe(1);
  expect(journal.head().revision).toBe(0);
  expect(()=>journal.commit(checked)).toThrow("Current observation epoch changed");
  expect(journal.batches(undefined,10)).toEqual([]);
  const retry=begin(journal,attempt.intent);
  const fresh=await journal.prepare(retry,proposal("ship:a"),()=>true);
  expect(fresh.fingerprint).not.toBe(checked.fingerprint);
  expect(journal.commit(fresh).revision).toBe(1);
});

it("invalidates a suspended verifier when current observations change",async()=>{
  const journal=new WorldJournal(head);
  const attempt=begin(journal,await intent("cmd:observation"));
  let enter:()=>void=()=>{throw new Error("Missing entry");};
  let release:()=>void=()=>{throw new Error("Missing release");};
  const entered=new Promise<void>(resolve=>{enter=resolve;});
  const barrier=new Promise<void>(resolve=>{release=resolve;});
  const pending=journal.prepare(attempt,proposal("ship:a"),async()=>{enter();await barrier;return true;});
  await entered;
  journal.invalidateObservations();
  release();
  await expect(pending).rejects.toMatchObject({code:"StaleObservation"});
  expect(journal.head().revision).toBe(0);
});

it("joins matching active delivery without returning a second dispatch handle", async () => {
  const journal = new WorldJournal(head);
  const command = await intent("cmd:single-owner");
  const owner = begin(journal, command);
  let entered: () => void = () => { throw new Error("Missing verifier entry"); };
  let release: () => void = () => { throw new Error("Missing verifier release"); };
  const checking = new Promise<void>(resolve => { entered = resolve; });
  const barrier = new Promise<void>(resolve => { release = resolve; });
  const pending = journal.prepare(owner, proposal("ship:a"), async () => {
    entered();
    await barrier;
    return true;
  });
  await checking;
  try {
    // Suspend before publication so success deduplication cannot mask a
    // second active admission. The redelivery may observe progress only.
    expect(journal.begin(command, grant)).toEqual({ kind: "Active", revision: 0, writerEpoch: 1 });
    expect(() => journal.begin({ ...command, hash: "b".repeat(64) }, grant))
      .toThrow("Command ID reused with different hash");
    expect(journal.batches(undefined, 10)).toEqual([]);
  } finally {
    release();
  }
  const accepted = journal.commit(await pending);
  expect(journal.begin(command, grant)).toEqual({ kind: "Duplicate", outcome: accepted });
  expect(journal.batches(undefined, 10)).toHaveLength(1);
  const reopened = WorldJournal.replay(head, journal.batches(undefined, 10), 1);
  expect(reopened.begin(command, grant)).toEqual({ kind: "Duplicate", outcome: accepted });
  expect(() => reopened.begin({ ...command, hash: "b".repeat(64) }, grant)).toThrow("Command ID reused");
});

it("bounds active command claims and reissues a retired attempt without releasing its identity", async () => {
  const journal = new WorldJournal(head, { maxActiveCommands: 1 });
  const identity = await intent("cmd:one");
  const other = await intent("cmd:other");
  const first = begin(journal, identity);
  const old = await journal.prepare(first, proposal("ship:a"), () => true);
  expect(() => journal.begin(other, grant)).toThrow("Active command claim limit exceeded");
  expect(journal.cancel(first)).toBe(true);
  expect(journal.cancel(first)).toBe(false);
  // Retirement frees an attempt but does not let another payload or a new
  // command take its unresolved slot. The owner may retry the original hash.
  expect(() => journal.begin({ ...identity, hash: "b".repeat(64) }, grant)).toThrow("Command ID reused");
  const retry = begin(journal, identity);
  expect(retry).not.toBe(first);
  expect(() => journal.commit(old)).toThrow("Attempt cancelled");
  expect(journal.begin(identity, grant)).toEqual({ kind: "Active", revision: 0, writerEpoch: 1 });
  journal.commit(await journal.prepare(retry, proposal("ship:b"), () => true));
  const next = await intent("cmd:next", 1);
  expect(journal.begin(next, grant)).toMatchObject({ kind: "Attempt" });
  expect(journal.read().entity(id("ship:a"))).toBeUndefined();
});

it("restores receipt-only success at its original cursor after the bound subject is destroyed", async () => {
  const journal = new WorldJournal(head);
  const arrival = await intent("cmd:arrive");
  const courier = id("ship:a");
  journal.commit(await journal.prepare(begin(journal, arrival), proposal(courier), () => true));
  /** @returns A fixture capture pairing both prefixes while the writer is quiescent. */
  const checkpoint = () => ({
    head: journal.head(), batches: journal.batches(undefined, 10), receipts: journal.commandReceipts(undefined, 10),
  });
  const original = checkpoint();
  const originalView = journal.read();
  const revisit = await intent("cmd:revisit", 1);
  const destruction = await intent("cmd:destroy", 1);
  const removal = await journal.prepare(begin(journal, destruction, { ...grant, destroyIds: [courier], roles: [] }), {
    events: [{ kind: "Entity.Destroy", entity: courier }], bindings: {},
  }, checked => checked.before.entity(courier)?.status === "live");

  // Reusing a live courier produces a new command outcome without domain
  // events. The independent verifier still checks the actual existing role.
  const visit = await journal.prepare(begin(journal, revisit), { events: [], bindings: { ship: courier } },
    checked => checked.before === checked.after && checked.before.entity(courier)?.status === "live");
  const outcome = journal.commit(visit);
  const revisited = checkpoint();
  expect(revisited.head.revision).toBe(original.head.revision);
  expect(revisited.head.nextSequence).toBe(original.head.nextSequence);
  expect(revisited.head.commandCursor).toBe(original.head.commandCursor + 1);
  expect(journal.read()).toBe(originalView);
  expect(revisited.batches).toEqual(original.batches);
  expect(revisited.receipts[1]).toMatchObject({
    cursor: 2, kind: "Committed", outcome: { revision: 1, bindings: { ship: courier } },
    admission: { schemaVersion: 1, normalizerVersion: 1 },
  });
  expect(revisited.receipts[1]).not.toHaveProperty("firstSequence");
  expect(journal.commandReceipts(1, 1)).toEqual(revisited.receipts.slice(1));

  // A valid certificate prepared at the same domain revision survives a
  // different command's receipt. Its original courier is now a tombstone.
  expect(journal.commit(removal).revision).toBe(2);
  const final = checkpoint();
  expect(final.head.commandCursor).toBe(3);
  const restored = WorldJournal.recover(head, final);
  expect(restored.begin(revisit, grant)).toEqual({ kind: "Duplicate", outcome });
  expect(restored.read().entity(courier)?.status).toBe("destroyed");
  expect(restored.batches(undefined, 10)).toHaveLength(2);
  expect(restored.commandReceipts(undefined, 10)).toEqual(final.receipts);
  expect(() => restored.begin({ ...revisit, hash: "0".repeat(64) }, grant)).toThrow("Command ID reused");

  const earlier = WorldJournal.recover(head, original);
  const parentAttempt=earlier.begin(revisit, grant);
  if(parentAttempt.kind!=="Attempt")throw new Error("Earlier save must not have the revisit receipt");
  const later = WorldJournal.recover(head, revisited);
  expect(later.begin(revisit, grant)).toEqual({ kind: "Duplicate", outcome });
  expect(() => WorldJournal.recover(head, { ...revisited, receipts: original.receipts }))
    .toThrow("Checkpoint cursors or pins do not match replay");
  expect(() => WorldJournal.recover(head, { ...final, receipts: [...final.receipts].reverse() }))
    .toThrow("Invalid replay command chain");

  const firstFork=earlier.fork(id("test:earlier-fork"));
  const secondFork=later.fork(id("test:later-fork"));
  // The revision and seed agree, yet the second save carries an extra
  // receipt. Preserve both actual parent prefixes and their original IDs.
  expect(firstFork.head()).toMatchObject({revision:1,seed:head.seed,writerEpoch:2,parent:{timeline:head.timeline,commandCursor:1}});
  expect(secondFork.head()).toMatchObject({revision:1,seed:head.seed,writerEpoch:2,parent:{timeline:head.timeline,commandCursor:2}});
  expect(firstFork.inheritedReceipt(head.timeline,revisit.commandId)).toBeUndefined();
  expect(secondFork.inheritedReceipt(head.timeline,revisit.commandId)?.outcome).toEqual(outcome);
  expect(secondFork.receipt(revisit.commandId)).toBeUndefined();
  expect(firstFork.read()).toBe(earlier.read());
  expect(secondFork.read()).toBe(later.read());
  expect(()=>secondFork.begin(revisit,grant)).toThrow("World or timeline mismatch");
  expect(()=>secondFork.begin({...revisit,timeline:secondFork.head().timeline},{...grant,timeline:secondFork.head().timeline}))
    .toThrow("Command ID belongs to parent history");
  await expect(firstFork.prepare(parentAttempt.attempt,{events:[],bindings:{ship:courier}},()=>true))
    .rejects.toMatchObject({code:"Unauthorized"});
  expect(()=>secondFork.fork(head.timeline)).toThrow("already in its lineage");

  // Check the actual child tail using inherited cursors. Supplying the other
  // save at the same revision must fail rather than quietly changing dedup.
  const childIntent={...await intent("cmd:child",1),timeline:secondFork.head().timeline};
  const childGrant={...grant,timeline:childIntent.timeline};
  const child=begin(secondFork,childIntent,childGrant);
  const childOutcome=secondFork.commit(await secondFork.prepare(child,{events:[],bindings:{ship:courier}},()=>true));
  expect(()=>secondFork.fork(head.timeline)).toThrow("already in its lineage");
  const childTail={
    head:secondFork.head(),batches:secondFork.batches(revisited.head.nextSequence-1,10),
    receipts:secondFork.commandReceipts(revisited.head.commandCursor,10),
  };
  expect(secondFork.captureForkCheckpoint()).toEqual(childTail);
  expect(() => secondFork.captureForkCheckpoint(0)).toThrow("Fork checkpoint receipt limit exceeded");
  expect(childTail.receipts.map(receipt=>receipt.outcome.commandId)).toEqual([childIntent.commandId]);
  const childRecovered=WorldJournal.recoverFork(later,childTail);
  expect(childRecovered.begin(childIntent,childGrant)).toEqual({kind:"Duplicate",outcome:childOutcome});
  expect(childRecovered.inheritedReceipt(head.timeline,revisit.commandId)?.outcome).toEqual(outcome);
  expect(later.head()).toEqual(revisited.head);
  expect(()=>WorldJournal.recoverFork(earlier,childTail)).toThrow("Fork parent cursors do not match recovered parent");
});

it("finalizes one winner in both cancellation races and recovers terminal redelivery", async () => {
  const journal = new WorldJournal(head);
  const cancelled = await intent("cmd:cancel-first");
  const original = begin(journal, cancelled);
  const obsolete = await journal.prepare(original, proposal("ship:a"), () => true);
  // Replace an attempt without changing durable revision. Terminal cancellation
  // must retire both its previously checked result and its new suspended verifier.
  journal.invalidateObservations();
  const retried = begin(journal, cancelled);
  let acknowledge: () => void = () => { throw new Error("Missing probe acknowledgment"); };
  let resume: () => void = () => { throw new Error("Missing probe resume"); };
  const started = new Promise<void>(resolve => { acknowledge = resolve; });
  const barrier = new Promise<void>(resolve => { resume = resolve; });
  const pending = journal.prepare(retried, proposal("ship:a"), async () => {
    acknowledge();
    await barrier;
    return true;
  });
  const unexpectedSuccess = expect(pending).rejects.toMatchObject({ code: "Cancelled" });
  const cancelGrant = { world: head.world, timeline: head.timeline, commandId: cancelled.commandId, writerEpoch: head.writerEpoch };
  await started;
  try {
    expect(() => journal.cancelCommand(cancelled, { ...cancelGrant, commandId: id("cmd:wrong") })).toThrow("outside authority");
    expect(() => journal.cancelCommand(cancelled, { ...cancelGrant, writerEpoch: 0 })).toThrow("Writer fence changed");
    expect(() => journal.cancelCommand({ ...cancelled, hash: "b".repeat(64) }, cancelGrant)).toThrow("Command ID reused");
    const terminal = journal.cancelCommand(cancelled, cancelGrant);
    expect(terminal).toMatchObject({ kind: "Cancelled", cursor: 1, outcome: { revision: 0, commandId: cancelled.commandId } });
    expect(terminal.outcome).not.toHaveProperty("bindings");
    expect(journal.head()).toMatchObject({ revision: 0, nextSequence: 1, commandCursor: 1 });
    expect(journal.batches(undefined, 10)).toEqual([]);
    expect(journal.cancelCommand(cancelled, cancelGrant)).toBe(terminal);
    expect(journal.begin(cancelled, grant)).toEqual({ kind: "Cancelled", receipt: terminal });
    expect(() => journal.commit(obsolete)).toThrow("Command cancelled");
  } finally {
    resume();
  }
  await unexpectedSuccess;

  const accepted = await intent("cmd:publish-first");
  const checked = await journal.prepare(begin(journal, accepted), proposal("ship:b"), () => true);
  const success = journal.commit(checked);
  // Publication won the opposite ordering. A cancellation request observes
  // those exact committed bindings and cannot append a compensating receipt.
  const surviving = journal.cancelCommand(accepted, { ...cancelGrant, commandId: accepted.commandId });
  expect(surviving).toMatchObject({ kind: "Committed", cursor: 2, outcome: success });
  expect(journal.read().entity(id("ship:b"))?.status).toBe("live");
  expect(journal.read().entity(id("ship:a"))).toBeUndefined();
  expect(journal.commandReceipts(undefined, 10)).toHaveLength(2);
  const reopened = WorldJournal.recover(head, {
    head: journal.head(), batches: journal.batches(undefined, 10), receipts: journal.commandReceipts(undefined, 10),
  });
  expect(reopened.begin(cancelled, grant)).toEqual({ kind: "Cancelled", receipt: journal.receipt(cancelled.commandId) });
  expect(reopened.begin(accepted, grant)).toEqual({ kind: "Duplicate", outcome: success });
  expect(() => reopened.begin({ ...cancelled, hash: "b".repeat(64) }, grant)).toThrow("Command ID reused");
  expect(() => reopened.cancelCommand({ ...accepted, hash: "b".repeat(64) }, { ...cancelGrant, commandId: accepted.commandId }))
    .toThrow("Command ID reused");
  expect(reopened.commandReceipts(undefined, 10)).toHaveLength(2);
});

it("checks each alternative as an indivisible grant before a verifier can run",async()=>{
  const journal=new WorldJournal(head);
  const command=await intent("cmd:alternatives");
  const other={...grant,roles:["substitute"],subjectGenesis:[]};
  for(const invalid of [{...other,world:id("test:elsewhere")},{...other,alternatives:[grant]}])
    expect(()=>journal.begin(command,{...grant,alternatives:[invalid]})).toThrow("Invalid alternative");
  const attempt=begin(journal,command,{...grant,alternatives:[other]});
  const owner=id("ship:alternative");
  const bindings={substitute:owner};
  let checks=0;
  // A role from the second grant cannot borrow the first grant's named subject.
  await expect(journal.prepare(attempt,{...proposal(owner),bindings},()=>{checks++;return true;}))
    .rejects.toThrow("No complete authorization");
  expect(checks).toBe(0);
  expect(journal.head().revision).toBe(0);
  const candidate=await journal.prepare(attempt,{
    events:[{kind:"Entity.Genesis",entity:{id:owner,types:["fixture:Courier"]}}],bindings,
  },()=>true);
  expect(journal.commit(candidate).bindings).toEqual(bindings);
});

it("keeps authorized constraint appendices immutable through projection, replay and redelivery",async()=>{
  const journal=new WorldJournal(head), owner=id("ship:keel"), type="fixture:cargo";
  const creation=begin(journal,await intent("cmd:keel"));
  journal.commit(await journal.prepare(creation,proposal(owner),()=>true));
  const before=journal.read(), command=await intent("cmd:load",1);
  const data={volumes:[{maximum:7}]};
  const constraint={schemaVersion:1 as const,owner,type,catalog:head.catalog,revision:2,
    intent:command.hash,digest:await canonicalHash(data),data};
  const scope={...grant,genesisTypes:[],constraintWrites:[{owner,type}]};
  const event={kind:"Constraint.Append" as const,constraint};
  const answer={events:[event],bindings:{ship:owner}};
  const active=begin(journal,command,scope);
  const prepared=await journal.prepare(active,answer,({after})=>after.lastConstraint(owner,type)?.digest===constraint.digest);
  // Changing the planner's copy after validation cannot change the published proof.
  data.volumes.splice(0,1,{maximum:80});
  const outcome=journal.commit(prepared);
  expect(before.lastConstraint(owner,type)).toBeUndefined();
  expect(journal.read().asset(owner)).toBeUndefined();
  expect(journal.read().lastConstraint(owner,type)?.data).toEqual({volumes:[{maximum:7}]});
  const saved=journal.captureRootCheckpoint(),cold=WorldJournal.recover(head,structuredClone(saved));
  expect(cold.read().lastConstraint(owner,type)).toEqual(journal.read().lastConstraint(owner,type));
  expect(cold.begin(command,scope)).toEqual({kind:"Duplicate",outcome});
  expect(cold.head().revision).toBe(2);
  // Replay cannot borrow a proof from a different command at the same revision.
  const corrupt={...saved,batches:saved.batches.map(b=>b.revision!==2?b:{...b,events:[
    {...event,constraint:{...constraint,intent:"c".repeat(64)}},
  ]})};
  expect(()=>WorldJournal.recover(head,corrupt)).toThrow("command head");
});

it("requires exact subject and language grants, a single live owner, a valid body and a fenced command",async()=>{
  const journal=new WorldJournal(head), owner=id("ship:keel"),type="fixture:cargo";
  journal.commit(await journal.prepare(begin(journal,await intent("cmd:keel")),proposal(owner),()=>true));
  const data={maximum:7}, digest=await canonicalHash(data);
  const allowed={owner,type};
  let index=0;
  for(const [change,reason] of [
    [{owner:id("ship:other")},"outside grant"],[{type:"fixture:crew"},"outside grant"],
    [{revision:3},"command head"],[{catalog:"d".repeat(64)},"command head"],
    [{intent:"e".repeat(64)},"command head"],[{data:{maximum:8}},"digest mismatch"],
    [{schemaVersion:2},"Invalid constraint"],[{data:[]},"Invalid constraint"],
    [{extra:1},"Unexpected proposal fields"],
  ] as const){
    const cmd=await intent("cmd:bad"+String(index++),1);
    const active=begin(journal,cmd,{...grant,constraintWrites:[allowed]});
    const invalid={...allowed,schemaVersion:1,revision:2,intent:cmd.hash,catalog:head.catalog,data,digest,...change};
    const candidate={events:[{kind:"Constraint.Append",constraint:invalid}],bindings:{ship:owner}};
    await expect(journal.prepare(active,candidate as Proposal,()=>true)).rejects.toThrow(reason);
  }
  for(const variant of ["duplicate","retired","absent","denied","rejected"]){
    const cmd=await intent("cmd:"+variant,1);
    const subject=variant==="absent"?id("ship:missing"):owner;
    const active=begin(journal,cmd,{...grant,destroyIds:[owner],constraintWrites:variant==="denied"?[]:[{owner:subject,type}]});
    const event={kind:"Constraint.Append" as const,constraint:{schemaVersion:1 as const,owner:subject,type,
      catalog:head.catalog,revision:2,intent:cmd.hash,data,digest}};
    const events=variant==="duplicate"?[event,event]:variant==="retired"?[event,{kind:"Entity.Destroy" as const,entity:owner}]:[event];
    await expect(journal.prepare(active,{events,bindings:{ship:owner}},()=>variant!=="rejected")).rejects.toThrow(
      variant==="retired"?"retired":variant==="denied"?"outside grant":variant==="rejected"?"verifier rejected":"live prior subject");
  }
  expect(journal.read().lastConstraint(owner,type)).toBeUndefined();
  expect(journal.read().entity(owner)?.status).toBe("live");
  expect(journal.head().revision).toBe(1);
});
