import { parseLocalId } from "@scenurgy/contracts";
import { finiteDomain } from "./domain";
import type { Assignment,FiniteDomain,Scalar } from "./domain";

/** Only sound refutations exclude a branch. Unsupported or budgeted checks remain unresolved. */
export type Check = {readonly kind:"satisfied"}|{readonly kind:"refuted";readonly reason:string}|{readonly kind:"unknown";readonly reason:string};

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
export interface SearchStats {readonly nodes:number;readonly checks:number}
export type SearchResult =
  | {readonly kind:"Running";readonly stats:SearchStats}
  | {readonly kind:"Witness";readonly assignment:Assignment;readonly stats:SearchStats}
  | {readonly kind:"Refuted";readonly constraints:readonly string[];readonly stats:SearchStats}
  | {readonly kind:"Unresolved";readonly reasons:readonly string[];readonly stats:SearchStats};

interface Frame {readonly assignment:Assignment;readonly depth:number;next:number;checked:boolean;unknown:readonly string[]}

/**
 * Resumable deterministic finite feasibility search. Uses a bounded explicit
 * DFS stack (no recursion and no Cartesian-product allocation), static
 * smallest-domain-first ordering, and checks only predicates whose complete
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
  private readonly proofs=new Set<string>();
  private nodes=0;
  private checks=0;
  private terminal:Exclude<SearchResult,{kind:"Running"}>|undefined;

  /**
   * @param domains - Immutable finite candidate domains from trusted solver adapters.
   * @param constraints - Trusted evaluators, never arbitrary director code.
   * @param limits - Shared cumulative work and input size budget.
   */
  public constructor(domains:readonly FiniteDomain[],constraints:readonly FiniteConstraint[],
    limits:SearchLimits={maxNodes:100000,maxChecks:500000,maxVariables:128,maxValues:100000,maxConstraints:1000}) {
    for(const value of Object.values(limits))if(!Number.isSafeInteger(value)||value<1)throw new RangeError("Invalid finite search budget");
    if(domains.length>limits.maxVariables||constraints.length>limits.maxConstraints||domains.reduce((n,d)=>n+d.values.length,0)>limits.maxValues)throw new RangeError("Finite search input budget exceeded");
    this.limits=Object.freeze({...limits});
    this.domains=domains.map(finiteDomain).sort((a,b)=>a.values.length-b.values.length||(a.id<b.id?-1:a.id>b.id?1:0));
    const ids=new Set(this.domains.map(d=>d.id));
    if(ids.size!==domains.length)throw new RangeError("Duplicate variable");
    const constraintIds=new Set<string>();
    this.constraints=constraints.map(c=>{
      parseLocalId(c.id,"/constraint/id");
      if(constraintIds.has(c.id)||new Set(c.reads).size!==c.reads.length||c.reads.some(id=>!ids.has(id)))throw new RangeError("Invalid constraint dependency");
      constraintIds.add(c.id);
      return Object.freeze({id:c.id,reads:Object.freeze([...c.reads]),check:c.check});
    }).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
    for(const domain of this.domains)if(!domain.complete)this.reasons.add("IncompleteDomain:"+domain.id);
    // Explicit complete empty domain is a root contradiction regardless of
    // any unrelated incomplete domain. It cannot admit any assignment.
    const empty=this.domains.find(d=>d.complete&&d.values.length===0);
    if(empty!==undefined)this.terminal={kind:"Refuted",constraints:["EmptyDomain:"+empty.id],stats:this.stats()};
    else this.stack.push({assignment:Object.freeze({}),depth:0,next:0,checked:false,unknown:[]});
  }

  /** @returns Snapshot of cumulative work counters. */
  private stats():SearchStats {return Object.freeze({nodes:this.nodes,checks:this.checks});}

  /** @param reason - Stable classification. @returns Terminal unresolved result. */
  private unresolved(reason:string):SearchResult {
    this.reasons.add(reason);
    this.terminal=Object.freeze({kind:"Unresolved",reasons:Object.freeze([...this.reasons].sort()),stats:this.stats()});
    return this.terminal;
  }

  /**
   * Evaluate a newly reached node. Each predicate runs when its last dependency
   * becomes bound; ancestors' satisfied checks need not be repeated. Unknown
   * checks carry forward but never prune an otherwise feasible branch.
   * @param frame - Current DFS frame. @returns Explicit node inspection result.
   */
  private inspect(frame:Frame):"refuted"|"checked"|"budget" {
    const newest=frame.depth===0?undefined:this.domains[frame.depth-1]?.id;
    for(const c of this.constraints) {
      if(!c.reads.every(id=>Object.hasOwn(frame.assignment,id)))continue;
      if(newest===undefined?c.reads.length!==0:!c.reads.includes(newest))continue;
      if(this.checks>=this.limits.maxChecks)return "budget";
      this.checks++;
      const verdict=c.check(frame.assignment);
      if(verdict.kind==="refuted"){this.proofs.add(c.id);return "refuted";}
      if(verdict.kind==="unknown"){frame.unknown=[...frame.unknown,c.id];}
    }
    return "checked";
  }

  /**
   * Run at most the specified stack transitions, retaining continuation.
   * Total node/check budgets are shared across every branch and every slice.
   * @param transitions - Trusted positive per-slice transition budget.
   * @returns Running, verified finite witness, complete refutation or unresolved.
   */
  public step(transitions=128):SearchResult {
    if(!Number.isSafeInteger(transitions)||transitions<1)throw new RangeError("Invalid slice size");
    if(this.terminal!==undefined)return this.terminal;
    for(let work=0;work<transitions;work++) {
      const frame=this.stack.at(-1);
      if(frame===undefined){
        if(this.reasons.size!==0)return this.unresolved("SearchIncomplete");
        this.terminal=Object.freeze({kind:"Refuted",constraints:Object.freeze([...this.proofs].sort()),stats:this.stats()});
        return this.terminal;
      }
      if(!frame.checked){
        if(this.nodes>=this.limits.maxNodes)return this.unresolved("NodeBudget");
        this.nodes++;
        frame.checked=true;
        const inspected=this.inspect(frame);
        if(inspected==="refuted"){this.stack.pop();continue;}
        if(inspected==="budget")return this.unresolved("CheckBudget");
        if(frame.depth===this.domains.length){
          if(frame.unknown.length===0){
            this.terminal=Object.freeze({kind:"Witness",assignment:frame.assignment,stats:this.stats()});
            return this.terminal;
          }
          for(const id of frame.unknown)this.reasons.add("UnknownCheck:"+id);
          this.stack.pop();continue;
        }
      }
      const domain=this.domains[frame.depth];
      if(domain===undefined)throw new Error("Invalid search frame");
      const value:Scalar|undefined=domain.values[frame.next++];
      if(value===undefined){this.stack.pop();continue;}
      const assignment=Object.freeze({...frame.assignment,[domain.id]:value});
      this.stack.push({assignment,depth:frame.depth+1,next:0,checked:false,unknown:frame.unknown});
    }
    return {kind:"Running",stats:this.stats()};
  }
}
