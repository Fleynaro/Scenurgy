import { expect,it } from "vitest";
import { scorePreferences,compareObjectives } from "@scenurgy/solver";

it("normalizes weights within a tier and counts independent supports only once",()=>{
  const a={id:"a",tier:0,weight:2,satisfaction:1};
  const b={id:"b",tier:0,weight:1,satisfaction:0};
  const result=scorePreferences([a,b,a]);
  expect(result.tiers[0]?.score).toBeCloseTo(2/3,15);
  expect(scorePreferences([b,a])).toEqual(result);
  expect(scorePreferences([{...a,weight:Number.MAX_VALUE},{...b,weight:Number.MAX_VALUE}]).tiers[0]?.score).toBe(0.5);
  expect(scorePreferences([{...a,weight:0}]).tiers).toEqual([]);
  expect(()=>scorePreferences([a,{...a,satisfaction:0}])).toThrow("Conflicting preference supports");
  expect(()=>scorePreferences([{...a,satisfaction:2}])).toThrow("Invalid preference measurement");
});

it("compares tiers lexicographically, not by a global sum",()=>{
  const entries=[{id:"a",tier:0,weight:1,satisfaction:1},{id:"b",tier:1,weight:1000,satisfaction:0}];
  const a=scorePreferences(entries);
  const b=scorePreferences([{id:"a",tier:0,weight:1,satisfaction:0},{id:"b",tier:1,weight:1000,satisfaction:1}]);
  expect(compareObjectives(a,b)).toBe(1);
  expect(compareObjectives(b,a)).toBe(-1);
  expect(compareObjectives(a,a)).toBe(0);
  expect(compareObjectives(a,scorePreferences(entries.map(e=>({...e,weight:e.weight*2})) ))).toBeUndefined();
  expect(compareObjectives(a,scorePreferences([]))).toBeUndefined();
  expect(compareObjectives(a,scorePreferences([{id:"c",tier:0,weight:1,satisfaction:1},entries[1]??{id:"b",tier:1,weight:1000,satisfaction:0}]))).toBeUndefined();
});

it("lists unevaluated preferences rather than assigning them zero or claiming optimality",()=>{
  const score=scorePreferences([{id:"a",tier:0,weight:1,satisfaction:0.5},{id:"b",tier:0,weight:2},{id:"c",tier:1,weight:1}]);
  expect(score).toMatchObject({tiers:[{tier:0,score:0.5,measured:["a"],unmeasured:["b"]}],unmeasured:["b","c"]});
  expect(compareObjectives(score,score)).toBeUndefined();
});
