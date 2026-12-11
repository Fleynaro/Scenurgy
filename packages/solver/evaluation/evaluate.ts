import { canonicalJson } from "@scenurgy/contracts";
import type { CollectionTerm,LocalId,Quantity,RequestShape,Term } from "@scenurgy/contracts";

/** A collection carries closure independently from the currently known members. */
export interface Membership {
  readonly members:readonly string[];
  readonly complete:boolean;
}

/** Data supported by the first evaluator. Entity identities are strings in typed entity domains. */
export type SemanticValue=string|number|boolean|Quantity|RequestShape|Membership|{readonly metric:string;readonly tolerance:Quantity};

/** Explicit absence is an established fact; unknown means evidence is missing. */
export type EvidenceValue =
  | {readonly kind:"known";readonly value:SemanticValue}
  | {readonly kind:"absent"}
  | {readonly kind:"unknown";readonly reason:string};

/** Trusted operation evaluator. Metadata registers its signature; this adapter supplies the semantics. */
export type OperationEvaluator=(args:readonly EvidenceValue[])=>EvidenceValue;

/** Host-owned read environment, scoped to one immutable attempt. */
export interface EvaluationEnvironment {
  readonly roles:Readonly<Record<string,string>>;
  readonly shapes:Readonly<Record<string,RequestShape>>;
  /** @param entity - Bound identity. @param path - Canonical property path. @returns Committed/provisional evidence. */
  read(entity:string,path:readonly string[]):EvidenceValue;
  /** @param owner - Bound owner. @param via - Canonical direct relation. @param type - Member type. @returns Scoped membership evidence. */
  members(owner:string,via:string,type:string):Membership;
}

/** Read a complete directed relation for one provisional branch. Unbound operands stay unknown.
 * @param resolve - Map a role or alternative-specific candidate key to the provisional owner identity.
 * @param contains - Exact membership on known endpoints. @returns A guard or root evaluator. */
export function directRelation<Key extends string>(
  resolve: (id: string) => Key | undefined,
  contains: (from: Key, to: Key) => boolean,
): OperationEvaluator {
  return ([from, to]) => {
    const owner = from?.kind === "known" && typeof from.value === "string" ? resolve(from.value) : undefined;
    const member = to?.kind === "known" && typeof to.value === "string" ? resolve(to.value) : undefined;
    return owner === undefined || member === undefined ? unknown("UnboundRelationEndpoint") : known(contains(owner, member));
  };
}

/** @param value - Known semantic value. @returns Positive evidence value. */
export function known(value:SemanticValue):EvidenceValue {return {kind:"known",value};}
/** @param reason - Stable unresolved classification. @returns Unknown evidence value. */
export function unknown(reason:string):EvidenceValue {return {kind:"unknown",reason};}

/** @param value - Typed predicate evidence. @returns Truth or undefined for undecidable/non-boolean evidence. */
function truth(value:EvidenceValue):boolean|undefined {
  return value.kind==="known"&&typeof value.value==="boolean"?value.value:undefined;
}

/** @param args - Evaluated arguments. @returns Typed equality, not an assumption of absence. */
export function equality(args:readonly EvidenceValue[]):EvidenceValue {
  const [a,b]=args;
  if(args.length!==2||a===undefined||b===undefined||a.kind==="unknown"||b.kind==="unknown")return unknown("EqualityUnknown");
  if(a.kind==="absent"||b.kind==="absent")return known(a.kind===b.kind);
  return known(canonicalJson(a.value)===canonicalJson(b.value));
}

/** @param args - Predicate arguments. @returns Three-valued conjunction. */
export function conjunction(args:readonly EvidenceValue[]):EvidenceValue {
  let undecided=false;
  for(const arg of args){const v=truth(arg);if(v===false)return known(false);if(v===undefined)undecided=true;}
  return undecided?unknown("PredicateUnknown"):known(true);
}

/** @param args - Predicate arguments. @returns Three-valued disjunction. */
export function disjunction(args:readonly EvidenceValue[]):EvidenceValue {
  let undecided=false;
  for(const arg of args){const v=truth(arg);if(v===true)return known(true);if(v===undefined)undecided=true;}
  return undecided?unknown("PredicateUnknown"):known(false);
}

/** @param args - One predicate. @returns Three-valued negation. */
export function negation(args:readonly EvidenceValue[]):EvidenceValue {
  const v=args.length===1&&args[0]!==undefined?truth(args[0]):undefined;
  return v===undefined?unknown("PredicateUnknown"):known(!v);
}

/** Admission supplies this discriminator only from a pinned boolean signature. */
const booleanOperations = { and: conjunction, or: disjunction, not: negation };

/** @param args - Two typed operands. @returns Logical complement of equality, preserving unknown evidence. */
export function distinct(args: readonly EvidenceValue[]): EvidenceValue {
  const comparison = equality(args);
  return comparison.kind === "known" && typeof comparison.value === "boolean"
    ? known(!comparison.value)
    : comparison;
}

/** @param args - One collection operand. @returns Exact count only when membership is closed. */
export function count(args:readonly EvidenceValue[]):EvidenceValue {
  const arg=args[0];
  if(args.length!==1||arg?.kind!=="known"||typeof arg.value!=="object"||!("members" in arg.value)||!arg.value.complete)return unknown("IncompleteCollection");
  return known(new Set(arg.value.members).size);
}

/**
 * Evaluate normalized expression IR through registered semantic adapters.
 * No director source code is executed. Lexical quantifiers are evaluated
 * against explicit membership evidence; incomplete collections can prove
 * an existential witness or universal counterexample, never their converse.
 */
export class ExpressionEvaluator {
  private readonly operations:ReadonlyMap<string,OperationEvaluator>;
  private remaining:number;

  /** @param operations - Trusted registered semantic implementations. @param maxWork - Shared term/member evaluation budget. */
  public constructor(operations:ReadonlyMap<string,OperationEvaluator>,maxWork=100000) {
    if(!Number.isSafeInteger(maxWork)||maxWork<1)throw new RangeError("Invalid evaluation budget");
    this.operations=new Map(operations);
    this.remaining=maxWork;
  }

  /** @param term - Normalized IR. @param env - Scoped read adapter. @returns Evidence, not a committed event. */
  public evaluate(term:Term,env:EvaluationEnvironment):EvidenceValue {return this.visit(term,env,new Map());}

  /**
   * Evaluate a grounded rule guard/effect in its existing lexical scope.
   * Nested quantifiers extend that scope without mutating the caller's map.
   * @param term - Normalized expression. @param env - Scoped read adapter.
   * @param bindings - Rule match bindings. @returns Explicit evidence.
   */
  public evaluateBound(term:Term,env:EvaluationEnvironment,bindings:ReadonlyMap<string,string>):EvidenceValue {
    return this.visit(term,env,new Map(bindings));
  }

  /** @param id - Local role or binder. @param kind - Reference kind. @param env - Read adapter. @param bindings - Lexical scope. @returns Bound entity or undefined. */
  private reference(id:LocalId,kind:"role"|"variable",env:EvaluationEnvironment,bindings:ReadonlyMap<string,string>):string|undefined {
    return kind==="variable"?bindings.get(id):Object.hasOwn(env.roles,id)?env.roles[id]:undefined;
  }

  /** @param term - Collection expression. @param env - Read adapter. @param bindings - Lexical scope. @returns Unique known membership or undefined. */
  private membership(term:CollectionTerm,env:EvaluationEnvironment,bindings:ReadonlyMap<string,string>):Membership|undefined {
    const owner=this.reference(term.owner,term.ownerKind,env,bindings);
    if(owner===undefined)return undefined;
    const result=env.members(owner,term.via,term.type);
    // Charge enumeration before allocating/sorting a potentially large list.
    if(result.members.length>this.remaining){this.remaining=0;return undefined;}
    this.remaining-=result.members.length;
    return {members:[...new Set(result.members)].sort(),complete:result.complete};
  }

  /** @param term - Normalized expression. @param env - Read adapter. @param bindings - Lexical scope. @returns Evidence. */
  private visit(term:Term,env:EvaluationEnvironment,bindings:ReadonlyMap<string,string>):EvidenceValue {
    if(this.remaining<=0)return unknown("EvaluationBudget");
    this.remaining--;
    switch(term.kind){
      case "literal":case "quantity":return known(term.value);
      case "metric":return known({metric:term.metric,tolerance:term.tolerance});
      case "shape":{
        const shape=Object.hasOwn(env.shapes,term.shape)?env.shapes[term.shape]:undefined;
        return shape===undefined?unknown("UnknownShape"):known(shape);
      }
      case "role":case "variable":{
        const entity=term.kind==="role"?this.reference(term.ref,"role",env,bindings):this.reference(term.binding,"variable",env,bindings);
        if(entity===undefined)return unknown("UnboundReference");
        return term.path.length===0?known(entity):env.read(entity,term.path);
      }
      case "collection":{
        const collection=this.membership(term,env,bindings);
        return collection===undefined?unknown("UnknownCollection"):known(collection);
      }
      case "call":{
        const operation=term.connective === undefined ? this.operations.get(term.op) : booleanOperations[term.connective];
        if(operation===undefined)return unknown("UnsupportedOperation:"+term.op);
        const args=term.args.map(arg=>this.visit(arg,env,bindings));
        return operation(args);
      }
      case "quantifier":{
        const collection=this.membership(term.collection,env,bindings);
        if(collection===undefined)return unknown("UnknownCollection");
        let undecided=!collection.complete;
        for(const entity of collection.members){
          if(this.remaining<=0)return unknown("EvaluationBudget");
          const local=new Map(bindings);
          local.set(term.binding,entity);
          const v=truth(this.visit(term.predicate,env,local));
          if(term.mode==="forall"&&v===false)return known(false);
          if(term.mode==="exists"&&v===true)return known(true);
          if(v===undefined)undecided=true;
        }
        return undecided?unknown("IncompleteQuantifier"):known(term.mode==="forall");
      }
    }
  }
}
