import { expect,it } from "vitest";
import { Catalog,GenerationGateway,canonicalHash,canonicalJson,parseDurableId,parseWorldSeed } from "@scenurgy/contracts";
import type { GenerationDraft,GenerationIR } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import type { WorldEvent,WorldHead } from "@scenurgy/world";
import { captureRoleSnapshot,decodeRoleSnapshot,distinct,enumerateRoles,FiniteSearch,LogicalSession,equality,known,readRoleSnapshot,unknown } from "@scenurgy/solver";
import type { RoleScope,LogicalReadPort } from "@scenurgy/solver";

const id=(s:string)=>parseDurableId(s,"");

/** @param seed - Numeric World seed for this fixture. @returns Admitted role fixture and immutable World view. */
async function fixture(seed=1){
  const pin={namespace:"base",version:"1.0.0",digest:"a".repeat(64)};
  const catalog=await Catalog.open([pin],[{...pin,symbols:[
    {id:"base:setting",kind:"setting",label:"Setting"},
    {id:"base:House",kind:"type",label:"House"},
    {id:"base:Villa",kind:"type",label:"Villa",parents:["base:House"]},
    {id:"base:design",kind:"design",label:"Design",design:{type:"base:Villa",edition:"v1"}},
    {id:"base:subject",kind:"subject",label:"Subject",subject:{design:"base:design"}},
    {id:"base:eq",kind:"operation",label:"Equal",signature:{args:[{kind:"entity"},{kind:"entity"}],result:{kind:"boolean"}}},
    {id:"base:distinct",kind:"operation",label:"Distinct",signature:{args:[{kind:"entity"},{kind:"entity"}],result:{kind:"boolean"}}},
    {id:"base:equalNumber",kind:"operation",label:"Equal number",signature:{args:[{kind:"number"},{kind:"number"}],result:{kind:"boolean"}}},
    {id:"base:floorCount",kind:"property",label:"Floor count",property:{appliesTo:["base:House"],domain:{kind:"number"},owner:"generation"}},
    {id:"base:contains",kind:"operation",label:"Contains",signature:{args:[{kind:"entity"},{kind:"entity"}],result:{kind:"boolean"},relation:{traversal:"direct"}}},
  ]}]);
  const genesis:WorldHead={world:id("world:one"),timeline:id("timeline:one"),catalog:catalog.lock,seed:parseWorldSeed(seed),revision:0,nextSequence:1,writerEpoch:1,commandCursor:0};
  const context={setting:"base:setting",continuity:id("story:one")};
  const a=id("house:a"),b=id("house:b"),c=id("house:c");
  const journal=new WorldJournal(genesis);
  const edge={from:a,relation:"base:contains",to:b};
  const scopeKey={owner:a,relation:edge.relation,direction:"out"} as const;
  const witness=await canonicalHash([edge]);
  const events:readonly WorldEvent[]=[
    {kind:"Entity.Genesis",entity:{id:a,types:["base:Villa"],design:"base:design",subject:{continuity:context.continuity,subject:"base:subject"}}},
    {kind:"Entity.Genesis",entity:{id:b,types:["base:House"]}},
    {kind:"Entity.Genesis",entity:{id:c,types:["base:House"]}},
    {kind:"Entity.Destroy",entity:c},
    {kind:"Relation.Add",edge},
    {kind:"Scope.Close",evidence:{scope:scopeKey,witness}},
  ];
  const begun=journal.begin({world:genesis.world,timeline:genesis.timeline,catalog:genesis.catalog,commandId:id("cmd:fixture"),hash:await canonicalHash(events),expectedRevision:0},
    {world:genesis.world,timeline:genesis.timeline,continuity:context.continuity,genesisTypes:["base:House","base:Villa"],subjectGenesis:["base:subject"],destroyIds:[c],roles:[],relationWrites:[edge],closeScopes:[scopeKey]});
  if(begun.kind!=="Attempt")throw new Error("Expected fixture attempt");
  journal.commit(await journal.prepare(begun.attempt,{events,bindings:{}},candidate=>
    candidate.after.entity(a)?.status==="live"&&candidate.after.entity(c)?.status==="destroyed"&&candidate.after.relations(a,edge.relation,"out",undefined,10).length===1));
  const {head,view}=journal.snapshot();
  const scope={frame:id("frame:one"),min:[-10,-10,-10] as const,max:[10,10,10] as const};
  const gateway=new GenerationGateway(catalog,{world:head.world,timeline:head.timeline,catalogId:head.catalog,seed:head.seed,context,scope,allowPartial:false,allowLocalRules:true});
  const request={schemaVersion:1,op:"World.Generate",world:head.world,timeline:head.timeline,catalog:head.catalog,commandId:"cmd:one",expectedRevision:head.revision,
    context,scope:{...scope,unit:"m"},commit:{extent:"declaredRoles",evidence:"staticGeometry",allowPartial:false}};
  /**
   * @param entities - Wire role declarations. @param constraints - Wire constraints.
   * @param rules - Wire local rules. @param commandId - Durable command identity.
   * @returns Admitted IR or throws if the fixture fails normalization.
   */
  const admit=async (entities:readonly unknown[],constraints:readonly unknown[]=[],rules:readonly unknown[]=[],commandId=request.commandId):Promise<GenerationIR>=>{
    const result=await gateway.admit({...request,entities,constraints,rules,commandId});
    if(result.kind!=="Admitted")throw new Error("Expected admission");
    return result.ir;
  };
  return {catalog,head,view,admit,a,b,c,journal};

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
  expect(()=>enumerateRoles(ir,{...head,revision:head.revision+1},view,catalog,scopes)).toThrow("Role snapshot mismatch");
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

it("matches the live solver using a bounded serialized role snapshot with explicit misses",async()=>{
  const {catalog,head,view,admit,a,b,c}=await fixture();
  const ir=await admit([{id:"named",type:"base:House",subject:"base:subject",reuse:"existing-only"},
    {id:"other",type:"base:House"}],[{id:"different",op:"base:distinct",args:[{ref:"named"},{ref:"other"}]}]);
  const fresh=id("house:fresh");
  const missing=id("house:missing");
  const scopes:readonly RoleScope[]=[
    {role:"named",existing:[a],existingComplete:true,fresh:[],freshComplete:true},
    {role:"other",existing:[c,missing,a],existingComplete:true,fresh:[{id:fresh,types:["base:House"]}],freshComplete:true},
  ];
  const captured=captureRoleSnapshot(ir,head,view,scopes);
  // The other live entity was never in an authorized candidate list. It
  // must not appear in the worker input or become an inferred fresh absence.
  expect(captured.entities.map(row=>row.id)).toEqual([a,c,fresh,missing]);
  expect(captured.entities).toContainEqual({id:fresh,record:null});
  expect(captured.entities.find(row=>row.id===c)?.record?.status).toBe("destroyed");
  expect(captured.subjects).toEqual([{key:{continuity:ir.context.continuity,subject:"base:subject"},binding:a}]);
  expect(captureRoleSnapshot(ir,head,view,[...scopes].reverse())).toEqual(captured);
  const text=canonicalJson(captured);
  const wire=decodeRoleSnapshot(text);
  const restored=readRoleSnapshot(wire,ir,head,scopes);
  expect(()=>restored.entity(b)).toThrow("outside the captured role snapshot");
  expect(restored.entity(missing)).toBeUndefined();
  expect(Object.isFrozen(restored.entity(a)?.types)).toBe(true);
  expect(enumerateRoles(ir,head,restored,catalog,scopes)).toEqual(enumerateRoles(ir,head,view,catalog,scopes));
  const port:LogicalReadPort={operations:new Map([["base:distinct",distinct]]),environment:roles=>({
    roles,shapes:{},members:()=>({members:[],complete:false}),read:()=>unknown("NoPropertyEvidence"),
  })};
  expect(new LogicalSession(ir,head,restored,catalog,scopes,port).step(100)).toEqual(
    new LogicalSession(ir,head,view,catalog,scopes,port).step(100),
  );

  // A receipt-only advance preserves these logical reads. A writer handoff
  // or missing row invalidates the projection rather than guessing absence.
  const receiptAdvanced={...head,commandCursor:head.commandCursor+1};
  expect(readRoleSnapshot(wire,ir,receiptAdvanced,scopes).entity(a)).toEqual(view.entity(a));
  expect(()=>readRoleSnapshot(wire,ir,{...head,writerEpoch:head.writerEpoch+1},scopes)).toThrow("stamp mismatch");
  expect(()=>readRoleSnapshot({...wire,entities:wire.entities.filter(row=>row.id!==fresh)},ir,head,scopes)).toThrow("read set mismatch");
  expect(()=>decodeRoleSnapshot(text.replace('"version":1','"version":1,"view":{}'))).toThrow("Unexpected role snapshot fields");
  expect(()=>decodeRoleSnapshot(text.replace('"status":"destroyed"','"status":"unknown"'))).toThrow("Invalid captured entity");
  expect(()=>captureRoleSnapshot(ir,head,view,scopes,{maxCandidates:1})).toThrow("candidate budget exceeded");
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
  expect(new LogicalSession(ir,head,view,catalog,scopes,{...port,operations:new Map([["base:eq",()=>known(false)]])}).step(100))
    .toMatchObject({kind:"Refuted",constraints:["same"]});
  expect(new LogicalSession(ir,head,view,catalog,scopes,{...port,operations:new Map()}).step(100)).toMatchObject({kind:"Unresolved"});
  const soft=await admit([{id:"house",type:"base:House",reuse:"existing-only"},{id:"target",type:"base:House",reuse:"existing-only",worldRef:b}],
    [{id:"same",op:"base:eq",args:[{ref:"house"},{ref:"target"}],strength:"soft",tier:0,weight:1}]);
  expect(new LogicalSession(soft,head,view,catalog,scopes,port).step(100)).toMatchObject({kind:"Witness",assignment:{house:b,target:b},ranking:{kind:"Exhaustive"}});
  const defaulted=await admit([{id:"house",type:"base:House",reuse:"existing-only"},{id:"target",type:"base:House",reuse:"existing-only",worldRef:b}],
    [{id:"same",op:"base:eq",args:[{ref:"house"},{ref:"target"}],strength:"default"}]);
  expect(new LogicalSession(defaulted,head,view,catalog,scopes,port).step(100)).toMatchObject({kind:"Unresolved",reasons:["PolicyIntegrationPending"]});
  // Cancellation is a scheduling result and must survive the logical policy
  // fence even for a request whose defaults cannot yet be executed.
  const retiring=new LogicalSession(defaulted,head,view,catalog,scopes,port);
  const abort=new AbortController();
  abort.abort();
  expect(retiring.step(100,abort.signal)).toEqual({kind:"Cancelled",stats:{nodes:0,checks:0,propagationVisits:0}});
  expect(retiring.step(100)).toMatchObject({kind:"Cancelled"});
  expect(view.entity(a)?.status).toBe("live");
});


it("evaluates grounded local hard rules over committed membership and keeps open membership unresolved",async()=>{
  const {catalog,head,view,admit,a,b,journal}=await fixture();
  const entities=[{id:"owner",type:"base:House",reuse:"existing-only",worldRef:a},{id:"target",type:"base:House",reuse:"existing-only",worldRef:b}];
  const rules=[{id:"local:member",match:{type:"base:House",as:"member",within:{ref:"owner"},via:"base:contains"},
    derive:[{id:"same",op:"base:eq",args:[{var:"member"},{ref:"target"}]}]}];
  const ir=await admit(entities,[],rules);
  const scopes:RoleScope[]=[
    {role:"owner",existing:[a],existingComplete:true,fresh:[],freshComplete:true},
    {role:"target",existing:[b],existingComplete:true,fresh:[],freshComplete:true},
  ];
  // Host fixture's membership port reads the actual immutable journal view.
  // Every endpoint is explicitly in the authorized fixture scope.
  const port:LogicalReadPort={operations:new Map([["base:eq",equality]]),environment:roles=>({
    roles,shapes:ir.shapes,read:()=>unknown("UnsupportedProperty"),
    members:(owner,via,type)=>{
      const ownerId=id(owner);
      const edges=view.relations(ownerId,via,"out",undefined,10);
      const members=edges.map(e=>e.to).filter(member=>view.entity(member)?.types.some(t=>catalog.isSubtype(t,type))===true);
      return {members,complete:view.completeness({owner:ownerId,relation:via,direction:"out"}).kind==="closed"};
    },
  })};
  expect(new LogicalSession(ir,head,view,catalog,scopes,port).step(100)).toMatchObject({kind:"Witness"});
  const open=new LogicalSession(ir,head,view,catalog,scopes,{
    ...port,environment:(roles,candidates)=>({...port.environment(roles,candidates),members:()=>({members:[b],complete:false})}),
  }).step(100);
  if(open.kind!=="Unresolved")throw new Error("An open membership cannot prove a hard rule closure");
  expect(open.reasons).toContain("CheckReason:ConditionalRule");
  expect(new LogicalSession(ir,head,view,catalog,scopes,{...port,operations:new Map([["base:eq",()=>known(false)]])}).step(100))
    .toMatchObject({kind:"Refuted",constraints:["local:member/same"]});

  // Two role alternatives query the same committed member. The first fails the
  // derived equality and consumes one visit, match and effect. A one-unit cap
  // in any of those dimensions must survive backtracking and scheduler yields.
  const unpinned=await admit([entities[0],{id:"target",type:"base:House",reuse:"existing-only"}],[],rules);
  const alternatives:RoleScope[]=scopes.map(scope=>scope.role==="target"?{...scope,existing:[a,b]}:scope);
  for(const resource of ["maxRules","maxMatches","maxEffects"] as const){
    const ruleLimits={maxRules:2,maxMatches:2,maxEffects:2,[resource]:1};
    const session=new LogicalSession(unpinned,head,view,catalog,alternatives,port,undefined,undefined,{ruleLimits});
    for(let slice=0;slice<30;slice++){
      const result=session.step(1);
      if(result.kind==="Running")continue;
      if(result.kind!=="Unresolved")throw new Error("A budgeted rebuild cannot prove a complete result");
      expect(result.reasons).toContain("CheckReason:RuleBudget");
      // A resumed terminal read must not create another opportunity to ground.
      expect(session.step(100)).toEqual(result);
      break;
    }
    expect(session.step(1)).toMatchObject({kind:"Unresolved"});
  }
  const fresh=new LogicalSession(unpinned,head,view,catalog,alternatives,port,undefined,undefined,{
    ruleLimits:{maxRules:2,maxMatches:2,maxEffects:2},
    // The test adapter fails at both span start and closure. Neither failure
    // may change the witness or swallow the adapter's solver work.
    instrumentation:{start:phase=>{
      if(phase==="solver.logical.prepare")throw new Error("diagnostic start");
      return {finish:()=>{throw new Error("diagnostic finish");}};
    }},
  });
  expect(fresh.step(100)).toMatchObject({kind:"Witness",assignment:{owner:a,target:b}});
  expect(journal.head()).toBe(head);
  expect(journal.batches(undefined,10)).toHaveLength(1);
});

it("lowers admitted mandatory identity relations and matches an independent oracle for each binding", async () => {
  const { catalog, head, view, admit, a, b } = await fixture();
  const roles = ["left", "right", "other"];
  const ir = await admit(roles.map(role => ({ id: role, type: "base:House", reuse: "existing-only" })), [
    { id: "same-house", op: "base:eq", args: [{ ref: "left" }, { ref: "right" }] },
    { id: "separate-house", op: "base:distinct", args: [{ ref: "right" }, { ref: "other" }] },
  ]);
  const port: LogicalReadPort = {
    operations: new Map([["base:eq", equality], ["base:distinct", distinct]]),
    environment: roles => ({ roles, shapes: {}, read: () => unknown("MissingProperty"), members: () => ({ members: [], complete: false }) }),
  };
  /** @param role - Admitted fixture role. @param existing - Eligible durable candidates. @returns Closed candidate grant. */
  const scope = (role: string, existing: readonly typeof a[]): RoleScope => ({
    role, existing, existingComplete: true, fresh: [], freshComplete: true,
  });

  // Preserve the evaluator as a separate oracle path. Wrapping these functions
  // maintains their values while disabling compilation based on implementation identity.
  const checkOnly: LogicalReadPort = {
    ...port, operations: new Map([["base:eq", args => equality(args)], ["base:distinct", args => distinct(args)]]),
  };
  const both = [a, b];
  for (const left of both) for (const right of both) for (const other of both) {
    const scopes = [scope("left", [left]), scope("right", [right]), scope("other", [other])];
    const expected = left === right && right !== other ? "Witness" : "Refuted";
    const optimized = new LogicalSession(ir, head, view, catalog, scopes, port).step(100);
    expect(optimized.kind).toBe(expected);
    expect(optimized.stats.propagationVisits).toBeGreaterThan(0);
    expect(new LogicalSession(ir, head, view, catalog, scopes, checkOnly).step(100).kind).toBe(expected);
  }

  const broad = roles.map(role => scope(role, both));
  // A budget of four nodes admits the three-role witness only if the first
  // decision narrows both other domains before visiting their alternatives.
  const limits = { maxNodes: 4, maxChecks: 20, maxVariables: 3, maxValues: 6, maxConstraints: 4 };
  expect(new LogicalSession(ir, head, view, catalog, broad, port, limits).step(100)).toMatchObject({ kind: "Witness" });
  expect(new LogicalSession(ir, head, view, catalog, broad, checkOnly, limits).step(100)).toMatchObject({
    kind: "Unresolved", reasons: ["NodeBudget"],
  });
  expect(new LogicalSession(ir, head, view, catalog, broad, port, undefined, undefined, { maxPropagationVisits: 1 }).step(100))
    .toMatchObject({ kind: "Unresolved", reasons: ["PropagationBudget"] });

  // The unrelated open role cannot undo a root proof from two closed roles.
  // Moving incompleteness to the conflicting role does remove that proof.
  const contradiction = [scope("left", [a]), scope("right", [b]), { ...scope("other", [a]), existingComplete: false }];
  expect(new LogicalSession(ir, head, view, catalog, contradiction, port).step(100))
    .toMatchObject({ kind: "Refuted", constraints: ["same-house"], stats: { nodes: 1 } });
  const partial = [{ ...scope("left", [a]), existingComplete: false }, ...contradiction.slice(1)];
  expect(new LogicalSession(ir, head, view, catalog, partial, port).step(100)).toMatchObject({ kind: "Unresolved" });
});

it("keeps property and extension predicates check-only and owns role bindings", async () => {
  const { catalog, head, view, admit, a, b } = await fixture();
  const entities = ["left", "right"].map(role => ({ id: role, type: "base:House", reuse: "existing-only" }));
  const identity = [{ id: "same", op: "base:eq", args: [{ ref: "left" }, { ref: "right" }] }];
  const identities = await admit(entities, identity);
  const properties = await admit(entities, [{
    id: "same-floors", op: "base:equalNumber",
    args: [{ ref: "left", path: ["base:floorCount"] }, { ref: "right", path: ["base:floorCount"] }],
  }]);
  const scopes: RoleScope[] = [
    { role: "left", existing: [a], existingComplete: true, fresh: [], freshComplete: true },
    { role: "right", existing: [b], existingComplete: true, fresh: [], freshComplete: true },
  ];
  const port: LogicalReadPort = {
    operations: new Map([["base:eq", () => known(true)], ["base:equalNumber", equality]]),
    environment: () => ({
      // A hostile or buggy adapter must not substitute other identity bindings.
      roles: { left: a, right: a }, shapes: {},
      read: () => known(2), members: () => ({ members: [], complete: false }),
    }),
  };
  for (const ir of [identities, properties]) {
    // An alias or property comparison can accept the distinct pair. A compiler
    // using the operation name or discarding a property path would wrongly prune it.
    expect(new LogicalSession(ir, head, view, catalog, scopes, port).step(100))
      .toMatchObject({ kind: "Witness", assignment: { left: a, right: b }, stats: { propagationVisits: 0 } });
  }
  // Force check-only evaluation to exercise the adapter boundary independently of narrowing.
  expect(new LogicalSession(identities, head, view, catalog, scopes, {
    ...port, operations: new Map([["base:eq", args => equality(args)]]),
  }).step(100)).toMatchObject({ kind: "Refuted", constraints: ["same"] });
});

it("breaks equal soft scores by the World seed independently of request identity and slicing", async () => {
  const winners = new Set<string>();
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const { catalog, head, view, admit, a, b } = await fixture(seed);
    const entities = [{ id: "house", type: "base:House", reuse: "existing-only" }];
    // Both existing houses meet the declared preference. Only the tie key
    // can select between them. The tested seeds should exercise both outcomes.
    const soft = [{ id: "prefer-house", strength: "soft", tier: 0, weight: 1, op: "base:eq",
      args: [{ ref: "house" }, { ref: "house" }] }];
    const ir = await admit(entities, soft);
    const retry = await admit(entities, soft, [], "cmd:retry");
    const scope: RoleScope = { role: "house", existing: [a, b], existingComplete: true, fresh: [], freshComplete: true };
    const port: LogicalReadPort = {
      operations: new Map([["base:eq", equality]]),
      environment: roles => ({ roles, shapes: {}, read: () => unknown("NoProperty"), members: () => ({ members: [], complete: false }) }),
    };
    const result = new LogicalSession(ir, head, view, catalog, [scope], port).step(100);
    if (result.kind !== "Witness" || typeof result.assignment.house !== "string") throw new Error("Missing ranked witness");
    expect(result.ranking).toMatchObject({ kind: "Exhaustive", score: { tiers: [{ score: 1 }] } });
    winners.add(result.assignment.house);

    const resumed = new LogicalSession(retry, head, view, catalog, [{ ...scope, existing: [b, a] }], port);
    for (let step = 0; step < 30; step++) {
      if (resumed.step(1).kind !== "Running") break;
    }
    expect(resumed.step(1)).toEqual(result);
  }
  expect([...winners].sort()).toEqual(["house:a", "house:b"]);
});

it("unifies first reservations for one named subject and publishes one genesis for both roles", async () => {
  const { catalog, head } = await fixture();
  const journal = new WorldJournal({ ...head, revision: 0, nextSequence: 1, commandCursor: 0 });
  const empty = journal.snapshot();
  const scope = { frame: id("frame:one"), min: [-3, -3, -3] as const, max: [3, 3, 3] as const };
  const context = { setting: "base:setting", continuity: id("story:empty") };
  const gateway = new GenerationGateway(catalog, {
    ...empty.head, catalogId: empty.head.catalog, context, scope, allowPartial: false,
  });
  const namedRoles = ["arrival", "lead"].map(role => ({
    id: role, type: "base:House", subject: "base:subject", reuse: "new" as const,
  }));
  const draft: GenerationDraft = {
    schemaVersion: 1, op: "World.Generate", commandId: "cmd:first-genesis", world: empty.head.world, timeline: empty.head.timeline,
    catalog: empty.head.catalog, expectedRevision: empty.head.revision, context, scope: { ...scope, unit: "m" },
    commit: { extent: "declaredRoles", evidence: "staticGeometry", allowPartial: false },
    entities: namedRoles, constraints: [],
  };
  const candidate = {
    id: id("house:pending-a"), types: ["base:House", "base:Villa"], design: "base:design",
    subject: { continuity: context.continuity, subject: "base:subject" },
  };
  const alias = { ...candidate, id: id("house:pending-z"), types: [...candidate.types].reverse() };
  const scopes: RoleScope[] = [
    { role: "arrival", existing: [], existingComplete: true, fresh: [alias], freshComplete: true },
    { role: "lead", existing: [], existingComplete: true, fresh: [candidate], freshComplete: true },
  ];
  const adapter: LogicalReadPort = {
    operations: new Map([["base:distinct", distinct]]),
    environment: roles => ({
      roles, shapes: {}, read: () => unknown("NoProperty"), members: () => ({ members: [], complete: false }),
    }),
  };
  const admission = await gateway.admitDraft(draft);
  if (admission.kind !== "Admitted") throw new Error("Expected authorized request");
  const candidates = enumerateRoles(admission.ir, empty.head, empty.view, catalog, scopes);
  expect(candidates.domains.map(domain => domain.values)).toEqual([[candidate.id], [candidate.id]]);
  expect([...candidates.fresh]).toEqual([candidate.id]);
  expect([...candidates.records.keys()]).toEqual([candidate.id]);
  // Either grant order and either reservation spelling identify the same
  // first entity without adding permission to other roles in the request.
  const reversed = await gateway.admitDraft({ ...draft, entities: [...namedRoles].reverse() });
  if (reversed.kind !== "Admitted") throw new Error("Expected reversed request");
  expect(enumerateRoles(reversed.ir, empty.head, empty.view, catalog, [...scopes].reverse())).toEqual(candidates);
  expect(enumerateRoles(admission.ir, empty.head, empty.view, catalog,
    scopes.map(grant => ({ ...grant, fresh: [candidate] })))).toEqual(candidates);
  const absentGrant = scopes.map(grant => grant.role === "lead" ? { ...grant, fresh: [] } : grant);
  expect(new LogicalSession(admission.ir, empty.head, empty.view, catalog, absentGrant, adapter).step(100)).toMatchObject({ kind: "Refuted" });
  expect(() => enumerateRoles(admission.ir, empty.head, empty.view, catalog,
    scopes.map(grant => grant.role === "lead" ? { ...grant, fresh: [{ ...candidate, types: ["base:Villa"] }] } : grant)))
    .toThrow("Conflicting fresh reservation definition");

  const separate = [{ id: "separate", op: "base:distinct", args: [{ ref: "arrival" }, { ref: "lead" }] }];
  const contradictory = await gateway.admitDraft({ ...draft, constraints: separate });
  if (contradictory.kind !== "Admitted") throw new Error("Expected admitted logical contradiction");
  expect(new LogicalSession(contradictory.ir, empty.head, empty.view, catalog, scopes, adapter).step(100))
    .toMatchObject({ kind: "Refuted", constraints: ["separate"] });
  // A refuted branch leaves no reservation or fact in the authoritative view.
  expect(journal.snapshot()).toEqual(empty);

  const anonymous = await gateway.admitDraft({
    ...draft, constraints: separate, entities: namedRoles.map(role => ({
      id: role.id, type: role.type, reuse: role.reuse, design: candidate.design,
    })),
  });
  if (anonymous.kind !== "Admitted") throw new Error("Expected anonymous variant");
  const unnamedScopes = scopes.map(grant => ({ ...grant, fresh: grant.fresh.map(offer => ({
    id: offer.id, types: offer.types, design: candidate.design,
  })) }));
  expect(new LogicalSession(anonymous.ir, empty.head, empty.view, catalog, unnamedScopes, adapter).step(100))
    .toMatchObject({ kind: "Witness", assignment: { arrival: alias.id, lead: candidate.id } });

  const witness = new LogicalSession(admission.ir, empty.head, empty.view, catalog, scopes, adapter).step(100);
  if (witness.kind !== "Witness") throw new Error("Expected shared named witness");
  // The test contributes the smallest logical proposal through the real
  // writer. A later coordinator still owns verified spatial/provider output.
  const bindings = Object.fromEntries(Object.entries(witness.assignment).map(([role, identity]) => [
    role, parseDurableId(identity, "/fixture/bindings/" + role),
  ]));
  const ids = new Set(Object.values(bindings));
  expect(ids.size).toBe(1);
  const attempt = journal.begin({
    ...empty.head, commandId: admission.ir.commandId, hash: admission.hash, expectedRevision: empty.head.revision,
  }, {
    world: empty.head.world, timeline: empty.head.timeline, continuity: context.continuity,
    genesisTypes: candidate.types, subjectGenesis: [candidate.subject.subject], destroyIds: [], roles: ["arrival", "lead"],
  });
  if (attempt.kind !== "Attempt") throw new Error("Expected first command attempt");
  const outcome = journal.commit(await journal.prepare(attempt.attempt, {
    events: [{ kind: "Entity.Genesis", entity: candidate }], bindings,
  }, checked => checked.after.subject(candidate.subject) === bindings.arrival && bindings.arrival === bindings.lead));
  expect(outcome.bindings).toEqual({ arrival: candidate.id, lead: candidate.id });
  expect(journal.batches(undefined, 10)[0]?.events).toEqual([{ kind: "Entity.Genesis", entity: candidate }]);
  expect(journal.snapshot().view.entity(alias.id)).toBeUndefined();
  expect(empty.view.subject(candidate.subject)).toBeUndefined();
});
