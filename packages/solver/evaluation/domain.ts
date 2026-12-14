import { canonicalJson,parseLocalId } from "@scenurgy/contracts";

/** A finite scalar choice is data, not an executable provider or a mesh. */
export type Scalar = string|number|boolean;
export type Assignment = Readonly<Record<string,Scalar>>;

/** An incomplete enumeration cannot prove unsatisfiability. */
export interface FiniteDomain {
  readonly id:string;
  readonly values:readonly Scalar[];
  readonly complete:boolean;
}

/** @param values - Candidate values. @returns Canonical unique finite values in stable order. */
export function orderedValues(values:readonly Scalar[]):readonly Scalar[] {
  const pairs=values.map(value=>{
    if(typeof value!=="string"&&typeof value!=="boolean"&&(typeof value!=="number"||!Number.isFinite(value)))throw new RangeError("Expected finite scalar");
    return [canonicalJson(value),typeof value==="number"&&value===0?0:value] as const;
  }).sort(([a],[b])=>a<b?-1:a>b?1:0);
  if(new Set(pairs.map(([key])=>key)).size!==pairs.length)throw new RangeError("Duplicate domain value");
  return Object.freeze(pairs.map(([,value])=>value));
}

/** @param domain - Candidate domain. @returns Immutable normalized domain. */
export function finiteDomain(domain:FiniteDomain):FiniteDomain {
  parseLocalId(domain.id,"/domain/id");
  return Object.freeze({id:domain.id,values:orderedValues(domain.values),complete:domain.complete});
}

/** @param id - Stable variable ID. @returns Complete boolean domain. */
export function booleanDomain(id:string):FiniteDomain {return finiteDomain({id,values:[false,true],complete:true});}

/** @param id - Stable variable ID. @param min - Inclusive bound. @param max - Inclusive bound. @param maxValues - Trusted enumeration cap. @returns Complete bounded integer domain. */
export function integerDomain(id:string,min:number,max:number,maxValues=10000):FiniteDomain {
  const count=max-min+1;
  if(!Number.isSafeInteger(min)||!Number.isSafeInteger(max)||!Number.isSafeInteger(maxValues)||maxValues<1||!Number.isSafeInteger(count)||count<0||count>maxValues)throw new RangeError("Invalid or oversized integer domain");
  return finiteDomain({id,values:Array.from({length:count},(_,i)=>min+i),complete:true});
}
