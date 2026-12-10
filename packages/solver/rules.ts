import { canonicalJson } from "@scenurgy/contracts";
import type { Constraint,LocalRule } from "@scenurgy/contracts";
import type { EvaluationEnvironment,ExpressionEvaluator } from "./evaluate";

/** One branch-local support, not an asserted World fact or a verified predicate. */
export interface RuleSupport {
  readonly key:string;
  readonly rule:string;
  readonly effect:string;
  readonly bindings:Readonly<Record<string,string>>;
  readonly assumptions:readonly string[];
  readonly constraint:Constraint;
}

/** Unknown matches and guards retain an explicit conditional obligation. */
export interface PendingRule {
  readonly rule:string;
  readonly member?:string;
  readonly reason:"IncompleteMembership"|"UnknownGuard"|"UnknownMembership";
}

export interface RuleExpansionLimits {
  readonly maxRules:number;
  readonly maxMatches:number;
  readonly maxEffects:number;
}

export type RuleExpansion =
  | {readonly kind:"Expanded";readonly supports:readonly RuleSupport[];readonly pending:readonly PendingRule[];readonly matches:number}
  | {readonly kind:"Unresolved";readonly reason:"RuleBudget";readonly matches:number};

/**
 * Ground request-local rules against the same typed expression evaluator and
 * membership evidence used by ordinary predicates. Unknown guards remain
 * conditional; false guards contribute nothing. This is a fresh bounded
 * rebuild for a fixed branch, not mutable global rule state. Stable support
 * identity includes the effect, lexical match and active assumptions, so
 * retracting one branch cannot erase independent supports.
 *
 * The caller supplies immutable admitted rules and a fixed read environment.
 * No rule may invoke a provider, create a World entity, or promote a default
 * to a hard requirement here. Recursive fresh creation and catalog-rule
 * strata are not implemented by this first grounder.
 * @param rules - Admitted local rule IR.
 * @param env - Fixed provisional/committed read environment.
 * @param evaluator - Shared bounded expression evaluator.
 * @param assumptions - Active branch-local decision keys.
 * @param limits - Grounding work and output bounds.
 * @returns Complete expansion of known matches plus pending obligations, or a classified budget stop.
 */
export function expandLocalRules(rules:readonly LocalRule[],env:EvaluationEnvironment,evaluator:ExpressionEvaluator,
  assumptions:readonly string[]=[],limits:RuleExpansionLimits={maxRules:1000,maxMatches:10000,maxEffects:20000}):RuleExpansion {
  for(const n of Object.values(limits))if(!Number.isSafeInteger(n)||n<1)throw new RangeError("Invalid rule budget");
  if(rules.length>limits.maxRules||assumptions.length>128)return {kind:"Unresolved",reason:"RuleBudget",matches:0};
  const active=Object.freeze([...new Set(assumptions)].sort());
  const ordered=[...rules].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
  if(new Set(ordered.map(r=>r.id)).size!==ordered.length)throw new RangeError("Duplicate rule identity");
  const supports:RuleSupport[]=[];
  const pending:PendingRule[]=[];
  let matches=0;
  for(const rule of ordered){
    const value=evaluator.evaluate(rule.collection,env);
    if(value.kind!=="known"||typeof value.value!=="object"||!("members" in value.value)){
      pending.push(Object.freeze({rule:rule.id,reason:"UnknownMembership"}));
      continue;
    }
    const collection=value.value;
    if(!collection.complete)pending.push(Object.freeze({rule:rule.id,reason:"IncompleteMembership"}));
    if(collection.members.length>limits.maxMatches-matches)return {kind:"Unresolved",reason:"RuleBudget",matches};
    const effects=[...rule.derive].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
    if(new Set(effects.map(e=>e.id)).size!==effects.length)throw new RangeError("Duplicate rule effect");
    for(const member of collection.members){
      matches++;
      const lexical=new Map<string,string>([[rule.binding,member]]);
      if(rule.guard!==undefined){
        const guard=evaluator.evaluateBound(rule.guard,env,lexical);
        if(guard.kind!=="known"||typeof guard.value!=="boolean"){
          pending.push(Object.freeze({rule:rule.id,member,reason:"UnknownGuard"}));
          continue;
        }
        if(!guard.value)continue;
      }
      if(effects.length>limits.maxEffects-supports.length)return {kind:"Unresolved",reason:"RuleBudget",matches};
      const bindings=Object.freeze({[rule.binding]:member});
      for(const constraint of effects){
        // Distinct source/effect matches remain independently retractable.
        // Logical preference dedup is a later objective operation, not
        // destructive merging of the support ledger.
        const key=canonicalJson([rule.id,constraint.id,bindings,active]);
        supports.push(Object.freeze({key,rule:rule.id,effect:constraint.id,bindings,assumptions:active,constraint}));
      }
    }
  }
  return Object.freeze({kind:"Expanded",supports:Object.freeze(supports),pending:Object.freeze(pending),matches});
}
