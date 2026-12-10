import { expect,it } from "vitest";
import { resolveDefaults } from "@scenurgy/solver";
import type { DefaultCandidate } from "@scenurgy/solver";

const wood:DefaultCandidate={id:"room",target:"chair.material",value:"wood",rank:[1,1,1]};
const steel:DefaultCandidate={id:"chair",target:"chair.material",value:"steel",rank:[2,1,1]};
const style:DefaultCandidate={id:"style",target:"chair.material",value:"steel",rank:[0,1,1]};

it("selects specific defaults and retains independent compatible supports",()=>{
  const result=resolveDefaults([wood,steel,style],[]);
  expect(result).toEqual({selected:[{target:"chair.material",value:"steel",supports:["chair","style"]}],
    suppressed:[{id:"room",reason:"LowerPrecedence"}],conflicts:[]});
  expect(resolveDefaults([style,steel,wood],[])).toEqual(result);
  expect(resolveDefaults([wood,style],[]).selected[0]?.value).toBe("wood");
});

it("never rewrites mandatory roots or calls equal-ranked default ambiguity hard infeasibility",()=>{
  expect(resolveDefaults([wood,steel,style],[{target:"chair.material",value:"wood"}])).toEqual({
    selected:[{target:"chair.material",value:"wood",supports:["room"]}],conflicts:[],
    suppressed:[{id:"chair",reason:"MandatoryValue"},{id:"style",reason:"MandatoryValue"}],
  });
  expect(resolveDefaults([wood,{...steel,rank:wood.rank},style],[])).toEqual({
    selected:[],conflicts:[{target:"chair.material",candidates:["chair","room"]}],
    suppressed:[{id:"style",reason:"LowerPrecedence"}],
  });
  expect(()=>resolveDefaults([], [{target:"x",value:1},{target:"x",value:2}])).toThrow("Conflicting mandatory roots");
});

it("withdraws only proved defeated assumptions and rebuilds independently for sibling branches",()=>{
  const candidates=[wood,steel,style];
  const first=resolveDefaults(candidates,[]);
  const defeated=resolveDefaults(candidates,[],new Set(["chair"]));
  expect(defeated.selected[0]?.value).toBe("wood");
  expect(defeated.suppressed).toContainEqual({id:"chair",reason:"ProvenDefeat"});
  expect(resolveDefaults(candidates,[])).toEqual(first);
  expect(()=>resolveDefaults(candidates,[],new Set(["missing"]))).toThrow("Unknown defeated default");
  expect(()=>resolveDefaults([wood,wood],[])).toThrow("Invalid default candidate");
});
