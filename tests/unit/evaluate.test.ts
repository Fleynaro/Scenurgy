import { expect,it } from "vitest";
import { parseLocalId } from "@scenurgy/contracts";
import type { CollectionTerm,Term } from "@scenurgy/contracts";
import { ExpressionEvaluator,known,unknown,equality,conjunction,disjunction,negation,count } from "@scenurgy/solver";
import type { EvaluationEnvironment,OperationEvaluator } from "@scenurgy/solver";

const id=(name:string)=>parseLocalId(name,"");
const collection:CollectionTerm={kind:"collection",domain:{kind:"collection"},owner:id("town"),ownerKind:"role",via:"base:contains",type:"base:House"};
const roof:Term={kind:"variable",domain:{kind:"symbol"},binding:id("house"),path:["base:roof"],owners:["world"]};
const expected:Term={kind:"literal",domain:{kind:"symbol"},value:"base:tile"};
const predicate:Term={kind:"call",domain:{kind:"boolean"},op:"core:eq",args:[roof,expected]};
const quantifier=(mode:"forall"|"exists"):Term=>({kind:"quantifier",domain:{kind:"boolean"},op:"core:"+mode,mode,collection,binding:id("house"),predicate});
const ops=new Map<string,OperationEvaluator>([["core:eq",equality],["core:count",count]]);
const env=(members:readonly string[],complete:boolean):EvaluationEnvironment=>({
  roles:{town:"city:1"},shapes:{},
  read:entity=>entity==="house:a"?known("base:tile"):entity==="house:b"?known("base:wood"):unknown("UnknownRoof"),
  members:()=>({members,complete}),
});

it("does not confuse open collection absence with a universal or existential proof",()=>{
  const run=(term:Term,members:readonly string[],complete:boolean)=>new ExpressionEvaluator(ops).evaluate(term,env(members,complete));
  expect(run(quantifier("forall"),[],false).kind).toBe("unknown");
  expect(run(quantifier("exists"),[],false).kind).toBe("unknown");
  expect(run(quantifier("forall"),[],true)).toEqual(known(true));
  expect(run(quantifier("exists"),[],true)).toEqual(known(false));
  expect(run(quantifier("exists"),["house:a"],false)).toEqual(known(true));
  expect(run(quantifier("forall"),["house:b"],false)).toEqual(known(false));
  expect(run(quantifier("forall"),["house:a","house:c"],true).kind).toBe("unknown");
  expect(run(quantifier("exists"),["house:b"],true)).toEqual(known(false));
  expect(run(quantifier("forall"),["house:a","house:a"],true)).toEqual(known(true));
  const length:Term={kind:"call",domain:{kind:"number"},op:"core:count",args:[collection]};
  expect(run(length,["house:a","house:a","house:b"],true)).toEqual(known(2));
  expect(run(length,["house:a"],false).kind).toBe("unknown");
});

it("preserves explicit absence, false and unknown through logical operations",()=>{
  expect(equality([known(false),known(0)])).toEqual(known(false));
  expect(equality([{kind:"absent"},known(false)])).toEqual(known(false));
  expect(equality([{kind:"absent"},{kind:"absent"}])).toEqual(known(true));
  expect(equality([{kind:"absent"},unknown("Not observed")]).kind).toBe("unknown");
  expect(conjunction([known(false),unknown("x")])).toEqual(known(false));
  expect(conjunction([known(true),unknown("x")]).kind).toBe("unknown");
  expect(disjunction([known(true),unknown("x")])).toEqual(known(true));
  expect(disjunction([known(false),unknown("x")]).kind).toBe("unknown");
  expect(negation([known(false)])).toEqual(known(true));
  expect(negation([unknown("x")]).kind).toBe("unknown");
});

it("uses bounded cumulative evaluation and reports unsupported operations instead of inventing truth",()=>{
  const evaluator=new ExpressionEvaluator(ops,2);
  expect(evaluator.evaluate(quantifier("forall"),env(["house:a","house:b"],true)).kind).toBe("unknown");
  expect(evaluator.evaluate(expected,env([],true))).toEqual(unknown("EvaluationBudget"));
  expect(new ExpressionEvaluator(new Map()).evaluate(predicate,env([],true))).toEqual(unknown("UnsupportedOperation:core:eq"));
  expect(new ExpressionEvaluator(ops).evaluate(roof,env([],true))).toEqual(unknown("UnboundReference"));
  expect(()=>new ExpressionEvaluator(ops,0)).toThrow(RangeError);
});
