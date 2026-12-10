import { expect,it } from "vitest";
import { Catalog,GenerationGateway,parseDurableId,parseWorldSeed } from "@scenurgy/contracts";
import type { GenerationIR } from "@scenurgy/contracts";
import { WorldView } from "@scenurgy/world";
import type { WorldHead } from "@scenurgy/world";
import { enumerateRoles,FiniteSearch,LogicalSession,equality,known,unknown } from "@scenurgy/solver";
import type { RoleScope,LogicalReadPort } from "@scenurgy/solver";

const id=(s:string)=>parseDurableId(s,"");

/** @returns Real admitted role fixture and immutable World view. */
async function fixture(){
  const pin={namespace:"base",version:"1.0.0",digest:"a".repeat(64)};
  const catalog=await Catalog.open([pin],[{...pin,symbols:[
    {id:"base:setting",kind:"setting",label:"Setting"},
    {id:"base:House",kind:"type",label:"House"},
    {id:"base:Villa",kind:"type",label:"Villa",parents:["base:House"]},
    {id:"base:design",kind:"design",label:"Design",design:{type:"base:Villa",edition:"v1"}},
    {id:"base:subject",kind:"subject",label:"Subject",subject:{design:"base:design"}},
    {id:"base:eq",kind:"operation",label:"Equal",signature:{args:[{kind:"entity"},{kind:"entity"}],result:{kind:"boolean"}}},
  ]}]);
  const head:WorldHead={world:id("world:one"),timeline:id("timeline:one"),catalog:catalog.lock,seed:parseWorldSeed(1),revision:0,nextSequence:1,writerEpoch:1};
  const context={setting:"base:setting",continuity:id("story:one")};
  const scope={frame:id("frame:one"),min:[-10,-10,-10] as const,max:[10,10,10] as const};
  const gateway=new GenerationGateway(catalog,{world:head.world,timeline:head.timeline,catalogId:head.catalog,seed:head.seed,context,scope,allowPartial:false});
  const request={schemaVersion:1,op:"World.Generate",world:head.world,timeline:head.timeline,catalog:head.catalog,commandId:"cmd:one",expectedRevision:0,
    context,scope:{...scope,unit:"m"},commit:{extent:"declaredRoles",evidence:"staticGeometry",allowPartial:false},constraints:[]};
  const admit=async (entities:readonly unknown[],constraints:readonly unknown[]=[]):Promise<GenerationIR>=>{
    const result=await gateway.admit({...request,entities,constraints});
    if(result.kind!=="Admitted")throw new Error("Expected admission");
    return result.ir;
  };
  const a=id("house:a"),b=id("house:b"),c=id("house:c");
  const view=WorldView.empty().reduce([
    {kind:"Entity.Genesis",entity:{id:a,types:["base:Villa"],design:"base:design",subject:{continuity:context.continuity,subject:"base:subject"}}},
    {kind:"Entity.Genesis",entity:{id:b,types:["base:House"]}},
    {kind:"Entity.Genesis",entity:{id:c,types:["base:House"]}},
    {kind:"Entity.Destroy",entity:c},
  ]);
  return {catalog,head,view,admit,a,b,c};
}

it("enumerates scoped subtype-compatible reuse and fresh alternatives without mutating World",async()=>{
  const {catalog,head,view,admit,a,b,c}=await fixture();
  const ir=await admit([{id:"house",type:"base:House"}]);
  const fresh=id("house:new");
  const scopes:RoleScope[]=[{role:"house",existing:[a,b,c],existingComplete:true,fresh:[{id:fresh,types:["base:House"]}],freshComplete:true}];
  const result=enumerateRoles(ir,head,view,catalog,scopes);
  expect(result.domains).toEqual([{id:"house",values:[a,b,fresh],complete:true}]);
  expect(view.entity(fresh)).toBeUndefined();
  const search=new FiniteSearch(result.domains,[{id:"requires-b",reads:["house"],check:assignment=>assignment.house===b?{kind:"satisfied"}:{kind:"refuted",reason:"Test predicate"}}]);
  expect(search.step(100)).toMatchObject({kind:"Witness",assignment:{house:b}});
  expect(()=>enumerateRoles(ir,{...head,revision:1},view,catalog,scopes)).toThrow("Role snapshot mismatch");
  expect(()=>enumerateRoles(ir,head,view,catalog,scopes,1)).toThrow("Role enumeration budget exceeded");
});

it("does not replace a named individual, invent a missing pinned identity or reuse a fresh-only role",async()=>{
  const {catalog,head,view,admit,a,b}=await fixture();
  const named=await admit([{id:"ship",type:"base:House",subject:"base:subject"}]);
  const scope:RoleScope={role:"ship",existing:[a,b],existingComplete:true,fresh:[{id:id("house:new"),types:["base:Villa"]}],freshComplete:true};
  expect(enumerateRoles(named,head,view,catalog,[scope]).domains[0]?.values).toEqual([a]);
  const destroyed=view.reduce([{kind:"Entity.Destroy",entity:a}]);
  expect(enumerateRoles(named,head,destroyed,catalog,[scope]).domains[0]?.values).toEqual([]);
  const pinned=await admit([{id:"ship",type:"base:House",reuse:"existing-only",worldRef:"house:unknown"}]);
  expect(enumerateRoles(pinned,head,view,catalog,[{...scope,existing:[id("house:unknown")]}]).domains[0]).toMatchObject({values:[],complete:false});
  const freshOnly=await admit([{id:"ship",type:"base:House",reuse:"new"}]);
  expect(enumerateRoles(freshOnly,head,view,catalog,[scope]).domains[0]?.values).toEqual(["house:new"]);
  expect(()=>enumerateRoles(freshOnly,head,view,catalog,[{...scope,fresh:[{id:a,types:["base:Villa"]}]}])).toThrow("Fresh ID is already reserved");
});


it("solves actual admitted hard expressions across non-greedy World role bindings",async()=>{
  const {catalog,head,view,admit,a,b}=await fixture();
  const ir=await admit([
    {id:"house",type:"base:House",reuse:"existing-only"},
    {id:"target",type:"base:House",reuse:"existing-only",worldRef:b},
  ],[{id:"same",op:"base:eq",args:[{ref:"house"},{ref:"target"}]}]);
  const scopes:RoleScope[]=[
    {role:"house",existing:[a,b],existingComplete:true,fresh:[],freshComplete:true},
    {role:"target",existing:[b],existingComplete:true,fresh:[],freshComplete:true},
  ];
  const port:LogicalReadPort={operations:new Map([["base:eq",equality]]),environment:roles=>({
    roles,shapes:ir.shapes,read:()=>unknown("UnimplementedProperty"),members:()=>({members:[],complete:false}),
  })};
  const session=new LogicalSession(ir,head,view,catalog,scopes,port);
  expect(session.step(100)).toMatchObject({kind:"Witness",assignment:{house:b,target:b}});
  expect(new LogicalSession(ir,head,view,catalog,[{role:"house",existing:[a],existingComplete:true,fresh:[],freshComplete:true},{role:"target",existing:[b],existingComplete:true,fresh:[],freshComplete:true}],port).step(100)).toMatchObject({kind:"Refuted"});
  expect(new LogicalSession(ir,head,view,catalog,scopes,{...port,operations:new Map([["base:eq",()=>known(false)]])}).step(100)).toMatchObject({kind:"Refuted"});
  expect(new LogicalSession(ir,head,view,catalog,scopes,{...port,operations:new Map()}).step(100)).toMatchObject({kind:"Unresolved"});
  const soft=await admit([{id:"house",type:"base:House",reuse:"existing-only"},{id:"target",type:"base:House",reuse:"existing-only",worldRef:b}],
    [{id:"same",op:"base:eq",args:[{ref:"house"},{ref:"target"}],strength:"soft",tier:0,weight:1}]);
  expect(new LogicalSession(soft,head,view,catalog,scopes,port).step(100)).toMatchObject({kind:"Witness",assignment:{house:b,target:b},ranking:{kind:"Exhaustive"}});
  const defaulted=await admit([{id:"house",type:"base:House",reuse:"existing-only"},{id:"target",type:"base:House",reuse:"existing-only",worldRef:b}],
    [{id:"same",op:"base:eq",args:[{ref:"house"},{ref:"target"}],strength:"default"}]);
  expect(new LogicalSession(defaulted,head,view,catalog,scopes,port).step(100)).toMatchObject({kind:"Unresolved",reasons:["PolicyIntegrationPending"]});
  expect(view.entity(a)?.status).toBe("live");
});
