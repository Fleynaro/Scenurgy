import { canonicalJson } from "@scenurgy/contracts";
import type { Scalar } from "../evaluation/domain";

/** One grounded, replaceable default on a single canonical property/variable key. */
export interface DefaultCandidate {
  readonly id:string;
  readonly target:string;
  readonly value:Scalar;
  /** Host-registered scope priority, then source priority, then specificity. Higher wins. */
  readonly rank:readonly [number,number,number];
}

/** A fixed value from mandatory evidence, never from a selected default. */
export interface MandatoryValue {readonly target:string;readonly value:Scalar}

export interface DefaultSelection {
  readonly target:string;
  readonly value:Scalar;
  readonly supports:readonly string[];
}

export interface SuppressedDefault {
  readonly id:string;
  readonly reason:"MandatoryValue"|"ProvenDefeat"|"LowerPrecedence";
}

export interface DefaultConflict {
  readonly target:string;
  readonly candidates:readonly string[];
}

export interface DefaultResolution {
  readonly selected:readonly DefaultSelection[];
  readonly suppressed:readonly SuppressedDefault[];
  readonly conflicts:readonly DefaultConflict[];
}

/** @param a - First rank. @param b - Second rank. @returns Descending precedence comparison. */
function precedence(a:DefaultCandidate,b:DefaultCandidate):number {
  for(const i of [0,1,2] as const){
    if(a.rank[i]!==b.rank[i])return a.rank[i]>b.rank[i]?-1:1;
  }
  return 0;
}

/**
 * Resolve defaults for a fixed branch without modifying mandatory roots.
 * The caller supplies only soundly defeated assumption IDs for that exact
 * branch; a timeout or unsupported specialist is never a defeat. Rebuilding
 * with a different branch must drop obsolete rejection evidence.
 *
 * This first resolver covers grounded scalar equality defaults, not arbitrary
 * predicates or interacting multi-target assumptions. A conflict between
 * equal-ranked defaults is reported separately from mandatory infeasibility.
 * @param candidates - Grounded catalog/local default assumptions.
 * @param mandatory - Already established mandatory scalar values.
 * @param defeated - IDs refuted under the current branch's assumptions.
 * @returns Selected independent supports, suppressions and policy conflicts.
 */
export function resolveDefaults(candidates:readonly DefaultCandidate[],mandatory:readonly MandatoryValue[],
  defeated:ReadonlySet<string>=new Set()):DefaultResolution {
  if(candidates.length>10000||mandatory.length>10000||defeated.size>10000)throw new RangeError("Default budget exceeded");
  const fixed=new Map<string,string>();
  for(const pin of mandatory){
    const value=canonicalJson(pin.value);
    const previous=fixed.get(pin.target);
    if(previous!==undefined&&previous!==value)throw new RangeError("Conflicting mandatory roots");
    fixed.set(pin.target,value);
  }
  const ids=new Set<string>();
  const groups=new Map<string,DefaultCandidate[]>();
  const suppressed:SuppressedDefault[]=[];
  const selected:DefaultSelection[]=[];
  const conflicts:DefaultConflict[]=[];
  for(const candidate of candidates){
    if(candidate.id.length===0||candidate.target.length===0||ids.has(candidate.id)||candidate.rank.some(n=>!Number.isSafeInteger(n)||n<0))throw new RangeError("Invalid default candidate");
    ids.add(candidate.id);
    const value=canonicalJson(candidate.value);
    const pinned=fixed.get(candidate.target);
    if(pinned!==undefined&&pinned!==value){suppressed.push({id:candidate.id,reason:"MandatoryValue"});continue;}
    if(defeated.has(candidate.id)){suppressed.push({id:candidate.id,reason:"ProvenDefeat"});continue;}
    const group=groups.get(candidate.target)??[];
    group.push(candidate);groups.set(candidate.target,group);
  }
  for(const id of defeated)if(!ids.has(id))throw new RangeError("Unknown defeated default");
  for(const [target,group] of [...groups].sort(([a],[b])=>a<b?-1:a>b?1:0)){
    group.sort((a,b)=>precedence(a,b)||(a.id<b.id?-1:a.id>b.id?1:0));
    const top=group[0];
    if(top===undefined)throw new Error("Empty default group");
    const highest=group.filter(candidate=>precedence(top,candidate)===0);
    const key=canonicalJson(top.value);
    if(highest.some(candidate=>canonicalJson(candidate.value)!==key)){
      conflicts.push(Object.freeze({target,candidates:Object.freeze(highest.map(candidate=>candidate.id))}));
      for(const candidate of group)if(precedence(top,candidate)!==0)suppressed.push({id:candidate.id,reason:"LowerPrecedence"});
      continue;
    }
    // All compatible supports remain independently recorded, even lower
    // ranked ones. Removing the strongest source need not remove the value.
    const supports:string[]=[];
    for(const candidate of group){
      if(canonicalJson(candidate.value)===key)supports.push(candidate.id);
      else suppressed.push({id:candidate.id,reason:"LowerPrecedence"});
    }
    selected.push(Object.freeze({target,value:top.value,supports:Object.freeze(supports.sort())}));
  }
  suppressed.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
  return Object.freeze({selected:Object.freeze(selected),conflicts:Object.freeze(conflicts),
    suppressed:Object.freeze(suppressed.map(item=>Object.freeze(item)))});
}
