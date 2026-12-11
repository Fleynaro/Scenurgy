import { parseLocalId } from "@scenurgy/contracts";
import type { Dimension } from "@scenurgy/contracts";

/** Closed finite interval in canonical units; endpoints are binary64 values. */
export interface NumericDomain {
  readonly id:string;
  readonly dimension:Dimension;
  readonly min:number;
  readonly max:number;
}

/** Same-dimension equations. Multiplication/division are intentionally not inferred. */
export type NumericEquation =
  | {readonly id:string;readonly kind:"equal";readonly left:string;readonly right:string}
  | {readonly id:string;readonly kind:"sum";readonly result:string;readonly left:string;readonly right:string};

export type NumericResult =
  | {readonly kind:"Stable";readonly domains:readonly NumericDomain[];readonly visits:number}
  | {readonly kind:"Refuted";readonly constraints:readonly string[];readonly visits:number}
  | {readonly kind:"Unresolved";readonly reason:"NumericBudget";readonly domains:readonly NumericDomain[];readonly visits:number};

/**
 * Adjacent representable binary64 value, including subnormals and overflow.
 * Widen even exactly representable arithmetic results; this may lose a little
 * precision but cannot exclude a real solution of the declared equation.
 * @param x - Rounded arithmetic result (not NaN). @param up - Toward positive infinity.
 * @returns Adjacent representable bound or the matching infinite endpoint.
 */
function adjacent(x:number,up:boolean):number {
  if(x===Infinity)return up?Infinity:Number.MAX_VALUE;
  if(x===-Infinity)return up?-Number.MAX_VALUE:-Infinity;
  if(x===0)return up?Number.MIN_VALUE:-Number.MIN_VALUE;
  const view=new DataView(new ArrayBuffer(8));
  view.setFloat64(0,x);
  const bits=view.getBigUint64(0);
  view.setBigUint64(0,bits+((x>0)===up?1n:-1n));
  return view.getFloat64(0);
}

/** @param a - Lower endpoint. @param b - Lower endpoint. @returns Conservative lower sum. */
function addDown(a:number,b:number):number {return adjacent(a+b,false);}
/** @param a - Upper endpoint. @param b - Upper endpoint. @returns Conservative upper sum. */
function addUp(a:number,b:number):number {return adjacent(a+b,true);}

/**
 * Bounded monotone interval propagation of equality and a=b+c in both
 * directions. Arithmetic is outward-rounded before intersection, including
 * subtraction through negated endpoints. Domain endpoints remain finite
 * because every cut intersects a finite root. No grid is used to prove
 * feasibility, and a stable nonempty interval is NOT an existence witness.
 * @param roots - Canonical finite intervals. @param equations - Typed trusted equations.
 * @param maxVisits - Shared worklist budget. @returns Narrowed intervals or a classified proof/limit.
 */
export function propagateNumeric(roots:readonly NumericDomain[],equations:readonly NumericEquation[],maxVisits=100000):NumericResult {
  if(!Number.isSafeInteger(maxVisits)||maxVisits<1||roots.length>128||equations.length>1000)throw new RangeError("Invalid numeric budget");
  const domains=new Map<string,NumericDomain>();
  for(const d of roots){
    parseLocalId(d.id,"/numeric/id");
    if(domains.has(d.id)||!Number.isFinite(d.min)||!Number.isFinite(d.max)||d.min>d.max)throw new RangeError("Invalid numeric domain");
    domains.set(d.id,Object.freeze({...d,min:d.min===0?0:d.min,max:d.max===0?0:d.max}));
  }
  const ordered=[...equations].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
  const dependents=new Map<string,number[]>();
  const ids=new Set<string>();
  const get=(id:string):NumericDomain=>{
    const domain=domains.get(id);
    if(domain===undefined)throw new RangeError("Unknown numeric variable");
    return domain;
  };
  for(const [i,eq] of ordered.entries()){
    parseLocalId(eq.id,"/equation/id");
    if(ids.has(eq.id))throw new RangeError("Duplicate numeric equation");
    ids.add(eq.id);
    const variables=new Set([eq.left,eq.right,...(eq.kind==="sum"?[eq.result]:[])]);
    const dimension=get(eq.left).dimension;
    for(const id of variables){
      if(get(id).dimension!==dimension)throw new RangeError("Incompatible numeric dimensions");
      const list=dependents.get(id)??[];
      list.push(i);dependents.set(id,list);
    }
  }
  const queue=new Set(ordered.map((_,i)=>i));
  const support=new Map<string,Set<string>>();
  let visits=0;
  const snapshot=():readonly NumericDomain[]=>Object.freeze([...domains.values()].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0));
  // Conservatively retain all equation IDs that contributed to the cut.
  const cut=(target:NumericDomain,min:number,max:number,eq:NumericEquation,inputs:readonly NumericDomain[]):readonly string[]|undefined=>{
    const lo=Math.max(target.min,min),hi=Math.min(target.max,max);
    if(lo===target.min&&hi===target.max)return undefined;
    const proof=new Set([eq.id,...(support.get(target.id)??[]),...inputs.flatMap(d=>[...(support.get(d.id)??[])])]);
    if(lo>hi)return Object.freeze([...proof].sort());
    domains.set(target.id,Object.freeze({...target,min:lo===0?0:lo,max:hi===0?0:hi}));
    support.set(target.id,proof);
    for(const i of dependents.get(target.id)??[])queue.add(i);
    return undefined;
  };
  while(queue.size!==0){
    if(visits>=maxVisits)return {kind:"Unresolved",reason:"NumericBudget",domains:snapshot(),visits};
    const next=queue.values().next();
    if(next.done)throw new Error("Invalid numeric worklist");
    queue.delete(next.value);visits++;
    const eq=ordered[next.value];
    if(eq===undefined)throw new Error("Invalid numeric equation");
    const b=get(eq.left),c=get(eq.right);
    let proof:readonly string[]|undefined;
    if(eq.kind==="equal"){
      proof=cut(b,c.min,c.max,eq,[c]);
      if(proof===undefined)proof=cut(get(c.id),b.min,b.max,eq,[b]);
    }else{
      const a=get(eq.result);
      proof=cut(a,addDown(b.min,c.min),addUp(b.max,c.max),eq,[b,c]);
      if(proof===undefined)proof=cut(get(b.id),addDown(a.min,-c.max),addUp(a.max,-c.min),eq,[a,c]);
      if(proof===undefined)proof=cut(get(c.id),addDown(a.min,-b.max),addUp(a.max,-b.min),eq,[a,b]);
    }
    if(proof!==undefined)return {kind:"Refuted",constraints:proof,visits};
  }
  return {kind:"Stable",domains:snapshot(),visits};
}
