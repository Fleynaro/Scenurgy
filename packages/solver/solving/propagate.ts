import { canonicalJson,parseLocalId } from "@scenurgy/contracts";
import { finiteDomain } from "../evaluation/domain";
import type { FiniteDomain,Scalar } from "../evaluation/domain";

/** Registered equality/distinctness propagation over finite typed candidate sets. */
export interface DomainRelation {
  readonly id:string;
  readonly kind:"equal"|"distinct";
  readonly left:string;
  readonly right:string;
}

export type PropagationResult =
  | {readonly kind:"Stable";readonly domains:readonly FiniteDomain[];readonly visits:number}
  | {readonly kind:"Refuted";readonly constraints:readonly string[];readonly visits:number}
  | {readonly kind:"Unresolved";readonly reason:"PropagationBudget";readonly domains:readonly FiniteDomain[];readonly visits:number};

/** @param value - Scalar candidate. @returns Canonical equality key. */
function key(value:Scalar):string {return canonicalJson(value);}

/**
 * Monotone bounded propagation over immutable roots. An incomplete sampled
 * domain never excludes a candidate merely because it was not enumerated.
 * Equality may intersect against complete domains, and distinctness may
 * exclude a singleton only when that singleton is a complete domain.
 * Requeue only relations affected by a real narrowing. Every run starts from
 * the supplied roots so abandoned assumptions do not leak into later branches.
 *
 * @param roots - Initial finite domains, complete or explicitly truncated.
 * @param relations - Trusted typed binary propagators.
 * @param maxVisits - Cumulative worklist visits, not a new allowance per rule.
 * @returns Stable narrowed domains, sound finite contradiction, or unresolved budget.
 */
export function propagateFinite(roots:readonly FiniteDomain[],relations:readonly DomainRelation[],maxVisits=100000):PropagationResult {
  if(!Number.isSafeInteger(maxVisits)||maxVisits<1||roots.length>128||relations.length>1000||roots.reduce((n,d)=>n+d.values.length,0)>100000)throw new RangeError("Invalid propagation budget");
  const domains=new Map(roots.map(d=>[d.id,finiteDomain(d)]));
  if(domains.size!==roots.length)throw new RangeError("Duplicate domain");
  const ordered=[...relations].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
  const dependencies=new Map<string,number[]>();
  const ids=new Set<string>();
  for(const [index,relation] of ordered.entries()){
    parseLocalId(relation.id,"/propagator/id");
    if(ids.has(relation.id)||!domains.has(relation.left)||!domains.has(relation.right))throw new RangeError("Invalid propagator dependency");
    ids.add(relation.id);
    for(const variable of new Set([relation.left,relation.right])){
      const existing=dependencies.get(variable)??[];
      existing.push(index);dependencies.set(variable,existing);
    }
  }
  const support=new Map<string,Set<string>>();
  const queue=new Set(ordered.map((_,index)=>index));
  let visits=0;
  const snapshot=():readonly FiniteDomain[]=>Object.freeze([...domains.values()].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0));
  for(const domain of domains.values())if(domain.complete&&domain.values.length===0)return {kind:"Refuted",constraints:["EmptyDomain:"+domain.id],visits};
  // Store provenance from both operands before narrowing. It over-approximates
  // the proof's support set but never drops a relation used to exclude a value.
  const narrow=(target:FiniteDomain,values:readonly Scalar[],other:FiniteDomain,relation:DomainRelation):boolean=>{
    if(values.length===target.values.length)return false;
    domains.set(target.id,Object.freeze({...target,values:Object.freeze([...values])}));
    support.set(target.id,new Set([...(support.get(target.id)??[]),...(support.get(other.id)??[]),relation.id]));
    for(const index of dependencies.get(target.id)??[])queue.add(index);
    return target.complete&&values.length===0;
  };
  const refuted=(id:string,relation:DomainRelation):PropagationResult=>({kind:"Refuted",constraints:Object.freeze([...new Set([...(support.get(id)??[]),relation.id])].sort()),visits});
  while(queue.size!==0){
    if(visits>=maxVisits)return {kind:"Unresolved",reason:"PropagationBudget",domains:snapshot(),visits};
    const next=queue.values().next();
    if(next.done)throw new Error("Invalid worklist");
    const index=next.value;
    queue.delete(index);visits++;
    const relation=ordered[index];
    if(relation===undefined)throw new Error("Invalid propagator");
    const a=domains.get(relation.left),b=domains.get(relation.right);
    if(a===undefined||b===undefined)throw new Error("Invalid variable");
    if(a.id===b.id){
      if(relation.kind==="distinct")return refuted(a.id,relation);
      continue;
    }
    // Compute both restrictions from the same old pair, then requeue any
    // affected neighbors. This is sound even when a domain is incomplete.
    if(relation.kind==="equal"){
      const aKeys=new Set(a.values.map(key)),bKeys=new Set(b.values.map(key));
      if(b.complete&&narrow(a,a.values.filter(v=>bKeys.has(key(v))),b,relation))return refuted(a.id,relation);
      if(a.complete&&narrow(b,b.values.filter(v=>aKeys.has(key(v))),a,relation))return refuted(b.id,relation);
    }else{
      const av=a.values[0],bv=b.values[0];
      if(b.complete&&b.values.length===1&&bv!==undefined&&narrow(a,a.values.filter(v=>key(v)!==key(bv)),b,relation))return refuted(a.id,relation);
      if(a.complete&&a.values.length===1&&av!==undefined&&narrow(b,b.values.filter(v=>key(v)!==key(av)),a,relation))return refuted(b.id,relation);
    }
  }
  return {kind:"Stable",domains:snapshot(),visits};
}
