import { expect,it } from "vitest";
import { finiteDomain,propagateFinite } from "@scenurgy/solver";
import type { DomainRelation,FiniteDomain } from "@scenurgy/solver";

const d=(id:string,values:readonly number[],complete=true):FiniteDomain=>finiteDomain({id,values,complete});
const equal=(id:string,left:string,right:string):DomainRelation=>({id,kind:"equal",left,right});
const distinct=(id:string,left:string,right:string):DomainRelation=>({id,kind:"distinct",left,right});

it("propagates equality and singleton distinctness through affected relations to a fixed point",()=>{
  const roots=[d("a",[1,2,3]),d("b",[1,2]),d("c",[1])];
  const relations=[equal("ab","a","b"),distinct("bc","b","c")];
  const result=propagateFinite(roots,relations);
  expect(result).toMatchObject({kind:"Stable",domains:[d("a",[2]),d("b",[2]),d("c",[1])]});
  expect(propagateFinite([...roots].reverse(),[...relations].reverse())).toEqual(result);
  expect(roots[0]?.values).toEqual([1,2,3]);
  const rollback=propagateFinite(roots,[equal("ab","a","b")]);
  expect(rollback).toMatchObject({kind:"Stable",domains:[d("a",[1,2]),d("b",[1,2]),d("c",[1])]});
});

it("never treats truncated enumeration as a complete negative domain",()=>{
  const result=propagateFinite([d("a",[1,2]),d("b",[3],false)],[equal("ab","a","b")]);
  expect(result).toMatchObject({kind:"Stable",domains:[d("a",[1,2]),d("b",[],false)]});
  expect(propagateFinite([d("a",[1,2]),d("b",[1],false)],[distinct("ab","a","b")])).toMatchObject({kind:"Stable",domains:[d("a",[1,2]),d("b",[1],false)]});
  expect(propagateFinite([d("a",[1]),d("b",[2])],[equal("ab","a","b")])).toMatchObject({kind:"Refuted",constraints:["ab"]});
  expect(propagateFinite([d("a",[1]),d("b",[1])],[distinct("ab","a","b")])).toMatchObject({kind:"Refuted",constraints:["ab"]});
  expect(propagateFinite([d("a",[1])],[distinct("self","a","a")])).toMatchObject({kind:"Refuted"});
  expect(propagateFinite([d("a",[])],[])).toMatchObject({kind:"Refuted",visits:0});
});

it("preserves every independently enumerated feasible assignment for complete small domains",()=>{
  const cases=[[1],[2],[1,2],[2,3],[1,2,3]];
  for(const a of cases)for(const b of cases)for(const c of cases){
    const roots=[d("a",a),d("b",b),d("c",c)];
    const result=propagateFinite(roots,[equal("ab","a","b"),distinct("bc","b","c")]);
    const feasible=[];
    for(const x of a)for(const y of b)for(const z of c)if(x===y&&y!==z)feasible.push([x,y,z]);
    if(result.kind==="Refuted")expect(feasible).toEqual([]);
    else if(result.kind==="Stable")for(const assignment of feasible)for(const [i,value] of assignment.entries())expect(result.domains[i]?.values).toContain(value);
    else throw new Error("Unexpected budget exhaustion");
  }
  expect(propagateFinite([d("a",[1,2]),d("b",[1]),d("c",[1,2])],[equal("ab","a","b"),distinct("bc","b","c")],1)).toMatchObject({kind:"Unresolved",reason:"PropagationBudget",visits:1});
});
