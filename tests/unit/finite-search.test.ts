import { expect,it } from "vitest";
import { booleanDomain,integerDomain,finiteDomain,FiniteSearch } from "@scenurgy/solver";
import type { Check,FiniteConstraint,SearchResult } from "@scenurgy/solver";

const yes={kind:"satisfied"} as const;
const no={kind:"refuted",reason:"Independent constraint"} as const;
const unknown={kind:"unknown",reason:"Incomplete evidence"} as const;
const finish=(search:FiniteSearch,slice=5):SearchResult=>{
  for(let i=0;i<100000;i++){const result=search.step(slice);if(result.kind!=="Running")return result;}
  throw new Error("Search failed to terminate");
};

it("matches independent exhaustive three-role assignment enumeration and is invariant to slice size and order",()=>{
  for(let size=1;size<=3;size++){
    const seats=Array.from({length:size},(_,i)=>i);
    const domains=["a","b","c"].map(id=>finiteDomain({id,values:seats,complete:true}));
    const distinct:FiniteConstraint={id:"distinct",reads:["a","b","c"],check:a=>new Set([a.a,a.b,a.c]).size===3?yes:no};
    const support:FiniteConstraint={id:"support",reads:["a","b"],check:a=>a.a!==a.b?yes:no};
    let count=0;
    for(const a of seats)for(const b of seats)for(const c of seats)if(a!==b&&a!==c&&b!==c)count++;
    const result=finish(new FiniteSearch(domains,[distinct,support]),1);
    expect(result.kind).toBe(count===0?"Refuted":"Witness");
    expect(finish(new FiniteSearch([...domains].reverse(),[support,distinct]),17)).toEqual(result);
  }
});

it("keeps incomplete enumeration, unknown checks and budget exhaustion distinct from refutation",()=>{
  const values=finiteDomain({id:"a",values:[1,2],complete:true});
  const check=(value:Check):FiniteConstraint=>({id:"check",reads:["a"],check:()=>value});
  expect(finish(new FiniteSearch([values],[check(no)])).kind).toBe("Refuted");
  expect(finish(new FiniteSearch([{...values,complete:false}],[check(no)]))).toMatchObject({kind:"Unresolved",reasons:["IncompleteDomain:a","SearchIncomplete"]});
  expect(finish(new FiniteSearch([values],[{id:"check",reads:["a"],check:a=>a.a===1?no:unknown}])).kind).toBe("Unresolved");
  expect(finish(new FiniteSearch([values],[{id:"check",reads:["a"],check:a=>a.a===1?unknown:yes}]))).toMatchObject({kind:"Witness",assignment:{a:2}});
  expect(finish(new FiniteSearch([values],[],{maxNodes:1,maxChecks:10,maxVariables:2,maxValues:2,maxConstraints:1}))).toMatchObject({kind:"Unresolved",reasons:["NodeBudget"]});
  expect(finish(new FiniteSearch([values],[check(no)],{maxNodes:10,maxChecks:1,maxVariables:2,maxValues:2,maxConstraints:1}))).toMatchObject({kind:"Unresolved",reasons:["CheckBudget"]});
});

it("does not turn an unknown check on a later refuted branch into a false unknown proof",()=>{
  const domains=[booleanDomain("a"),booleanDomain("b")];
  const result=finish(new FiniteSearch(domains,[
    {id:"first",reads:["a"],check:()=>unknown},
    {id:"second",reads:["a","b"],check:()=>no},
  ]));
  expect(result.kind).toBe("Refuted");
  expect(finish(new FiniteSearch([integerDomain("empty",2,1),{id:"a",values:[1],complete:false}],[])).kind).toBe("Refuted");
  expect(finish(new FiniteSearch([],[]))).toMatchObject({kind:"Witness",assignment:{}});
  expect(()=>integerDomain("wide",0,10000,10)).toThrow(RangeError);
  expect(()=>finiteDomain({id:"a",values:[0,-0],complete:true})).toThrow(RangeError);
  expect(()=>new FiniteSearch(domains,[{id:"bad",reads:["missing"],check:()=>yes}])).toThrow(RangeError);
});
