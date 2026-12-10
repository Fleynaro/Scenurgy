import { expect,it } from "vitest";
import { parseLocalId } from "@scenurgy/contracts";
import type { LocalRule,Term } from "@scenurgy/contracts";
import { ExpressionEvaluator,expandLocalRules,known,unknown } from "@scenurgy/solver";
import type { EvaluationEnvironment } from "@scenurgy/solver";

const id=(name:string)=>parseLocalId(name,"");
const guard:Term={kind:"variable",binding:id("h"),path:["urban:staffed"],owners:["generation"],domain:{kind:"boolean"}};
const base:LocalRule={id:"local:staff",binding:id("h"),collection:{kind:"collection",domain:{kind:"collection"},owner:id("town"),ownerKind:"role",via:"base:contains",type:"urban:House"},guard,
  derive:[{id:id("seat"),strength:"default",expression:{kind:"literal",domain:{kind:"boolean"},value:true}}]};
const independent:LocalRule={...base,id:"local:independent"};
const environment=(members:readonly string[],complete:boolean,staffed:readonly string[]):EvaluationEnvironment=>({
  roles:{town:"town:one"},shapes:{},
  members:()=>({members,complete}),
  read:entity=>staffed.includes(entity)?known(true):entity==="house:unknown"?unknown("No evidence"):known(false),
});
const expand=(rules:readonly LocalRule[],env:EvaluationEnvironment,assumptions:readonly string[]=[])=>expandLocalRules(rules,env,new ExpressionEvaluator(new Map()),assumptions);

it("keeps unknown guards conditional and never treats an ungenerated collection as closed",()=>{
  const result=expand([base],environment(["house:a","house:unknown","house:b"],false,["house:a"]));
  expect(result).toMatchObject({kind:"Expanded",matches:3,pending:[
    {rule:"local:staff",reason:"IncompleteMembership"},
    {rule:"local:staff",member:"house:unknown",reason:"UnknownGuard"},
  ],supports:[{rule:"local:staff",effect:"seat",bindings:{h:"house:a"},constraint:{strength:"default"}}]});
  expect(expand([base],environment([],true,[]))).toEqual({kind:"Expanded",supports:[],pending:[],matches:0});
  expect(expand([base],{...environment([],true,[]),roles:{}})).toMatchObject({kind:"Expanded",pending:[{reason:"UnknownMembership"}]});
});

it("rebuilds from fixed branch roots, retaining independent supports and admitting late members",()=>{
  const env=environment(["house:a","house:a"],true,["house:a"]);
  const first=expand([base,independent],env,["family:a"]);
  if(first.kind!=="Expanded")throw new Error("Expected expansion");
  expect(first.supports).toHaveLength(2);
  expect(first.supports[0]?.key).not.toBe(first.supports[1]?.key);
  expect(expand([independent,base],env,["family:a"])).toEqual(first);
  const rebuilt=expand([independent],env,["family:a"]);
  expect(rebuilt).toMatchObject({supports:[first.supports[0]]});
  const changed=expand([base,independent],environment(["house:a","house:b"],true,["house:a","house:b"]),["family:b"]);
  if(changed.kind!=="Expanded")throw new Error("Expected rebuilt expansion");
  expect(changed.supports).toHaveLength(4);
  expect(changed.supports.some(s=>first.supports.some(old=>old.key===s.key))).toBe(false);
  expect(expand([base],environment(["house:a"],true,[]))).toMatchObject({supports:[]});
});

it("bounds matching and derived effects without returning partial supports as success",()=>{
  const env=environment(["house:a","house:b"],true,["house:a","house:b"]);
  expect(expandLocalRules([base],env,new ExpressionEvaluator(new Map()),[],{maxRules:1,maxMatches:1,maxEffects:2})).toEqual({kind:"Unresolved",reason:"RuleBudget",matches:0});
  expect(expandLocalRules([base],env,new ExpressionEvaluator(new Map()),[],{maxRules:1,maxMatches:2,maxEffects:1})).toEqual({kind:"Unresolved",reason:"RuleBudget",matches:2});
  expect(()=>expand([base,base],env)).toThrow("Duplicate rule identity");
});
