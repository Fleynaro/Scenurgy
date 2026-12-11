import { expect,it } from "vitest";
import { Catalog,canonicalHash,parseDurableId,parseWorldSeed } from "@scenurgy/contracts";
import type { GenerationDraft } from "@scenurgy/contracts";
import { WorldJournal,WorldQuery,WorldProtocol } from "@scenurgy/world";
import type { MutationGrant,ProtocolAuthority,QueryDraft,ReadGrant,WorldHead } from "@scenurgy/world";

const id=(s:string)=>parseDurableId(s,"");
async function fixture() {
  const pin={namespace:"base",version:"1.0.0",digest:"a".repeat(64)};
  const catalog=await Catalog.open([pin],[{...pin,symbols:[
    {id:"base:setting",kind:"setting",label:"Setting"},
    {id:"base:House",kind:"type",label:"House",aliases:["shelter"]},
    {id:"base:contains",kind:"operation",label:"Contains",aliases:["contains"],signature:{args:[{kind:"entity"},{kind:"entity"}],result:{kind:"boolean"},relation:{traversal:"direct"}}},
    {id:"base:design",kind:"design",label:"Design",design:{type:"base:House",edition:"v1"}},
    {id:"base:subject",kind:"subject",label:"Subject",subject:{design:"base:design"}},
  ]}]);
  const head:WorldHead={world:id("world:one"),timeline:id("timeline:one"),catalog:catalog.lock,seed:parseWorldSeed(1),revision:0,nextSequence:1,writerEpoch:1,commandCursor:0};
  const journal=new WorldJournal(head);
  const owner=id("city:one"),a=id("house:a"),b=id("house:b");
  const scope={owner,relation:"base:contains",direction:"out"} as const;
  const grant:ReadGrant={world:head.world,timeline:head.timeline,setting:"base:setting",continuity:id("story:one"),entities:[owner,a],subjects:["base:subject"],relations:[scope]};
  const request={schemaVersion:1,op:"World.Query",world:head.world,timeline:head.timeline,catalog:head.catalog,revision:0,
    selector:{kind:"members",owner,relation:"contains",direction:"out"},limit:1} as const satisfies QueryDraft;
  const writes:MutationGrant={world:head.world,timeline:head.timeline,continuity:grant.continuity,genesisTypes:["base:House"],subjectGenesis:["base:subject"],roles:[],destroyIds:[],closeScopes:[scope],relationWrites:[{from:owner,relation:scope.relation,to:a},{from:owner,relation:scope.relation,to:b}]};
  const intent={world:head.world,timeline:head.timeline,catalog:head.catalog,commandId:id("cmd:one"),hash:await canonicalHash(["fixture"]),expectedRevision:0};
  const begin=journal.begin(intent,writes);
  if(begin.kind!=="Attempt")throw new Error("Expected attempt");
  return {catalog,journal,grant,request,scope,owner,a,b,attempt:begin.attempt};
}

it("recovers a lost reply under the original catalog without admitting new work under that lock",async()=>{
  const {catalog,journal,grant,a}=await fixture();
  const genesis=journal.head();
  const pin={namespace:"base",version:"2.0.0",digest:"b".repeat(64)};
  const next=await Catalog.open([pin],[{...pin,symbols:[
    {id:"base:setting",kind:"setting",label:"Setting"},
    // Retire an alias while retaining the base type. Normalizing the old raw
    // request with current metadata would invalidate an already saved reply.
    {id:"base:House",kind:"type",label:"House"},
  ]}]);
  const authority:ProtocolAuthority={read:grant,canGenerate:true,generation:{
    world:genesis.world,timeline:genesis.timeline,catalogId:catalog.lock,seed:genesis.seed,
    context:{setting:grant.setting,continuity:grant.continuity},
    scope:{frame:id("frame:one"),min:[-1,-1,-1],max:[1,1,1]},allowPartial:false,
  }};
  const oldProtocol=new WorldProtocol(journal,catalog,authority);
  const draft:GenerationDraft={schemaVersion:1,op:"World.Generate",world:genesis.world,timeline:genesis.timeline,
    catalog:catalog.lock,commandId:"cmd:lost",expectedRevision:0,context:authority.generation.context,
    scope:{...authority.generation.scope,unit:"m"},commit:{extent:"declaredRoles",evidence:"staticGeometry",allowPartial:false},
    entities:[{id:"house",type:"shelter",reuse:"new"}],constraints:[],
  };
  const writes:MutationGrant={world:genesis.world,timeline:genesis.timeline,continuity:grant.continuity,
    genesisTypes:["base:House"],roles:["house"],subjectGenesis:[],destroyIds:[]};
  const ticket=await oldProtocol.handle(JSON.stringify(draft));
  if(ticket.kind!=="GenerationPending")throw new Error("Expected original generation ticket");
  const first=journal.begin(ticket.intent,writes);
  if(first.kind!=="Attempt")throw new Error("Expected original attempt");
  journal.commit(await journal.prepare(first.attempt,{
    events:[{kind:"Entity.Genesis",entity:{id:a,types:["base:House"]}}],bindings:{house:a},
  },candidate=>candidate.before.entity(a)===undefined&&candidate.after.entity(a)?.status==="live"));
  const receipt=journal.receipt(ticket.intent.commandId);
  expect(receipt).toMatchObject({kind:"Committed",catalog:catalog.lock,outcome:{bindings:{house:a},revision:1}});

  const inFlight=await oldProtocol.handle({...draft,commandId:"cmd:in-flight",expectedRevision:1});
  if(inFlight.kind!=="GenerationPending")throw new Error("Expected old-catalog in-flight ticket");
  const attempt=journal.begin(inFlight.intent,writes);
  if(attempt.kind!=="Attempt")throw new Error("Expected old-catalog attempt");
  const stale=await journal.prepare(attempt.attempt,{events:[],bindings:{house:a}},candidate=>candidate.before===candidate.after);

  const transition={previous:catalog.lock,next:next.lock};
  const maintenance={...ticket.intent,commandId:id("cmd:change-catalog"),hash:await canonicalHash(transition),expectedRevision:1};
  const hostGrant={...writes,roles:[]};
  const restricted=journal.begin({...maintenance,commandId:id("cmd:no-catalog-grant")},hostGrant);
  if(restricted.kind!=="Attempt")throw new Error("Expected restricted attempt");
  const change={events:[{kind:"Catalog.Update",transition}] as const,bindings:{}};
  await expect(journal.prepare(restricted.attempt,change,()=>true)).rejects.toMatchObject({code:"Unauthorized"});

  const changeAttempt=journal.begin(maintenance,{...hostGrant,catalogTransition:transition});
  if(changeAttempt.kind!=="Attempt")throw new Error("Expected catalog maintenance attempt");
  // Check the pure successor before publication. Mixing domains under a pin
  // transition would make it ambiguous which catalog validates entity writes.
  await expect(journal.prepare(changeAttempt.attempt,{...change,events:[...change.events,...change.events]},()=>true))
    .rejects.toMatchObject({code:"InvalidProposal"});
  const before=journal.read();
  await expect(journal.prepare(changeAttempt.attempt,change,()=>false)).rejects.toMatchObject({code:"InvalidProposal"});
  expect(journal.head().catalog).toBe(catalog.lock);
  journal.commit(await journal.prepare(changeAttempt.attempt,change,candidate=>
    candidate.resultingCatalog===next.lock&&candidate.before===candidate.after));
  expect(journal.head()).toMatchObject({catalog:next.lock,revision:2});
  expect(journal.read()).toBe(before);
  expect(()=>journal.commit(stale)).toThrow("Exact revision changed");

  const currentAuthority={...authority,generation:{...authority.generation,catalogId:next.lock}};
  const historicalCatalogs=new Map([[catalog.lock,catalog]]);
  const updated=new WorldProtocol(journal,next,currentAuthority,undefined,{historicalCatalogs});
  expect(await updated.handle(JSON.stringify(draft))).toEqual({kind:"GenerationFinalized",receipt});
  await expect(updated.handle({...draft,expectedRevision:1})).rejects.toMatchObject({code:"CommandConflict"});
  await expect(updated.handle({...draft,catalog:next.lock,entities:[{id:"house",type:"base:House"}]}))
    .rejects.toMatchObject({code:"CommandConflict"});
  const fresh={...draft,commandId:"cmd:new-after-update",expectedRevision:2};
  await expect(updated.handle(fresh)).rejects.toMatchObject({path:"/catalog"});
  await expect(oldProtocol.handle(fresh)).rejects.toMatchObject({code:"Unauthorized"});
  await expect(updated.handle({...fresh,catalog:next.lock,entities:[{id:"house",type:"base:House"}]}))
    .resolves.toMatchObject({kind:"GenerationPending",head:{catalog:next.lock}});
  expect(journal.begin(ticket.intent,writes)).toMatchObject({kind:"Duplicate",outcome:receipt?.outcome});
  expect(()=>journal.begin({...ticket.intent,catalog:next.lock},writes)).toThrow("different catalog lock");
  expect(()=>journal.begin(inFlight.intent,writes)).toThrow("Invalid command pin");
  const unretained=new WorldProtocol(journal,next,currentAuthority);
  await expect(unretained.handle(draft)).rejects.toMatchObject({code:"PackageUnavailable",path:"/catalog"});
  const readOnly=new WorldProtocol(journal,next,{...currentAuthority,canGenerate:false},undefined,{historicalCatalogs});
  await expect(readOnly.handle(draft)).rejects.toMatchObject({code:"Unauthorized"});

  // Cancellation may settle a superseded claim. Its original pin survives
  // alongside the new active pin, including when both histories are recovered.
  const cancelled=updated.cancelGeneration(inFlight.intent,{...genesis,commandId:inFlight.intent.commandId});
  expect(cancelled).toMatchObject({kind:"Cancelled",catalog:catalog.lock});
  const batches=journal.batches(undefined,10);
  const receipts=journal.commandReceipts(undefined,10);
  const recovered=WorldJournal.recover(genesis,{head:journal.head(),batches,receipts});
  const reopened=new WorldProtocol(recovered,next,currentAuthority,undefined,{historicalCatalogs});
  expect(await reopened.handle(draft)).toEqual({kind:"GenerationFinalized",receipt});
  expect(recovered.receipt(inFlight.intent.commandId)).toEqual(cancelled);
  expect(recovered.head().catalog).toBe(next.lock);
  // A legacy event-only import can expose its receipts to the trusted host,
  // but without the admission pin the public route cannot rehash the request.
  const imported=WorldJournal.replay(genesis,batches,genesis.writerEpoch);
  const legacy=new WorldProtocol(imported,next,currentAuthority,undefined,{historicalCatalogs});
  await expect(legacy.handle(draft)).rejects.toMatchObject({code:"PackageUnavailable",path:"/schemaVersion"});
});

it("queries unknown membership without mutation and pages exact committed facts at a pinned revision",async()=>{
  const {catalog,journal,grant,request,scope,owner,a,b,attempt}=await fixture();
  const api=new WorldQuery(journal,catalog,grant);
  expect(await api.query(request)).toMatchObject({entities:[],completeness:{kind:"unknown"}});
  expect(journal.head().revision).toBe(0);
  const witness=await canonicalHash([a,b]);
  journal.commit(await journal.prepare(attempt,{events:[
    {kind:"Entity.Genesis",entity:{id:owner,types:["base:House"]}},
    {kind:"Entity.Genesis",entity:{id:a,types:["base:House"],design:"base:design",subject:{continuity:grant.continuity,subject:"base:subject"}}},
    {kind:"Entity.Genesis",entity:{id:b,types:["base:House"]}},
    {kind:"Relation.Add",edge:{from:owner,relation:scope.relation,to:a}},
    {kind:"Relation.Add",edge:{from:owner,relation:scope.relation,to:b}},
    {kind:"Scope.Close",evidence:{scope,witness}},
  ],bindings:{}},()=>true));
  await expect(api.query(request)).rejects.toMatchObject({code:"StaleRevision"});
  const next={...request,revision:1};
  const first=await api.query(JSON.stringify(next));
  expect(first.entities.map(e=>e.id)).toEqual([a]);
  expect(first.completeness).toEqual({kind:"closed",witness});
  expect(first.next).toBeDefined();
  const second=await api.query({...next,cursor:first.next});
  expect(second.entities.map(e=>e.id)).toEqual([b]);
  expect(second.next).toBeUndefined();
  await expect(api.query({...next,limit:2,cursor:first.next})).rejects.toMatchObject({code:"InvalidProposal"});
  const identity={schemaVersion:1,op:"World.Query",world:next.world,timeline:next.timeline,catalog:next.catalog,revision:next.revision};
  expect((await api.query({...identity,selector:{kind:"subject",subject:"base:subject"}})).entities[0]?.id).toBe(a);
  expect((await api.query({...identity,selector:{kind:"entity",id:a}})).entities[0]?.id).toBe(a);
  await expect(api.query({...identity,selector:{kind:"entity",id:b}})).rejects.toMatchObject({code:"Unauthorized"});
  expect(journal.head().revision).toBe(1);
  expect(journal.batches(undefined,10)).toHaveLength(1);
});

it("does not allow query callers to expand host visibility or add mutation fields",async()=>{
  const {catalog,journal,grant,request}=await fixture();
  const api=new WorldQuery(journal,catalog,{...grant,relations:[]});
  await expect(api.query(request)).rejects.toMatchObject({code:"Unauthorized"});
  await expect(api.query({...request,writerEpoch:1})).rejects.toMatchObject({code:"InvalidProposal"});
  await expect(api.query({...request,timeline:"other:timeline"})).rejects.toMatchObject({code:"Unauthorized"});
  expect(journal.head().revision).toBe(0);
});


it("routes discovery, query and generation through a shared admission-only protocol",async()=>{
  const {catalog,journal,grant,request}=await fixture();
  const head=journal.head();
  const authority:ProtocolAuthority={read:grant,canGenerate:true,generation:{
    world:head.world,timeline:head.timeline,catalogId:head.catalog,seed:head.seed,context:{setting:grant.setting,continuity:grant.continuity},
    scope:{frame:id("frame:one"),min:[-10,-10,-10],max:[10,10,10]},allowPartial:false,
  }};
  const protocol=new WorldProtocol(journal,catalog,authority);
  expect(await protocol.handle(request)).toMatchObject({kind:"Query",entities:[]});
  expect(await protocol.handle({schemaVersion:1,op:"Catalog.Discover",catalog:head.catalog,setting:grant.setting,limit:10})).toMatchObject({kind:"Discovery"});
  const generate={schemaVersion:1,op:"World.Generate",world:head.world,timeline:head.timeline,catalog:head.catalog,
    commandId:"cmd:generate",expectedRevision:0,context:authority.generation.context,
    scope:{...authority.generation.scope,unit:"m"},commit:{extent:"declaredRoles",evidence:"staticGeometry",allowPartial:false},
    entities:[{id:"house",type:"base:House"}],constraints:[]};
  const ticket=await protocol.handle(generate);
  expect(ticket).toMatchObject({kind:"GenerationPending",head,ir:{entities:[{id:"house",type:"base:House"}]}});
  expect(await protocol.handle(JSON.stringify(generate))).toEqual(ticket);
  // The operation router receives already-rounded numbers from its first
  // parse. It must pass the actual wire text onward for the authority check.
  const roundedExcess=JSON.stringify(generate).replace('"max":[10,10,10]', '"max":[10.00000000000000001,10,10]');
  await expect(protocol.handle(roundedExcess)).rejects.toMatchObject({
    code:"InvalidRequirement",path:"/scope",message:"Scope exceeds authority",
  });
  expect(journal.head()).toBe(head);
  expect(journal.batches(undefined,10)).toEqual([]);
  const readOnly=new WorldProtocol(journal,catalog,{...authority,canGenerate:false});
  expect(await readOnly.handle(request)).toMatchObject({kind:"Query"});
  await expect(readOnly.handle(generate)).rejects.toMatchObject({code:"Unauthorized"});
  await expect(protocol.handle({...generate,expectedRevision:1})).rejects.toMatchObject({code:"StaleRevision"});
});

it("rebinds an omitted revision without changing command identity and fences both old proposals", async () => {
  const { catalog, journal, grant, attempt: competing } = await fixture();
  const head = journal.head();
  const generation: ProtocolAuthority["generation"] = {
    world: head.world, timeline: head.timeline, catalogId: head.catalog, seed: head.seed,
    context: { setting: grant.setting, continuity: grant.continuity },
    scope: { frame: id("frame:one"), min: [-1, -1, -1], max: [1, 1, 1] }, allowPartial: false,
  };
  const protocol = new WorldProtocol(journal, catalog, { read: grant, canGenerate: true, generation });
  const draft: GenerationDraft = {
    schemaVersion: 1, op: "World.Generate", commandId: "cmd:rebind", world: head.world, timeline: head.timeline, catalog: head.catalog,
    context: generation.context, scope: { ...generation.scope, unit: "m" },
    commit: { extent: "declaredRoles", evidence: "staticGeometry", allowPartial: false },
    entities: [{ id: "building", type: "base:House", reuse: "new" }], constraints: [],
  };
  const first = await protocol.handle(draft);
  const explicitZero = await protocol.handle({ ...draft, expectedRevision: 0 });
  if (first.kind !== "GenerationPending" || explicitZero.kind !== "GenerationPending")
    throw new Error("Expected two admitted variants at revision zero");
  expect(first).toEqual(await protocol.handle(JSON.stringify(draft)));
  expect(first.intent.hash).not.toBe(explicitZero.intent.hash);
  expect(Object.hasOwn(first.ir, "expectedRevision")).toBe(false);
  expect(Object.hasOwn(first.intent, "expectedRevision")).toBe(false);
  expect(explicitZero.intent.expectedRevision).toBe(0);
  // A sub-binary64 explicit fraction must not turn into revision zero.
  const badRevision = JSON.stringify({ ...draft, expectedRevision: 0 }).replace('"expectedRevision":0', '"expectedRevision":1e-400');
  await expect(protocol.handle(badRevision)).rejects.toMatchObject({ path: "/expectedRevision" });

  const pinned = { ...draft, commandId: "cmd:pinned", expectedRevision: 0 };
  const pinnedTicket = await protocol.handle(pinned);
  if (pinnedTicket.kind !== "GenerationPending") throw new Error("Expected pinned ticket");
  const writes: MutationGrant = {
    world: head.world, timeline: head.timeline, continuity: generation.context.continuity,
    genesisTypes: ["base:House"], subjectGenesis: [], destroyIds: [], roles: ["building"],
  };
  const oldAttempt = journal.begin(first.intent, writes);
  const pinnedAttempt = journal.begin(pinnedTicket.intent, writes);
  if (oldAttempt.kind !== "Attempt" || pinnedAttempt.kind !== "Attempt") throw new Error("Expected two attempts");
  const initial = id("house:available-at-zero");
  const fallback = id("house:available-at-one");
  /** @param entity - Reservation visible in the captured attempt. @returns One typed genesis proposal. */
  const proposal = (entity: typeof initial) => ({
    events: [{ kind: "Entity.Genesis", entity: { id: entity, types: ["base:House"] } }] as const,
    bindings: { building: entity },
  });
  const old = await journal.prepare(oldAttempt.attempt, proposal(initial), candidate => candidate.before.entity(initial) === undefined);
  const strict = await journal.prepare(pinnedAttempt.attempt, proposal(initial), candidate => candidate.before.entity(initial) === undefined);
  // Another authorized command claims the original ID between preparation
  // and publication. Both old exact-revision certificates must be discarded.
  journal.commit(await journal.prepare(competing, { ...proposal(initial), bindings: {} }, () => true));
  for (const stale of [old, strict]) expect(() => journal.commit(stale)).toThrow("Exact revision changed");
  await expect(protocol.handle(pinned)).rejects.toMatchObject({ code: "StaleRevision" });

  const rebound = await protocol.handle(draft);
  if (rebound.kind !== "GenerationPending") throw new Error("Expected freshly bound ticket");
  expect(rebound.head.revision).toBe(1);
  expect(rebound.intent).toEqual(first.intent);
  const retry = journal.begin(rebound.intent, writes);
  if (retry.kind !== "Attempt") throw new Error("Expected fresh attempt for unchanged identity");
  const reserved = await journal.prepare(retry.attempt, proposal(fallback), candidate =>
    candidate.before.entity(initial)?.status === "live" && candidate.before.entity(fallback) === undefined);
  const committed = journal.commit(reserved);
  expect(committed).toMatchObject({ revision: 2, bindings: { building: fallback }, hash: first.intent.hash });
  expect(await protocol.handle(draft)).toMatchObject({ kind: "GenerationFinalized", receipt: { kind: "Committed", outcome: committed } });

  // The public entry point must expose the original terminal result, even
  // though it has no role to schedule once the writer acknowledges cancellation.
  const laterDraft = { ...draft, commandId: "cmd:cancel-via-protocol" };
  const later = await protocol.handle(laterDraft);
  if (later.kind !== "GenerationPending") throw new Error("Expected later active generation");
  expect(journal.begin(later.intent, writes)).toMatchObject({ kind: "Attempt" });
  const authorization = { world: head.world, timeline: head.timeline, writerEpoch: head.writerEpoch, commandId: later.intent.commandId };
  const denied = new WorldProtocol(journal, catalog, { read: grant, canGenerate: false, generation });
  expect(() => denied.cancelGeneration(later.intent, authorization)).toThrow("outside authority");
  const receipt = protocol.cancelGeneration(later.intent, authorization);
  expect(receipt.kind).toBe("Cancelled");
  expect(await protocol.handle(laterDraft)).toEqual({ kind: "GenerationFinalized", receipt });
});
