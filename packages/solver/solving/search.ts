import { parseLocalId } from "@scenurgy/contracts";
import { propagateFinite } from "./propagate";
import { CommonDefaultFailures } from "../rules/predicate-default";
import type { DefaultDefeat } from "../rules/predicate-default";
import type { DomainRelation } from "./propagate";
import { finiteDomain } from "../evaluation/domain";
import type { Assignment,FiniteDomain,Scalar } from "../evaluation/domain";
import { CandidateRanking } from "./candidate-ranking";
import type { ObjectiveScore,PreferenceMeasurement } from "./objective";

/** Only sound refutations exclude a branch. Unsupported or budgeted checks remain unresolved. */
export type Check =
  | {
      readonly kind:"satisfied";
      /** Existing single-failure shorthand for a complete leaf. */ readonly defaultFailure?:DefaultDefeat;
      /** All proved-false groundings on this fully checked candidate. Mutually exclusive with the shorthand. */
      readonly defaultFailures?:readonly DefaultDefeat[];
    }
  | {readonly kind:"refuted";readonly reason:string;readonly source?:string}
  | {readonly kind:"unknown";readonly reason:string};

/** Trusted registered evaluator: dependencies declare the complete read set. */
export interface FiniteConstraint {
  readonly id:string;
  readonly reads:readonly string[];
  readonly check:(assignment:Assignment)=>Check;
}

export interface SearchLimits {
  readonly maxNodes:number;
  readonly maxChecks:number;
  readonly maxVariables:number;
  readonly maxValues:number;
  readonly maxConstraints:number;
}
/** Optional sound binary propagation shared by every branch of one search. */
export interface SearchPropagation {
  readonly relations:readonly DomainRelation[];
  readonly maxVisits:number;
}

/** Trusted score adapter for a complete hard-feasible assignment. */
export type SearchObjective=(assignment:Assignment)=>readonly PreferenceMeasurement[];

/**
 * @param assignment - Verified finite assignment with a complete comparable score.
 * @returns Stable ascending rank key with a deterministic fallback on collisions.
 */
export type SearchTieKey=(assignment:Assignment)=>string;

/** Exhaustive refers only to this bounded, complete logical model and score policy. */
export interface SearchRanking {
  readonly kind:"Exhaustive"|"BestFound";
  readonly score:ObjectiveScore;
  readonly reasons:readonly string[];
}

export interface SearchStats {readonly nodes:number;readonly checks:number;readonly propagationVisits:number}
export type SearchResult =
  | {readonly kind:"Running";readonly stats:SearchStats}
  | {readonly kind:"Witness";readonly assignment:Assignment;readonly stats:SearchStats;readonly ranking?:SearchRanking;readonly defaultDefeat?:DefaultDefeat}
  | {readonly kind:"Refuted";readonly constraints:readonly string[];readonly stats:SearchStats}
  | {readonly kind:"Unresolved";readonly reasons:readonly string[];readonly stats:SearchStats}
  | {readonly kind:"Cancelled";readonly stats:SearchStats};

interface Frame {
  readonly assignment:Assignment;
  readonly depth:number;
  readonly newest?:string;
  next:number;
  checked:boolean;
  /** Unknown checks inherited from ancestors; discarded if this branch is refuted. */
  unknown:readonly {readonly id:string;readonly reason:string}[];
  /** Exact false retractable predicates at a complete leaf; none refute mandatory feasibility. */
  defaultFailures?:readonly DefaultDefeat[];
  choice?:FiniteDomain;
}

/**
 * Resumable deterministic finite feasibility search. Uses a bounded explicit
 * DFS stack (no recursion and no Cartesian-product allocation), dynamic
 * smallest-remaining-domain ordering, and checks only predicates whose complete
 * declared dependencies are bound. No asynchronous evaluator runs inside
 * a slice: future specialist scheduling must suspend/resume outside it.
 *
 * A complete finite refutation is returned only if all explored branches
 * are soundly refuted and no domain truncation or unknown check remains.
 */
export class FiniteSearch {
  private readonly domains:readonly FiniteDomain[];
  private readonly constraints:readonly FiniteConstraint[];
  private readonly limits:SearchLimits;
  private readonly stack:Frame[]=[];
  private readonly reasons=new Set<string>();
  /** Bound the retained diagnostic causes even when trusted checks vary by branch. */
  private readonly unknownCauses=new Set<string>();
  private readonly proofs=new Set<string>();
  private readonly propagation:SearchPropagation|undefined;
  /** Separate incumbents ensure soft preferences cannot defeat an active assumption. */
  private readonly preferred: CandidateRanking;
  private readonly fallbacks: CandidateRanking;
  /** Shrinking identity intersection; no unbounded archive of rejected assignments. */
  private readonly failures = new CommonDefaultFailures();
  /** Only complete role coverage and decided hard evidence can prove default defeat. */
  private feasibilityOpen = false;
  private propagationVisits=0;
  private nodes=0;
  private checks=0;
  private terminal:Exclude<SearchResult,{kind:"Running"}>|undefined;

  /**
   * @param domains - Immutable finite candidate domains from trusted solver adapters.
   * @param constraints - Trusted evaluators, never arbitrary director code.
   * @param limits - Shared cumulative work and input size budget.
   * @param propagation - Optional binary constraints and cumulative visit budget.
   * @param objective - Optional trusted complete-assignment preference measurement.
   * @param tieKey - Optional deterministic ranking among equal comparable scores.
   */
  public constructor(domains:readonly FiniteDomain[],constraints:readonly FiniteConstraint[],
    limits:SearchLimits={maxNodes:100000,maxChecks:500000,maxVariables:128,maxValues:100000,maxConstraints:1000},
    propagation?:SearchPropagation,private readonly objective?:SearchObjective,tieKey?:SearchTieKey) {
    this.preferred = new CandidateRanking(objective, tieKey);
    this.fallbacks = new CandidateRanking(objective, tieKey);
    for(const value of Object.values(limits))if(!Number.isSafeInteger(value)||value<1)throw new RangeError("Invalid finite search budget");
    this.limits=Object.freeze({...limits});
    // A valid command can exceed this installation's finite model envelope,
    // including checks introduced by trusted rules. Never evaluate a truncated
    // model or let one over-large request escape as a constructor exception.
    if (
      domains.length > limits.maxVariables ||
      constraints.length > limits.maxConstraints ||
      (propagation?.relations.length ?? 0) > limits.maxConstraints ||
      domains.reduce((n, d) => n + d.values.length, 0) > limits.maxValues
    ) {
      this.domains = [];
      this.constraints = [];
      this.unresolved("InputBudget");
      return;
    }
    this.domains=domains.map(finiteDomain).sort((a,b)=>a.values.length-b.values.length||(a.id<b.id?-1:a.id>b.id?1:0));
    const ids=new Set(this.domains.map(d=>d.id));
    if(ids.size!==domains.length)throw new RangeError("Duplicate variable");
    if(propagation!==undefined){
      if(!Number.isSafeInteger(propagation.maxVisits)||propagation.maxVisits<1)throw new RangeError("Invalid search propagation budget");
      const relations=propagation.relations.map(relation=>Object.freeze({...relation}));
      const relationIds=new Set<string>();
      for(const relation of relations){
        parseLocalId(relation.id,"/propagator/id");
        if(relationIds.has(relation.id)||!ids.has(relation.left)||!ids.has(relation.right))throw new RangeError("Invalid search propagation dependency");
        relationIds.add(relation.id);
      }
      this.propagation=Object.freeze({relations:Object.freeze(relations),maxVisits:propagation.maxVisits});
    }
    const constraintIds=new Set<string>();
    this.constraints=constraints.map(c=>{
      parseLocalId(c.id,"/constraint/id");
      if(constraintIds.has(c.id)||new Set(c.reads).size!==c.reads.length||c.reads.some(id=>!ids.has(id)))throw new RangeError("Invalid constraint dependency");
      constraintIds.add(c.id);
      return Object.freeze({id:c.id,reads:Object.freeze([...c.reads]),check:c.check});
    }).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
    for(const domain of this.domains)if(!domain.complete)this.reasons.add("IncompleteDomain:"+domain.id);
    this.feasibilityOpen = this.reasons.size !== 0;
    // Explicit complete empty domain is a root contradiction regardless of
    // any unrelated incomplete domain. It cannot admit any assignment.
    const empty=this.domains.find(d=>d.complete&&d.values.length===0);
    if(empty!==undefined)this.terminal={kind:"Refuted",constraints:["EmptyDomain:"+empty.id],stats:this.stats()};
    else this.stack.push({assignment:Object.freeze({}),depth:0,next:0,checked:false,unknown:[]});
  }

  /** @returns Snapshot of cumulative work counters. */
  private stats():SearchStats {return Object.freeze({nodes:this.nodes,checks:this.checks,propagationVisits:this.propagationVisits});}

  /**
   * @param candidates - Chosen policy class. Fallbacks require an exhaustive feasibility proof.
   * @returns Immutable verified binding with its actual soft-ranking evidence and any grounded defeat.
   */
  private witness(candidates: CandidateRanking): SearchResult {
    const best = candidates.best;
    if (best === undefined) throw new Error("Missing finite witness");
    for (const reason of candidates.reasons) this.reasons.add(reason);
    const ranking: SearchRanking | undefined = best.score === undefined ? undefined : Object.freeze({
      kind: this.reasons.size === 0 ? "Exhaustive" : "BestFound",
      score: best.score,
      reasons: this.diagnosticReasons(),
    });
    this.terminal = Object.freeze({
      kind: "Witness", assignment: best.assignment, stats: this.stats(),
      ...(ranking === undefined ? {} : { ranking }),
      ...(best.failure === undefined ? {} : { defaultDefeat: best.failure }),
    });
    return this.terminal;
  }

  /** @param reason - Stable classification. @returns Terminal unresolved or a verified best-found witness. */
  private unresolved(reason:string):SearchResult {
    this.reasons.add(reason);
    if (this.failures.observed && this.preferred.best === undefined)
      this.reasons.add("DefaultDefeatUnproven");
    if (this.preferred.best !== undefined) return this.witness(this.preferred);
    this.terminal=Object.freeze({kind:"Unresolved",reasons:this.diagnosticReasons(),stats:this.stats()});
    return this.terminal;
  }

  /** @returns Stable public reasons with bounded details from surviving unknown branches. */
  private diagnosticReasons():readonly string[] {
    return Object.freeze([...this.reasons,...this.unknownCauses].sort());
  }

  /** @returns Terminal contradiction with the admitted support IDs collected during search. */
  private refuted():SearchResult {
    this.terminal=Object.freeze({kind:"Refuted",constraints:Object.freeze([...this.proofs].sort()),stats:this.stats()});
    return this.terminal;
  }

  /**
   * Evaluate a newly reached node. Each predicate runs when its last dependency
   * becomes bound; ancestors' satisfied checks need not be repeated. Unknown
   * checks carry forward but never prune an otherwise feasible branch.
   * @param frame - Current DFS frame.
   * @param signal - Live attempt signal, if enabled.
   * @returns Explicit node inspection result.
   */
  private inspect(frame:Frame,signal:AbortSignal|undefined):"refuted"|"checked"|"budget"|"cancelled" {
    const newest=frame.newest;
    for(const c of this.constraints) {
      if(!c.reads.every(id=>Object.hasOwn(frame.assignment,id)))continue;
      if(newest===undefined?c.reads.length!==0:!c.reads.includes(newest))continue;
      if(this.checks>=this.limits.maxChecks)return "budget";
      this.checks++;
      const verdict=c.check(frame.assignment);
      // A trusted check can cancel synchronously. Do not consume more checks
      // or turn the returned evidence into a terminal result after that point.
      if(this.isCancelled(signal))return "cancelled";
      if (verdict.kind === "satisfied" && (verdict.defaultFailure !== undefined || verdict.defaultFailures !== undefined)) {
        // All failures must refer to this complete assignment. Multiple independent
        // policy adapters still require an explicit composition contract.
        const failures = verdict.defaultFailures ?? (verdict.defaultFailure === undefined ? [] : [verdict.defaultFailure]);
        if (failures.length === 0 || (verdict.defaultFailures !== undefined && verdict.defaultFailure !== undefined) ||
            frame.depth !== this.domains.length || frame.defaultFailures !== undefined)
          throw new RangeError("Ambiguous finite default assumption");
        frame.defaultFailures = failures;
      }
      if(verdict.kind==="refuted"){this.proofs.add(verdict.source??c.id);return "refuted";}
      if(verdict.kind==="unknown"){frame.unknown=[...frame.unknown,{id:c.id,reason:verdict.reason}];}
    }
    return "checked";
  }

  /**
   * Discard an active continuation and its provisional candidates. Previously
   * completed results stay stable for callers that have already read them.
   * @returns Cancelled, or the terminal result if the attempt already ended.
   */
  public cancel():Exclude<SearchResult,{kind:"Running"}> {
    if(this.terminal!==undefined&&this.terminal.kind!=="Cancelled")return this.terminal;
    this.stack.length=0;
    this.preferred.clear();
    this.fallbacks.clear();
    this.failures.clear();
    this.reasons.clear();
    this.unknownCauses.clear();
    this.proofs.clear();
    this.terminal??=Object.freeze({kind:"Cancelled",stats:this.stats()});
    return this.terminal;
  }

  /**
   * A trusted callback can abort the signal or directly cancel this search.
   * Read both after returning from the callback before publishing its result.
   * @param signal - Attempt signal shared with trusted callbacks, if enabled.
   * @returns Whether cancellation was requested.
   */
  private isCancelled(signal:AbortSignal|undefined):boolean {
    return this.terminal?.kind==="Cancelled"||signal?.aborted===true;
  }

  /**
   * Rebuild from the immutable roots and this branch's decisions. Restrict
   * chosen values to complete singletons; do not make unchosen sampled
   * domains complete. All siblings therefore start without abandoned cuts.
   * @param frame - Current branch. @returns Narrowed domains or classified stop.
   */
  private narrow(frame:Frame):readonly FiniteDomain[]|"refuted"|"budget" {
    const propagation=this.propagation;
    if(propagation===undefined||propagation.relations.length===0)return this.domains;
    const remaining=propagation.maxVisits-this.propagationVisits;
    if(remaining<=0)return "budget";
    const roots=this.domains.map(d=>{
      const value=Object.hasOwn(frame.assignment,d.id)?frame.assignment[d.id]:undefined;
      return value===undefined?d:{id:d.id,values:[value],complete:true};
    });
    const result=propagateFinite(roots,propagation.relations,remaining);
    this.propagationVisits+=result.visits;
    if(result.kind==="Unresolved")return "budget";
    if(result.kind==="Refuted"){
      for(const id of result.constraints)this.proofs.add(id);
      return "refuted";
    }
    return result.domains;
  }

  /**
   * Run at most the specified stack transitions, retaining continuation.
   * Total node/check budgets are shared across every branch and every slice.
   * @param transitions - Trusted positive per-slice transition budget.
   * @param signal - Optional attempt signal observed at transition and trusted callback boundaries.
   * @returns Running, verified finite witness, complete refutation, unresolved or cancelled.
   */
  public step(transitions=128,signal?:AbortSignal):SearchResult {
    if(!Number.isSafeInteger(transitions)||transitions<1)throw new RangeError("Invalid slice size");
    if(this.terminal!==undefined)return this.terminal;
    for(let work=0;work<transitions;work++) {
      if(this.isCancelled(signal))return this.cancel();
      const frame=this.stack.at(-1);
      if(frame===undefined){
        if (this.preferred.best !== undefined) return this.witness(this.preferred);
        if (this.failures.observed) {
          if (this.feasibilityOpen) return this.unresolved("DefaultDefeatUnproven");
          if (!this.failures.proves(this.fallbacks.best?.failure)) return this.unresolved("InteractingDefaultAssumptions");
          return this.witness(this.fallbacks);
        }
        if(this.reasons.size!==0)return this.unresolved("SearchIncomplete");
        return this.refuted();
      }
      if(!frame.checked){
        if(this.nodes>=this.limits.maxNodes)return this.unresolved("NodeBudget");
        this.nodes++;
        frame.checked=true;
        const narrowed=this.narrow(frame);
        if(narrowed==="budget")return this.unresolved("PropagationBudget");
        if(narrowed==="refuted"){
          // A proof from the original domains covers every root choice. An
          // incomplete unrelated enumeration cannot reopen that contradiction.
          if(frame.depth===0)return this.refuted();
          this.stack.pop();continue;
        }
        const inspected=this.inspect(frame,signal);
        if(inspected==="cancelled")return this.cancel();
        if(inspected==="refuted"){
          // At the root only predicates with no variable dependencies run.
          if(frame.depth===0)return this.refuted();
          this.stack.pop();continue;
        }
        if(inspected==="budget")return this.unresolved("CheckBudget");
        if(frame.depth===this.domains.length){
          if(frame.unknown.length===0){
            if (frame.defaultFailures !== undefined) {
              // No mandatory check is unknown at this leaf. Retain a reversible
              // fallback, and keep searching for a witness with every default intact.
              if (this.preferred.best === undefined) {
                const isolated = this.failures.record(frame.defaultFailures);
                if (isolated !== undefined) this.fallbacks.consider(frame.assignment, isolated);
              }
              if (this.isCancelled(signal)) return this.cancel();
              this.stack.pop();
              continue;
            }
            if(this.objective!==undefined){
              this.preferred.consider(frame.assignment);
              // A callback may have cancelled during scoring. Terminate even
              // if this measurement used the final transition of the slice.
              if(this.isCancelled(signal))return this.cancel();
              this.stack.pop();continue;
            }
            this.terminal=Object.freeze({kind:"Witness",assignment:frame.assignment,stats:this.stats()});
            return this.terminal;
          }
          this.feasibilityOpen = true;
          for(const {id,reason} of frame.unknown){
            this.reasons.add("UnknownCheck:"+id);
            // Keep detailed causes for diagnosis without retaining one entry
            // per attempted branch or copying arbitrarily large messages.
            if(this.unknownCauses.size<32&&reason.length<=96)this.unknownCauses.add("CheckReason:"+reason);
          }
          this.stack.pop();continue;
        }
        // Choose the smallest current domain, not its original cardinality.
        // Canonical ID breaks ties independently of registration order.
        const candidates=narrowed.filter(d=>!Object.hasOwn(frame.assignment,d.id));
        candidates.sort((a,b)=>a.values.length-b.values.length||(a.id<b.id?-1:a.id>b.id?1:0));
        const choice=candidates[0];
        if(choice===undefined)throw new Error("Missing unbound variable");
        frame.choice=choice;
      }
      const domain=frame.choice;
      if(domain===undefined)throw new Error("Invalid search frame");
      const value:Scalar|undefined=domain.values[frame.next++];
      if(value===undefined){this.stack.pop();continue;}
      const assignment=Object.freeze({...frame.assignment,[domain.id]:value});
      this.stack.push({assignment,depth:frame.depth+1,newest:domain.id,next:0,checked:false,unknown:frame.unknown});
    }
    return {kind:"Running",stats:this.stats()};
  }
}
