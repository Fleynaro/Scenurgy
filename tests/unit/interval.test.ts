import { expect,it } from "vitest";
import { propagateNumeric } from "@scenurgy/solver";
import type { NumericDomain,NumericEquation } from "@scenurgy/solver";

const d=(id:string,min:number,max=min):NumericDomain=>({id,min,max,dimension:"length"});
const sum:NumericEquation={id:"sum",kind:"sum",result:"a",left:"b",right:"c"};

it("narrows a=b+c in both directions without discarding exact integer solutions",()=>{
  const roots=[d("a",9,11),d("b",1,9),d("c",4,5)];
  const result=propagateNumeric(roots,[sum]);
  expect(result.kind).toBe("Stable");
  if(result.kind!=="Stable")throw new Error("Expected stable domains");
  const b=result.domains.find(item=>item.id==="b");
  expect(b?.min).toBeCloseTo(4,12);
  expect(b?.max).toBeCloseTo(7,12);
  expect(b?.min).toBeLessThanOrEqual(4);
  expect(b?.max).toBeGreaterThanOrEqual(7);
  expect(propagateNumeric([...roots].reverse(),[sum])).toEqual(result);
  expect(roots[1]).toEqual(d("b",1,9));
});

it("keeps floating point rounding, underflow and overflow conservative",()=>{
  // These are exact binary64 endpoints, not decimal rational literals.
  // The exact real sum of binary64 0.1 and 0.2 is strictly above binary64 0.3.
  // A tolerance must be expressed as a domain rather than hidden in equality.
  expect(propagateNumeric([d("a",0.3),d("b",0.1),d("c",0.2)],[sum]).kind).toBe("Refuted");
  expect(propagateNumeric([d("a",0.3,0.30000000000000004),d("b",0.1),d("c",0.2)],[sum]).kind).toBe("Stable");
  expect(propagateNumeric([d("a",0),d("b",Number.MIN_VALUE),d("c",-Number.MIN_VALUE)],[sum]).kind).toBe("Stable");
  expect(propagateNumeric([d("a",Number.MAX_VALUE/2),d("b",Number.MAX_VALUE),d("c",Number.MAX_VALUE)],[sum]).kind).not.toBe("Stable");
  expect(propagateNumeric([d("a",-Number.MAX_VALUE/2),d("b",-Number.MAX_VALUE),d("c",-Number.MAX_VALUE)],[sum]).kind).not.toBe("Stable");
  expect(propagateNumeric([d("a",0,1),d("b",2,3),d("c",4,5)],[sum])).toMatchObject({kind:"Refuted",constraints:["sum"]});
  expect(()=>propagateNumeric([d("a",0,1),{...d("b",0,1),dimension:"mass"},d("c",0,1)],[sum])).toThrow("Incompatible numeric dimensions");
});

it("preserves all independently enumerated integer witnesses and bounds cyclic work",()=>{
  for(let low=-2;low<=2;low++)for(let b=-2;b<=2;b++)for(let c=-2;c<=2;c++){
    const roots=[d("a",low,low+2),d("b",b,b+1),d("c",c,c+1)];
    const result=propagateNumeric(roots,[sum]);
    const witnesses=[];
    for(let x=low;x<=low+2;x++)for(let y=b;y<=b+1;y++)for(let z=c;z<=c+1;z++)if(x===y+z)witnesses.push([x,y,z]);
    if(result.kind==="Refuted")expect(witnesses).toEqual([]);
    else if(result.kind==="Stable")for(const witness of witnesses)for(const [i,value] of witness.entries()){
      expect(result.domains[i]?.min).toBeLessThanOrEqual(value);
      expect(result.domains[i]?.max).toBeGreaterThanOrEqual(value);
    }else throw new Error("Unexpected budget");
  }
  const roots=[d("a",0,10),d("b",1),d("c",0,10)];
  const eq:NumericEquation={id:"same",kind:"equal",left:"a",right:"c"};
  expect(propagateNumeric(roots,[sum,eq],1)).toMatchObject({kind:"Unresolved",reason:"NumericBudget",visits:1});
});
