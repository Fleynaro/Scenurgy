import { expect,it } from "vitest";
import { Catalog,canonicalHash,parseDurableId,parseWorldSeed } from "@scenurgy/contracts";
import { WorldJournal,WorldQuery,WorldProtocol } from "@scenurgy/world";
import type { MutationGrant,ProtocolAuthority,QueryDraft,ReadGrant,WorldHead } from "@scenurgy/world";

const id=(s:string)=>parseDurableId(s,"");
async function fixture() {
  const pin={namespace:"base",version:"1.0.0",digest:"a".repeat(64)};
  const catalog=await Catalog.open([pin],[{...pin,symbols:[
    {id:"base:setting",kind:"setting",label:"Setting"},
    {id:"base:House",kind:"type",label:"House"},
    {id:"base:contains",kind:"operation",label:"Contains",aliases:["contains"],signature:{args:[{kind:"entity"},{kind:"entity"}],result:{kind:"boolean"},relation:{traversal:"direct"}}},
    {id:"base:design",kind:"design",label:"Design",design:{type:"base:House",edition:"v1"}},
    {id:"base:subject",kind:"subject",label:"Subject",subject:{design:"base:design"}},
  ]}]);
  const head:WorldHead={world:id("world:one"),timeline:id("timeline:one"),catalog:catalog.lock,seed:parseWorldSeed(1),revision:0,nextSequence:1,writerEpoch:1};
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
