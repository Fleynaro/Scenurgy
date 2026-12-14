import { canonicalJson } from "@scenurgy/contracts";

/** One logical preference may have several rule supports but must count once. */
export interface PreferenceMeasurement {
  readonly id:string;
  readonly tier:number;
  readonly weight:number;
  /** Undefined means not measured; it is neither zero nor satisfied. */
  readonly satisfaction?:number;
}

/** A measured tier is normalized by measured weights only. */
export interface TierScore {
  readonly tier:number;
  readonly score:number;
  readonly measured:readonly string[];
  readonly unmeasured:readonly string[];
}

export interface ObjectiveScore {
  /** Canonical active preference definitions, excluding measured satisfaction. */
  readonly policy:string;
  readonly tiers:readonly TierScore[];
  readonly unmeasured:readonly string[];
}

/**
 * Normalize measured preference evidence without counting duplicate supports
 * twice. Conflicting definitions for one logical ID are rejected rather than
 * resolved by iteration order. Scale by the largest weight to avoid overflow.
 * @param entries - Trusted logical preference measurements. @returns Immutable report.
 */
export function scorePreferences(entries:readonly PreferenceMeasurement[]):ObjectiveScore {
  if(entries.length>10000)throw new RangeError("Preference budget exceeded");
  const unique=new Map<string,PreferenceMeasurement>();
  for(const entry of entries){
    if(entry.id.length===0||!Number.isSafeInteger(entry.tier)||entry.tier<0||!Number.isFinite(entry.weight)||entry.weight<0||
      (entry.satisfaction!==undefined&&(!Number.isFinite(entry.satisfaction)||entry.satisfaction<0||entry.satisfaction>1)))throw new RangeError("Invalid preference measurement");
    const previous=unique.get(entry.id);
    if(previous!==undefined&&(previous.tier!==entry.tier||previous.weight!==entry.weight||previous.satisfaction!==entry.satisfaction))throw new RangeError("Conflicting preference supports");
    unique.set(entry.id,entry);
  }
  const ordered=[...unique.values()].filter(e=>e.weight>0).sort((a,b)=>a.tier-b.tier||(a.id<b.id?-1:a.id>b.id?1:0));
  const groups=new Map<number,PreferenceMeasurement[]>();
  for(const entry of ordered){
    const list=groups.get(entry.tier)??[];
    list.push(entry);groups.set(entry.tier,list);
  }
  const tiers:TierScore[]=[];
  const unmeasured:string[]=[];
  for(const [tier,group] of groups){
    const missing=group.filter(e=>e.satisfaction===undefined).map(e=>e.id);
    unmeasured.push(...missing);
    const measured=group.filter(e=>e.satisfaction!==undefined);
    if(measured.length===0)continue;
    const scale=measured.reduce((n,e)=>Math.max(n,e.weight),0);
    let numerator=0,denominator=0;
    for(const e of measured){
      const weight=e.weight/scale;
      denominator+=weight;
      numerator+=weight*(e.satisfaction??0);
    }
    tiers.push(Object.freeze({tier,score:Math.min(1,Math.max(0,numerator/denominator)),measured:Object.freeze(measured.map(e=>e.id)),unmeasured:Object.freeze(missing)}));
  }
  const policy=canonicalJson(ordered.map(e=>[e.id,e.tier,e.weight]));
  return Object.freeze({policy,tiers:Object.freeze(tiers),unmeasured:Object.freeze(unmeasured.sort())});
}

/**
 * Compare fully measured like-for-like tier reports. Never infer optimality
 * from partial evidence or from different active preference sets.
 * @param a - First report. @param b - Second report.
 * @returns Positive if a preferred, negative if b preferred, zero if tied,
 * or undefined if the reports are not comparable.
 */
export function compareObjectives(a:ObjectiveScore,b:ObjectiveScore):number|undefined {
  if(a.policy!==b.policy||a.unmeasured.length!==0||b.unmeasured.length!==0||a.tiers.length!==b.tiers.length)return undefined;
  for(const [i,tier] of a.tiers.entries()){
    const other=b.tiers[i];
    if(other===undefined||tier.tier!==other.tier||canonicalJson(tier.measured)!==canonicalJson(other.measured))return undefined;
  }
  for(const [i,tier] of a.tiers.entries()){
    const other=b.tiers[i];
    if(other===undefined)throw new Error("Missing comparable tier");
    if(tier.score!==other.score)return tier.score>other.score?1:-1;
  }
  return 0;
}
