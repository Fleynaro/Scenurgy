import { expect,it } from "vitest";
import { booleanDomain,integerDomain,finiteDomain,FiniteSearch } from "@scenurgy/solver";
import type { Check,FiniteConstraint,SearchResult } from "@scenurgy/solver";

const yes={kind:"satisfied"} as const;
const no={kind:"refuted",reason:"Independent constraint"} as const;
const unknown={kind:"unknown",reason:"Incomplete evidence"} as const;
const finish=(search:FiniteSearch,slice=5):SearchResult=>{
  for(let i=0;i<100000;i++){const result=search.step(slice);if(result.kind!=="Running")return result;}
  throw new Error("Search failed to terminate");
};

it("matches independent exhaustive three-role assignment enumeration and is invariant to slice size and order",()=>{
  for(let size=1;size<=3;size++){
    const seats=Array.from({length:size},(_,i)=>i);
    const domains=["a","b","c"].map(id=>finiteDomain({id,values:seats,complete:true}));
    const distinct:FiniteConstraint={id:"distinct",reads:["a","b","c"],check:a=>new Set([a.a,a.b,a.c]).size===3?yes:no};
    const support:FiniteConstraint={id:"support",reads:["a","b"],check:a=>a.a!==a.b?yes:no};
    let count=0;
    for(const a of seats)for(const b of seats)for(const c of seats)if(a!==b&&a!==c&&b!==c)count++;
    const result=finish(new FiniteSearch(domains,[distinct,support]),1);
    expect(result.kind).toBe(count===0?"Refuted":"Witness");
    expect(finish(new FiniteSearch([...domains].reverse(),[support,distinct]),17)).toEqual(result);
  }
});

it("keeps incomplete enumeration, unknown checks and budget exhaustion distinct from refutation",()=>{
  const values=finiteDomain({id:"a",values:[1,2],complete:true});
  const check=(value:Check):FiniteConstraint=>({id:"check",reads:["a"],check:()=>value});
  expect(finish(new FiniteSearch([values],[check(no)])).kind).toBe("Refuted");
  expect(finish(new FiniteSearch([{...values,complete:false}],[check(no)]))).toMatchObject({kind:"Unresolved",reasons:["IncompleteDomain:a","SearchIncomplete"]});
  expect(finish(new FiniteSearch([values],[{id:"check",reads:["a"],check:a=>a.a===1?no:unknown}])).kind).toBe("Unresolved");
  expect(finish(new FiniteSearch([values],[{id:"check",reads:["a"],check:a=>a.a===1?unknown:yes}]))).toMatchObject({kind:"Witness",assignment:{a:2}});
  expect(finish(new FiniteSearch([values],[],{maxNodes:1,maxChecks:10,maxVariables:2,maxValues:2,maxConstraints:1}))).toMatchObject({kind:"Unresolved",reasons:["NodeBudget"]});
  expect(finish(new FiniteSearch([values],[check(no)],{maxNodes:10,maxChecks:1,maxVariables:2,maxValues:2,maxConstraints:1}))).toMatchObject({kind:"Unresolved",reasons:["CheckBudget"]});
});

it("does not turn an unknown check on a later refuted branch into a false unknown proof",()=>{
  const domains=[booleanDomain("a"),booleanDomain("b")];
  const result=finish(new FiniteSearch(domains,[
    {id:"first",reads:["a"],check:()=>unknown},
    {id:"second",reads:["a","b"],check:()=>no},
  ]));
  expect(result.kind).toBe("Refuted");
  expect(finish(new FiniteSearch([integerDomain("empty",2,1),{id:"a",values:[1],complete:false}],[])).kind).toBe("Refuted");
  // A predicate with no assignment dependencies refutes the root even if
  // enumeration of an unrelated variable is incomplete.
  expect(finish(new FiniteSearch([{id:"a",values:[1],complete:false}],[
    {id:"root",reads:[],check:()=>no},
  ]))).toMatchObject({kind:"Refuted",constraints:["root"],stats:{nodes:1}});
  expect(finish(new FiniteSearch([],[]))).toMatchObject({kind:"Witness",assignment:{}});
  expect(()=>integerDomain("wide",0,10000,10)).toThrow(RangeError);
  expect(()=>finiteDomain({id:"a",values:[0,-0],complete:true})).toThrow(RangeError);
  expect(()=>new FiniteSearch(domains,[{id:"bad",reads:["missing"],check:()=>yes}])).toThrow(RangeError);
});


it("rebuilds propagation from immutable roots on each branch and shares its cumulative budget",()=>{
  const domains=["a","b","c"].map(id=>integerDomain(id,1,3));
  const relations=[
    {id:"ab",kind:"equal",left:"a",right:"b"},
    {id:"bc",kind:"distinct",left:"b",right:"c"},
  ] as const;
  // Reject the first otherwise feasible branch. The sibling must not retain
  // singleton restrictions or exclusions caused by the rejected decision.
  const hard:FiniteConstraint={id:"later",reads:["a","c"],check:a=>a.a===2&&a.c===1?yes:no};
  const options={relations,maxVisits:1000};
  const result=finish(new FiniteSearch(domains,[hard],undefined,options),1);
  expect(result).toMatchObject({kind:"Witness",assignment:{a:2,b:2,c:1}});
  expect(result.stats.propagationVisits).toBeGreaterThan(0);
  expect(finish(new FiniteSearch([...domains].reverse(),[hard],undefined,{...options,relations:[...relations].reverse()}),19)).toEqual(result);
  expect(finish(new FiniteSearch(domains,[hard],undefined,{relations,maxVisits:1}))).toMatchObject({kind:"Unresolved",reasons:["PropagationBudget"]});
  expect(domains[0]?.values).toEqual([1,2,3]);
});

it("checks every small pinned assignment against an independent binary relation oracle",()=>{
  for(let a=0;a<3;a++)for(let b=0;b<3;b++)for(let c=0;c<3;c++){
    const domains=[{id:"a",values:[a],complete:true},{id:"b",values:[b],complete:true},{id:"c",values:[c],complete:true}];
    const result=finish(new FiniteSearch(domains,[],undefined,{maxVisits:100,relations:[
      {id:"ab",kind:"equal",left:"a",right:"b"},{id:"bc",kind:"distinct",left:"b",right:"c"},
    ]}));
    expect(result.kind).toBe(a===b&&b!==c?"Witness":"Refuted");
  }
  const incomplete=[{id:"a",values:[1],complete:true},{id:"b",values:[2],complete:false}];
  expect(finish(new FiniteSearch(incomplete,[],undefined,{maxVisits:100,relations:[{id:"ab",kind:"equal",left:"a",right:"b"}]})).kind).toBe("Unresolved");
});


it("ranks only hard-feasible candidates and distinguishes exhaustive from best-found evidence",()=>{
  const domains=[integerDomain("a",1,3)];
  const hard:FiniteConstraint={id:"hard",reads:["a"],check:a=>a.a===3?no:yes};
  const score=(a:Readonly<Record<string,string|number|boolean>>)=>[{id:"prefer",tier:0,weight:1,satisfaction:a.a===1?0:1}];
  const result=finish(new FiniteSearch(domains,[hard],undefined,undefined,score),1);
  expect(result).toMatchObject({kind:"Witness",assignment:{a:2},ranking:{kind:"Exhaustive",reasons:[],score:{tiers:[{score:1}]}}});
  expect(finish(new FiniteSearch(domains,[hard],undefined,undefined,score),23)).toEqual(result);
  const limited=finish(new FiniteSearch(domains,[hard],{maxNodes:2,maxChecks:10,maxVariables:2,maxValues:10,maxConstraints:2},undefined,score));
  expect(limited).toMatchObject({kind:"Witness",assignment:{a:1},ranking:{kind:"BestFound",reasons:["NodeBudget"]}});
  const truncated=finish(new FiniteSearch([{id:"a",values:[1,2],complete:false}],[hard],undefined,undefined,score));
  expect(truncated).toMatchObject({kind:"Witness",assignment:{a:2},ranking:{kind:"BestFound",reasons:["IncompleteDomain:a"]}});
  const missing=finish(new FiniteSearch(domains,[hard],undefined,undefined,a=>[{id:"prefer",tier:0,weight:1,...(a.a===2?{satisfaction:1}:{})}]));
  expect(missing).toMatchObject({kind:"Witness",assignment:{a:2},ranking:{kind:"BestFound",reasons:["IncomparableObjective","UnmeasuredPreference"]}});
  expect(finish(new FiniteSearch(domains,[{...hard,check:()=>no}],undefined,undefined,score))).toMatchObject({kind:"Refuted"});
});

it("uses the optional tie key only among equal comparable scores",()=>{
  const candidates=integerDomain("choice",1,3);
  const ranked=(assignment:Readonly<Record<string,string|number|boolean>>)=>[
    {id:"prefer",tier:0,weight:1,satisfaction:assignment.choice===1?0:1},
  ];
  // Candidate 1 would win by its key alone. Its weaker preference score
  // must disqualify it before the key chooses candidate 3 among the leaders.
  const key=(assignment:Readonly<Record<string,string|number|boolean>>):string=>{
    if(assignment.choice===1)throw new Error("An inferior score reached the tie key");
    return assignment.choice===3?"a":"b";
  };
  expect(finish(new FiniteSearch([candidates],[],undefined,undefined,ranked,key),1))
    .toMatchObject({kind:"Witness",assignment:{choice:3},ranking:{kind:"Exhaustive"}});
});

it("retires a yielded search and discards a provisionally scored witness on cancellation",()=>{
  const abort=new AbortController();
  const measured:string[]=[];
  const search=new FiniteSearch([booleanDomain("choice")],[],undefined,undefined,assignment=>{
    measured.push(String(assignment.choice));
    return [{id:"same",tier:0,weight:1,satisfaction:1}];
  });
  // Two transitions reach the first feasible leaf. The objective has seen
  // one witness, but the scheduler has received only a live continuation.
  const yielded=search.step(2,abort.signal);
  expect(yielded.kind).toBe("Running");
  expect(measured).toEqual(["false"]);
  abort.abort("retired generation attempt");
  const cancelled=search.step(1,abort.signal);
  expect(cancelled).toEqual({kind:"Cancelled",stats:yielded.stats});
  expect(search.step(128)).toBe(cancelled);
  expect(search.cancel()).toBe(cancelled);
  expect(measured).toEqual(["false"]);
});

it("observes cancellation inside trusted callbacks before accepting or scoring their evidence",()=>{
  const controller=new AbortController();
  const constraint:FiniteConstraint={id:"cancel",reads:[],check:()=>{
    controller.abort();
    return yes;
  }};
  // A root check can otherwise return a zero-variable witness in this exact
  // transition. The callback's abort must take precedence over that witness.
  expect(new FiniteSearch([], [constraint]).step(1,controller.signal))
    .toMatchObject({kind:"Cancelled",stats:{nodes:1,checks:1}});

  const search:FiniteSearch=new FiniteSearch([],[],undefined,undefined,()=>{
    search.cancel();
    return [{id:"same",tier:0,weight:1,satisfaction:1}];
  });
  expect(search.step(1)).toMatchObject({kind:"Cancelled"});
  expect(search.step(1)).toMatchObject({kind:"Cancelled"});

  // Once a result was emitted, cancellation of the scheduler handle is separate
  // from the checks that govern its later use at the World boundary.
  const complete=new FiniteSearch([],[]);
  const witness=complete.step(1);
  expect(witness.kind).toBe("Witness");
  expect(complete.cancel()).toBe(witness);
});

it("matches an independent exhaustive oracle for 128 finite default models, including open grants", () => {
  // Base-4 digits describe the three station offers independently: hard
  // conflict, customary pose verified, pose refuted, or evidence missing.
  const failure = { rule: "kit:usual", effect: "position", roles: {}, bindings: {} };
  for (let mask = 0; mask < 64; mask++) {
    const outcomes = [mask % 4, Math.floor(mask / 4) % 4, Math.floor(mask / 16)];
    for (const complete of [true, false]) {
      const domain = finiteDomain({ id: "station", values: [0, 1, 2], complete });
      const constraint: FiniteConstraint = {
        id: "posture",
        reads: ["station"],
        check: ({ station }) => {
          switch (typeof station === "number" ? outcomes[station] : undefined) {
            case 0:
              return no;
            case 1:
              return yes;
            case 2:
              return { kind: "satisfied", defaultFailure: failure };
            default:
              return unknown;
          }
        },
      };
      // An independent preference ranks larger station IDs ahead of smaller
      // ones *within* their policy class. It is never permission to skip default trials.
      const solver = new FiniteSearch(
        [domain],
        [constraint],
        undefined,
        undefined,
        ({ station }) => [
          {
            id: "preference",
            tier: 0,
            weight: 1,
            satisfaction: typeof station === "number" ? station / 2 : 0,
          },
        ],
      );
      const result = finish(solver, 1);
      const kept = outcomes.lastIndexOf(1);
      const fallback = outcomes.lastIndexOf(2);
      if (kept >= 0) {
        expect(result).toMatchObject({ kind: "Witness", assignment: { station: kept } });
        expect(result).not.toHaveProperty("defaultDefeat");
      } else if (!complete || outcomes.includes(3)) {
        expect(result.kind).toBe("Unresolved");
      } else if (fallback >= 0) {
        expect(result).toMatchObject({
          kind: "Witness",
          assignment: { station: fallback },
          defaultDefeat: failure,
        });
      } else {
        expect(result.kind).toBe("Refuted");
      }
    }
  }
});

it("discards retained default counterexamples at a node budget or cancellation barrier", () => {
  const probe: FiniteConstraint = {
    id: "usual",
    reads: ["station"],
    check: () => ({
      kind: "satisfied",
      defaultFailure: { rule: "kit:usual", effect: "position", roles: {}, bindings: {} },
    }),
  };
  const limits = { maxNodes: 2, maxChecks: 10, maxVariables: 1, maxConstraints: 1, maxValues: 2 };
  const domain = finiteDomain({ id: "station", values: [0, 1], complete: true });
  const exhausted = finish(new FiniteSearch([domain], [probe], limits));
  if (exhausted.kind !== "Unresolved")
    throw new Error("An unvisited offer could keep this default");
  expect(exhausted.reasons).toEqual(["DefaultDefeatUnproven", "NodeBudget"]);
  const cancelled = new FiniteSearch([domain], [probe], limits);
  // Exactly the root and first false-default leaf were visited, leaving a retained
  // fallback and an unchecked sibling when the host cancels this continuation.
  expect(cancelled.step(2)).toMatchObject({ kind: "Running", stats: { nodes: 2 } });
  expect(cancelled.cancel().kind).toBe("Cancelled");
  expect(cancelled.step(20).kind).toBe("Cancelled");
});

it("intersects exact grounded failures across all hard-feasible offers, retaining only isolated witnesses", () => {
  // Each of three bits identifies a *grounded* rule instance. Enumerate all
  // 8³ distributions over three assignments and compare with the direct mathematical
  // oracle: full success, or common singleton loss in a witness that keeps the rest.
  const failure = (index: number) => ({
    rule: "kit:usual",
    effect: "position",
    roles: { station: "unit:" + String(index) },
    bindings: { member: "seat:shared" },
  });
  for (let code = 0; code < 512; code++) {
    const masks = [code % 8, Math.floor(code / 8) % 8, Math.floor(code / 64)];
    const finite = new FiniteSearch(
      [finiteDomain({ id: "offer", values: [0, 1, 2], complete: true })],
      [
        {
          id: "trial",
          reads: ["offer"],
          check: ({ offer }) => {
            const mask = typeof offer === "number" ? masks[offer] : undefined;
            if (mask === undefined) throw new Error("Incomplete oracle assignment");
            const defaultFailures = [0, 1, 2].filter((i) => (mask & (1 << i)) !== 0).map(failure);
            return defaultFailures.length === 0
              ? { kind: "satisfied" }
              : { kind: "satisfied", defaultFailures };
          },
        },
      ],
    );
    const result = finish(finite, 1);
    if (masks.includes(0)) {
      expect(result.kind).toBe("Witness");
      expect(result).not.toHaveProperty("defaultDefeat");
      continue;
    }
    const common = masks.reduce((a, b) => a & b, 7);
    const isolated = [0, 1, 2].find((i) => common === 1 << i && masks.includes(1 << i));
    if (isolated === undefined) {
      if (result.kind !== "Unresolved") throw new Error("No individually forced repair exists");
      expect(result.reasons).toContain("InteractingDefaultAssumptions");
    } else {
      expect(result).toMatchObject({ kind: "Witness", defaultDefeat: failure(isolated) });
      if (result.kind !== "Witness" || typeof result.assignment.offer !== "number")
        throw Error("No observed fallback");
      expect(masks[result.assignment.offer]).toBe(1 << isolated);
    }
  }
});

it("classifies oversized finite inputs before accepting a prefix or running any check", () => {
  const limits = { maxNodes: 8, maxChecks: 10, maxVariables: 2, maxConstraints: 1, maxValues: 4 };
  const domains = [booleanDomain("a"), booleanDomain("b")];
  const checks = ["first", "second"].map((id) => ({
    id, reads: [], check: () => { throw Error("Unexpected partial solve"); },
  }));
  for (const search of [
    new FiniteSearch(domains, checks, limits),
    new FiniteSearch(domains, [], { ...limits, maxVariables: 1 }),
    new FiniteSearch(domains, [], { ...limits, maxValues: 3 }),
  ]) {
    const result = search.step(1);
    expect(result).toEqual({
      kind: "Unresolved", reasons: ["InputBudget"], stats: { nodes: 0, checks: 0, propagationVisits: 0 },
    });
    expect(search.step(1)).toBe(result);
  }
  expect(() => new FiniteSearch(domains, [], { ...limits, maxVariables: 0 })).toThrow(RangeError);
});
