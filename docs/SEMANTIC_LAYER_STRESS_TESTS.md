# Scenurgy — Semantic Layer & Generation: Adversarial Thought Experiments

> **Status:** Architecture review updated after owner approval of the six critical repairs; no runtime tests have been executed.  
> **Original reviewed baseline:** commit [faa3314](https://github.com/Fleynaro/Scenurgy/commit/faa3314a2a889aab60a158f814e16c752f860378). **Corrected design:** [Engine Implementation Plan v0.3](IMPLEMENTATION_PLAN.md), [Semantic Layer Plan v0.2](SEMANTIC_LAYER_PLAN.md).  
> **Purpose:** Try to break the proposed architecture before implementing it.  
> **Decision policy:** F03, F04, F05, F06, F10 and F11 are owner-approved and incorporated in the corrected plans. All other findings remain recommendations for review. Original counterexamples are retained as regression fixtures.

**Resolution status:** six critical gaps addressed in the design, zero demonstrated implementation fixes. The updated contracts are normative; each corresponding acceptance oracle below must still pass in a future implementation. Historical GAP verdicts describe the original baseline and must not be read as unresolved architecture decisions for the adopted six.

**Central issue status:** [PROJECT_ISSUES.md](PROJECT_ISSUES.md#semantic-generation-findings). Findings and verdicts in this document record the original review and subsequent design adoption; the central register tracks current implementation and verification status.

## Contents

- [Method and assumptions](#method-and-assumptions)
- [Case 01 — Abstract tavern, two styles and a wealthy owner](#case-01--abstract-tavern-two-styles-and-a-wealthy-owner)
- [Case 02 — Existential bindings, distinct visitors and shared seats](#case-02--existential-bindings-distinct-visitors-and-shared-seats)
- [Case 03 — Coherent families and nonlocal backtracking](#case-03--coherent-families-and-nonlocal-backtracking)
- [Case 04 — Local rule overrides, unknown guards and rollback](#case-04--local-rule-overrides-unknown-guards-and-rollback)
- [Case 05 — Secret cellar, room envelope and coupled geometry](#case-05--secret-cellar-room-envelope-and-coupled-geometry)
- [Case 06 — City, river and two plot-critical buildings](#case-06--city-river-and-two-plot-critical-buildings)
- [Case 07 — Lazy generation and promises about unseen content](#case-07--lazy-generation-and-promises-about-unseen-content)
- [Case 08 — Goal-directed generation from a capability](#case-08--goal-directed-generation-from-a-capability)
- [Case 09 — Reverse discovery, identity and causal history](#case-09--reverse-discovery-identity-and-causal-history)
- [Case 10 — Circular rules and world-sized quantifiers](#case-10--circular-rules-and-world-sized-quantifiers)
- [Case 11 — Weighted style, diversity and semantic truth](#case-11--weighted-style-diversity-and-semantic-truth)
- [Case 12 — Conditional weather and runtime state transitions](#case-12--conditional-weather-and-runtime-state-transitions)
- [Case 13 — A moving car, temporal choreography and camera](#case-13--a-moving-car-temporal-choreography-and-camera)
- [Case 14 — Concurrent generation and stale predicate reads](#case-14--concurrent-generation-and-stale-predicate-reads)
- [Case 15 — Persistence, pack upgrades and stable semantic parts](#case-15--persistence-pack-upgrades-and-stable-semantic-parts)
- [Case 16 — Unknown concepts, ambiguity and mathematical limits](#case-16--unknown-concepts-ambiguity-and-mathematical-limits)
- [Findings and proposed decisions](#findings-and-proposed-decisions)
- [Suggested implementation gate](#suggested-implementation-gate)

## Method and assumptions

We are testing the design, not demonstrating that it already works. Each case states the director's intended outcome, shows a plausible JSON request, identifies authored TypeScript rules and provider contracts, traces expected resolution, then attempts to falsify the claimed guarantee. Numerical examples are small artificial fixtures so the correct outcome can be checked by hand. They are not physical standards or claims about real assets.

The central hypothesis is that Entity, Constraint and Rule are enough as a semantic vocabulary: rules define coherent families and derive constraints; a solver chooses a compatible joint assignment; specialist builders validate and materialize geometry; World commits facts. The review deliberately tests whether that hypothesis remains useful when constraints involve identity, time, incomplete knowledge, arbitrary relations and existing commitments.

### Example syntax

The plans intentionally have not frozen a JSON Schema or TypeScript API. Examples below use a **proposed shorthand** for readability; they are not valid messages for an implemented endpoint. They must be normalized into the same versioned typed IR as trusted TypeScript combinators. In particular:

- `entities` declares request-local roles with type and optional count. A role with a count is a bounded collection. `reuse` indicates bind-compatible, new, or existing-only; a world reference is explicitly distinguished from a local role.
- `require` is a list of expression objects; omitted strength means hard. `prefer` and `defaults` are separate replaceable/nonmandatory inputs. `op` is a registered typed operation; `args` are values, expressions, or references such as `{"ref":"tavern.counter"}`. Named property paths refer to symbolic variables, not string interpolation or arbitrary executable code. All roles introduced by rules must have discoverable schemas.
- `scope`, `commit`, `reuse`, `overrides`, selectors, cardinality and temporal fields are illustrative protocol metadata or expression shorthands. They are expanded and validated before solving; some are proposed extensions, explicitly identified below.
- A finite fixture declares all relevant candidates, bounds, units, coordinate frames, pack versions and known facts. The examples omit unrelated inputs. Every numerical result is conditional on the stated fixture.
- TypeScript callbacks construct symbolic expressions. They do not evaluate a JavaScript comparison on an unresolved variable or mutate World. Where a rule introduces an entity, the actual ID is a stable session binding; `ensure` does not mean unconditionally append.
- The generation engine is not allowed to start plot actions merely because a condition matched. An action request is separated from a static generation requirement unless the director explicitly requests an initial state.

### Verdict convention

**PASS (model):** the baseline can express and resolve the finite case assuming its promised components are correctly implemented.  
**GAP:** a necessary operational guarantee or policy is not sufficiently specified.  
**LIMIT:** the case cannot generally be guaranteed; the engine must bound, reject or negotiate the request.

**ADOPTED (design):** an owner-approved repair is now specified in the corrected plans. This does not mean that the case has been executed or that the implementation will satisfy it. Noncritical findings remain open.

A case may pass the logical model and still expose a serious implementation gap. None of these verdicts is a passing automated test. The findings register at the end identifies decisions that require owner approval.

---

## Case 01 — Abstract tavern, two styles and a wealthy owner

**Tests:** semantic abstraction, mixed style, arbitrary context, default precedence, semantic-to-builder mapping.  
**Baseline references:** Semantic Layer §§5–6, 9; Implementation Plan §§5–7.

### Director intent

Generate a poor medieval tavern in a forest, with prominent gothic design. Its owner is personally wealthy, but the business remains poor. Place exactly one expensive futuristic chair in the dining hall; it should also retain gothic motifs. Leave the remaining furniture, wall layout, materials and details to the engine. Do not hardcode a GothicMedievalPoorTavern class.

### Proposed director JSON

```json
{
  "scope": "forest-tavern",
  "entities": [
    {"id":"t", "type":"Tavern", "reuse":"new"},
    {"id":"forest", "type":"Forest"},
    {"id":"owner", "type":"Person"},
    {"id":"special", "type":"Chair"}
  ],
  "defaults": [
    {"op":"eq","args":[{"ref":"t.era"},"medieval"]},
    {"op":"eq","args":[{"ref":"t.gothic"},0.8]},
    {"op":"eq","args":[{"ref":"t.luxury"},0.2]}
  ],
  "require": [
    {"op":"inside","args":[{"ref":"t"},{"ref":"forest"}]},
    {"op":"owns","args":[{"ref":"owner"},{"ref":"t"}]},
    {"op":"eq","args":[{"ref":"owner.wealth"},0.9]},
    {"op":"inside","args":[{"ref":"special"},{"ref":"t.hall"}]},
    {"op":"eq","args":[{"ref":"special.futuristic"},0.9]},
    {"op":"eq","args":[{"ref":"special.gothic"},0.8]},
    {"op":"eq","args":[{"ref":"special.luxury"},0.95]},
    {"op":"countWhere","scope":{"ref":"t.hall"},"type":"Chair",
     "where":{"op":"gte","args":[{"var":"c.futuristic"},0.8]},"as":"c","equals":1}
  ]
}
```

The request deliberately defines what counts as futuristic for the exact-one requirement. A count of chairs with a value exactly equal to 0.9 would permit other chairs at 0.91, which is a translation bug. A production request should also specify whether the poor/medieval/gothic character of the tavern is mandatory or only a default; here it is intentionally a default.

### Authored knowledge and rules

```ts
rule("base:tavern", Tavern, t => [
  isA(t, Building),
  ensure(t.hall, DiningRoom),
  ensure(t.counter, BarCounter),
  ensure(t.bartender, Bartender),
  ensureMany(t.tables, Table, range(2, 8)),
  inside(t.counter, t.hall),
  inside(t.bartender, t.hall),
  forall(t.tables, x => inside(x, t.hall)),
  defaultTo(behind(t.bartender, t.counter)),
]);

property("gothic", { domain: range(0, 1), inherit: contextParentDefault });
property("futuristic", { domain: range(0, 1), inherit: contextParentDefault });
property("luxury", { domain: range(0, 1), inherit: contextParentDefault });

rule("style:ornament", Ornamentable, o => [
  prefer(o.ornamentDensity, mul(o.gothic, o.luxury)),
]);
rule("style:pointed", ArchGeometry, o => [
  prefer(o.archPointiness, o.gothic),
]);
rule("style:finish", Finishable, o => [
  prefer(o.finishQuality, o.luxury),
]);
rule("clothing:wealth", Person, p => [
  prefer(p.clothing.luxury, p.wealth),
]);
```

The context source for furniture is its design context, normally the hall/building. Ownership is not an automatic inheritance edge. An owner can possess a poor building without it becoming luxurious.

### Resolution trace

1. Bind or create t, forest, owner and special. Expand the Tavern rule; the hall and counter now have stable role bindings, and table count has domain 2..8.
2. Establish contextual defaults for children. Resolve the special chair's local hard values ahead of inherited defaults. Its luxury is 0.95; an ordinary chair can inherit 0.2.
3. Register the scoped cardinality constraint. Every later chair in the hall must count toward the futuristic predicate; special already consumes the sole allowed matching slot.
4. Select coherent chair families and providers. A provider that does not support requested semantic properties needs a valid registered realization path; merely storing the requested float on an entity is not enough to generate the look.
5. Apply capability rules. For the ordinary chair, the ornament preference is 0.8 x 0.2 = 0.16; for special it is 0.8 x 0.95 = 0.76. Arch pointiness target is 0.8 for both if the provider exposes that capability.
6. Search remaining materials, family structure, sizes, furniture counts and layout. Validate final actual properties, exact-one count and spatial relations before committing.

### Adversarial variations

- A poor tavern has a gold chair; owner wealth is 0.9. No conflict if luxury, wealth and cost are independent typed concepts. It is a bug if wealth automatically raises building luxury through owns.
- Add a hard universal requirement that every chair use medieval technology while requiring a futuristic technology for special. If those predicates are genuinely incompatible, return Unsatisfiable, not an automatic override.
- A generic chair provider accepts arbitrary metadata and ignores gothic/futuristic inputs. It returns a plain chair with futuristic=0.9 copied from the request. The semantic assignment passes while the rendered world violates the artistic intent.

### Verdict and repair

**PASS (model)** for structural expansion, property inheritance and style mixing. **GAP F01** for semantic realization: the baseline does not yet define a sufficient contract distinguishing a requested property, a declared provider capability and an achieved property. High-level visual intent must be mapped through declared provider controls and evaluated against an authored realization contract. Soft subjective aesthetics cannot be objectively certified as hard physical facts.

**GAP F02** for context lifetime: the same context mechanism must distinguish design provenance from current location. A futuristic chair carried to another room must not be regenerated as a different chair.

**Acceptance oracle:** exactly one chair at or above the declared futuristic threshold; special retains its identity and hard values; ordinary furniture inherits the expected defaults; owner wealth never rewrites building luxury; a provider that cannot realize a required property is rejected or explicitly reports that it is only a preference.

---

## Case 02 — Existential bindings, distinct visitors and shared seats

**Tests:** reference identity, collection cardinality, role reuse, quantification, shared objects.  
**Baseline references:** Semantic Layer §§3.3, 5.1, 7.2, 9.

### Director intent

There are exactly seven visitors in the tavern. Three chosen visitors must sit at one table near the window; the other four sit elsewhere. The special chair from Case 01 must be used by one of the three. Every visitor is seated at the same time. There must be no more than seven single-person seats. One existing chair can be reused if compatible.

### Proposed director JSON

```json
{
  "scope":{"worldRef":"tavern-17"},
  "entities":[
    {"id":"visitors","type":"Visitor","count":7,"reuse":"bind-compatible"},
    {"id":"group","type":"Visitor","count":3,"selectFrom":{"ref":"visitors"}},
    {"id":"sharedTable","type":"Table","reuse":"bind-compatible"},
    {"id":"special","worldRef":"chair-special"}
  ],
  "require":[
    {"op":"exactCount","scope":{"ref":"scope.hall"},"type":"Visitor","count":7},
    {"op":"distinct","args":[{"ref":"visitors"}]},
    {"op":"near","args":[{"ref":"sharedTable"},{"ref":"scope.window"}]},
    {"op":"forall","in":{"ref":"group"},"as":"p",
     "expr":{"op":"sittingAt","args":[{"var":"p"},{"ref":"sharedTable"}]}},
    {"op":"forall","in":{"ref":"visitors"},"as":"p",
     "expr":{"op":"seated","args":[{"var":"p"}]}},
    {"op":"forall","in":{"op":"difference","args":[{"ref":"visitors"},{"ref":"group"}]},"as":"p",
     "expr":{"op":"not","args":[{"op":"sittingAt","args":[{"var":"p"},{"ref":"sharedTable"}]}]}},
    {"op":"exists","in":{"ref":"group"},"as":"p",
     "expr":{"op":"sittingOn","args":[{"var":"p"},{"ref":"special"}]}},
    {"op":"maxCount","scope":{"ref":"scope.hall"},"type":"SinglePersonSeat","count":7}
  ]
}
```

The exactCount selector describes the complete relevant initial hall occupancy, not all visitors who will ever enter the tavern. Selecting three from seven is not creating three additional people. In a committed tavern, these requirements must be achieved via authorized actions if they change existing occupancy, rather than silently moving committed actors during generation.

### Rules and provider declarations

```ts
rule("base:sit-at", match(Person, Table, sittingAt), (p, t) => [
  ensure(p.seat, Seat),
  sittingOn(p, p.seat),
  near(p.seat, t),
  defaultTo(facing(p.seat, t)),
  eq(p.seat.table, t),
]);

rule("base:seat-capacity", Seat, s => [
  lte(count(occupants(s)), s.capacity),
]);

rule("base:seated-person", match(Person, seated), p => [
  ensure(p.seat, Seat),
  sittingOn(p, p.seat),
]);
```

Chair has a single-person capacity in this fixture; benches may have capacity greater than one in the general case. The variant rules must converge on the same seat role for the same person. Seating occupancy and relation identity must be validated independently of how many ensure calls created obligations.

### Hand trace

Assume existing compatible chairs A and special S; create five new seats B..F if necessary. The capacity and maxCount constraints jointly force exactly seven single-person seats if no other seat types are allowed. This is an explicit fixture assumption, not a universal implication of seven visitors.

A witness assignment is:

| Visitor | Seat | Table |
| --- | --- | --- |
| v1 | S | T1 |
| v2 | A | T1 |
| v3 | B | T1 |
| v4 | C | T2 |
| v5 | D | T2 |
| v6 | E | T3 |
| v7 | F | T3 |

The cardinality constraint sees seven visitors, not ten. Group is a subset binding. If a second rule independently requires a seat for v1, it resolves the same v1.seat. If no feasible existing chair can serve v2, the solver may choose another candidate, not discard the visitor.

### Failure experiments

1. **Greedy reuse:** v1 and v2 bind S because both satisfy Chair. A later capacity check fails. A correct solver rolls back a binding and tries another seat.
2. **Always-create ensure:** group members create duplicate seats under sittingAt and seated rules. Count exceeds seven even though a witness exists.
3. **Accidental identity equality:** equal uniforms or equal seat dimensions are interpreted as the same entity. Distinct people or chairs collapse into one.
4. **Late membership:** a generic Tavern rule creates another visitor or chair after a forall check. The previous success must be invalidated and rechecked.
5. **Ambiguous existing objects:** a nearby chair belonging to another room is matched even though the scope forbids taking it.

### Verdict and repair

**GAP F03 (critical):** the design acknowledges ensure, distinctness and binding policies, but a stable ID per rule firing is insufficient to unify existential obligations across independent rules. Specify explicit semantic role keys, identity constraints, collection ownership, reusable witness eligibility and backtracking over reuse/new alternatives. Do not infer identity merely because two objects satisfy identical predicates.

A useful implementation distinction is a role variable (which may be bound to existing or new entity) versus its chosen entity ID. This is a solver representation, not a new fundamental semantic entity.

**Acceptance oracle:** enumerate possible assignments for a tiny three-person/three-seat fixture and compare against brute force. With two single-person seats and three simultaneous occupants, prove unsatisfiability if no other seats are allowed. With three seats, find a distinct matching independent of rule registration order. Repeat rule matching and ensure entity count remains constant.

**Adopted F03 contract:** [Semantic §3.3](SEMANTIC_LAYER_PLAN.md#33-collections-identity-and-existential-bindings-f03). In this fixture, each person's canonical seat role is shared across both rules; group is a subset of the existing visitor collection; separate roles branch over eligible existing/new witnesses subject to capacity and distinctness. Repeated rule supports do not allocate new seat IDs. Recheck late membership before closing the current scope. Add a branch in which two symbolic owners unify, then backtrack and verify the role table separates again. The original counterexamples are mandatory negative tests.

---

## Case 03 — Coherent families and nonlocal backtracking

**Tests:** preserving correlated parameters, provider/family alternatives, numeric propagation, undoing earlier choices.  
**Baseline references:** Semantic Layer §§2, 5.2, 7.3, 8.2.

### Director intent

A table must be 0.76 m high. Its three chairs must have identical seat heights. At least one chair has a futuristic central pedestal. All seats must have a height difference of 0.25–0.35 m below the tabletop. The special chair must fit within a reserved 0.58 m wide slot.

### Proposed director JSON

```json
{
  "entities":[
    {"id":"table","type":"Table"},
    {"id":"chairs","type":"Chair","count":3},
    {"id":"special","type":"PedestalChair","selectFrom":{"ref":"chairs"}}
  ],
  "require":[
    {"op":"eq","args":[{"ref":"table.height"},{"value":0.76,"unit":"m"}]},
    {"op":"allEqual","args":[{"ref":"chairs[*].seatHeight"}]},
    {"op":"forall","in":{"ref":"chairs"},"as":"c",
     "expr":{"op":"between","args":[{"op":"sub","args":[{"ref":"table.height"},{"var":"c.seatHeight"}]},0.25,0.35]}},
    {"op":"lte","args":[{"ref":"special.footprintWidth"},{"value":0.58,"unit":"m"}]},
    {"op":"gte","args":[{"ref":"special.futuristic"},0.8]}
  ]
}
```

The numerical interval assumes all length operands normalize to metres. Use explicit units for range endpoints in the real schema.

### Finite fixture catalog

| Alternative | Seat height (m) | Footprint width (m) | Family facts |
| --- | --- | --- | --- |
| four-leg | 0.42, 0.46, 0.50 | 0.48 | four legs, no pedestal |
| high pedestal | 0.52, 0.56 | 0.55 | central pedestal |
| wide low pedestal | 0.46 | 0.62 | central pedestal |
| compact low pedestal | 0.46, 0.50 | 0.56 | central pedestal |
| cantilever | 0.44, 0.50 | 0.50 | cantilever frame, no pedestal |

These are fictional fixture alternatives; all pedestal alternatives advertise a realizable futuristic style. Individual alternatives can correspond to selectable types, providers, or provider configurations. There is no separate Template entity.

```ts
rule("base:seat-fit", match(Chair, Table, assignedTo), (c,t) => [
  between(sub(t.height, c.seatHeight), metres(0.25), metres(0.35))
]);
rule("base:pedestal", PedestalChair, c => [
  eq(c.centralSupport, true), eq(c.legCount, 0),
  eq(c.cantileverFrame, false)
]);
```

The provider registry contributes the finite fixture domains as guarded constraints; it must not flatten their correlations into a common union.

### Hand trace and oracle

The height constraint implies seat height in [0.41, 0.51].

- high pedestal is eliminated by height.
- wide low pedestal is eliminated by width.
- compact low pedestal remains, with seat height 0.46 or 0.50.
- the other chairs can be four-leg or cantilever if their common height is compatible. At 0.46 the cantilever family is excluded; at 0.50 both ordinary families remain.

For an even smaller test, require one ordinary chair to be cantilever and one four-leg. The only common feasible height is 0.50, with compact low pedestal as special. This is a hand-derived expected assignment.

A field-wise union would allow the low pedestal height 0.46 and the high pedestal's width 0.55, despite neither candidate supporting that tuple. This is the precise Frankenstein failure the original named-family approach avoided.

### Failure experiments

- The RNG chooses high pedestal first. Backtracking must remove its conditional facts, derived properties and child obligations before trying compact low pedestal.
- The layout solver rejects the compact variant at 0.46 because its prepared geometry collides. If the rejection is specific to one placement, only that assignment/placement is excluded; it is not evidence that every compact pedestal fails.
- Add an additional hard requirement that special.height=0.52. The finite catalog is now inconsistent. Return Unsatisfiable within this complete fixture, not a rescaled or mislabelled chair.

### Verdict and repair

**PASS (model):** the design's disjunction + constraint search is an appropriate generalization of final-family selection. **GAP F04:** specify branch-owned provenance, rollback and conditional rule activation. Without this, a failed subtype leaves hard facts that contaminate other candidates. Provider-specific choices must have explicit activation literals or equivalent reversible state.

**Acceptance oracle:** compare complete finite solutions against enumeration; permute family registration order; force the initially selected branch to fail; ensure the returned model validates every active constraint and no constraint from an abandoned branch remains. Weighted randomization may change the selected feasible model, never the feasible set.

**Adopted F04 contract:** [Semantic §§5.1.1 and 7.2.1](SEMANTIC_LAYER_PLAN.md#721-reversible-evaluation-algorithm-f04). Candidate family facts are guarded by the branch selection. On rejection, V1 rebuilds the bounded provisional graph from immutable roots and surviving decisions, then re-expands only active rules. Compare to a fresh solve with the rejected family absent. No provisional fact or prepared artifact from the failed branch may escape.

---

## Case 04 — Local rule overrides, unknown guards and rollback

**Tests:** nonmonotonic defaults, priorities, user-authored scoped rules, conditional activation.  
**Baseline references:** Semantic Layer §§5.1, 6, 7.

### Director intent

In tavern A only, every chair must face away from its associated table, except two specific seats facing toward it. Preserve proximity, accessibility and all other seating defaults. Tavern B must remain unaffected. A locally installed family adds a heating attachment when the room is cold, but its temperature is initially unknown.

### Proposed director JSON

```json
{
  "scope":{"ref":"A"},
  "overrides":[
    {"rule":"base:table-seating","effect":"orientation","scope":{"ref":"A.hall"},
     "replace":{"op":"facingAway","args":[{"var":"chair"},{"var":"table"}]}}
  ],
  "require":[
    {"op":"facing","args":[{"ref":"A.seat1"},{"ref":"A.table1"}]},
    {"op":"facing","args":[{"ref":"A.seat2"},{"ref":"A.table1"}]}
  ],
  "localRules":[
    {"id":"request:heater","match":{"type":"Chair","as":"c","within":{"ref":"A.hall"}},
     "when":{"op":"lt","args":[{"ref":"A.temperatureC"},5]},
     "derive":[{"op":"ensure","role":{"var":"c.heater"},"type":"SeatHeater"}]}
  ]
}
```

This intentionally incomplete override has no exception selector. If the replaced effect becomes mandatory for every chair, facing and facingAway conflict for the two seats. A correct implementation must reject it or require an explicit exception rather than guessing priority. The repaired request narrows the override selector to exclude seat1 and seat2, or retains replaceable defaults and applies explicit hard facing constraints.

### Authored rules

```ts
rule("base:table-seating", match(Chair, Table, assignedTo), (c,t) => [
  effect("distance", near(c,t), { strength: "hard" }),
  effect("orientation", defaultTo(facing(c,t)), { overridable: true }),
  effect("access", accessible(c), { strength: "hard" }),
]);
```

The heater rule is a local declarative conditional. An unknown temperature is not evidence for either cold or not-cold.

### Resolution trace

1. Compile the scoped effect replacement and validate permission. Build the effective rule set for tavern A; B continues to use the original rule.
2. Keep distance and accessibility constraints untouched. Bind the exception chairs explicitly.
3. If temperature has domain [-10, 20], the guard is undecided. Maintain a conditional obligation; do not create a committed heater simply because cold is possible.
4. In a separate fixture where design temperature is explicitly a provisional owned decision, suppose search selects -2 and the heater branch creates a SeatHeater. A later branch forces +10. For actual external temperature, use distinct input snapshots; it is never a solver choice. The cold branch must retract its heater obligation, associated roles and constraints, unless another rule independently requires the same heater.
5. If temperature is a committed runtime fact, generation may read it but may not choose a convenient weather value to avoid heating.

### Failure experiments

- A generic default chooses four-legged chair; a more specific style rule prefers pedestal. A hard family decision derived from the initial default persists even after a local override.
- Two equally ranked defaults assign incompatible exact values. Registration order decides the winner.
- A removed rule has contributed a child that another active rule also requires. Naively deleting it breaks the remaining rule.
- An override scoped to one tavern mutates the global registered rule definition; the next tavern inherits the modified orientation.

### Verdict and repair

**GAP F04 (critical):** monotonic forward inference and retractable defaults/conditional branches cannot share a naive append-only worklist. Introduce explicit support/provenance for derived obligations, guarded constraints and a documented recomputation or truth-maintenance policy. V1 can avoid full incremental truth maintenance by rebuilding the affected provisional component from immutable inputs after a default/branch change. Define strata or reject unsupported recursion through negation/defaults.

**Acceptance oracle:** switch a provisional condition from cold to warm and compare the resulting graph to a fresh warm solve; change local override order; confirm unrelated taverns unchanged; test independently supported child survives retraction of one support. Equal-priority conflicts must be deterministic diagnostics, not accidental last-write-wins.

**Adopted F04 contract:** the rule catalog is immutable; local override effects use a session overlay and explicit binding exceptions. Defaults are tracked assumptions, not permanent hard facts. Rebuild the bounded provisional state after withdrawal; preserve a child supported by another rule. A defeated default is not repeatedly reselected under the same assumptions. Unknown external temperature is never a generation decision. Test warm/cold input snapshots as separate sessions, and use a separate provisional design-temperature fixture for rollback.

---

## Case 05 — Secret cellar, room envelope and coupled geometry

**Tests:** specialist cooperation, topology/geometry feedback, dependent dimensions and proof strength.  
**Baseline references:** Semantic Layer §§8–9; Implementation Plan §§6, 8, 10.

### Director intent

Generate a one-floor tavern with gross above-ground area at most 150 m². Its cellar must have a concealed entrance behind a bookshelf, usable by the hero, and a second exit into the forest. A storage door behind the bar must remain reachable. The secret route must not cross a protected underground volume.

### Proposed director JSON

```json
{
  "entities":[
    {"id":"t","type":"Tavern"},
    {"id":"cellar","type":"SecretBasement"},
    {"id":"shelf","type":"Bookshelf"},
    {"id":"forest","type":"Forest"},
    {"id":"hero","type":"Character"}
  ],
  "require":[
    {"op":"eq","args":[{"ref":"t.floors"},1]},
    {"op":"lte","args":[{"ref":"t.aboveGroundGrossArea"},{"value":150,"unit":"m2"}]},
    {"op":"inside","args":[{"ref":"cellar"},{"ref":"t.undergroundEnvelope"}]},
    {"op":"concealedBy","args":[{"ref":"cellar.entrance"},{"ref":"shelf"}]},
    {"op":"connectedPath","args":[{"ref":"cellar.exit"},{"ref":"forest"},{"ref":"hero"}]},
    {"op":"behind","args":[{"ref":"t.storageRoom.entrance"},{"ref":"t.counter"}]},
    {"op":"accessible","args":[{"ref":"t.storageRoom.entrance"},{"ref":"hero"}]},
    {"op":"avoids","args":[{"ref":"cellar.passage"},{"worldRef":"protected-volume"}]}
  ]
}
```

The area scope is explicit: the cellar and tunnel are not counted in the 150 m² above-ground gross limit. Otherwise the solver must obtain clarification or apply a documented interpretation.

### Authored rules and contracts

```ts
rule("base:hidden-entrance", match(Entrance, Concealment, concealedBy), (e,c) => [
  ensure(e.openingMechanism, OpeningMechanism),
  requireCapability(e.openingMechanism, OpenAccess),
  traversableWhenOpen(e),
  reachableInteraction(c, e.openingMechanism)
]);
rule("base:connected-underground", match(Portal, Portal, mustConnect), (a,b) => [
  ensure(a.connectionTo(b), Passage),
  connects(a.connectionTo(b), a, b),
  traversable(a.connectionTo(b))
]);
```

The building provider declares envelopes, floor/wall/door parts and structural limits. The interior solver places objects and ensures navigation. The underground/terrain specialist owns tunnel routing and exit anchors. A hero provider declares required clearance and locomotion capability. A semantic graph alone cannot validate these.

### Numerical and topological fixture

Envelope candidates: E1 = 10 x 12 m (120 m²); E2 = 12 x 12 m (144 m²); E3 = 13 x 12 m (156 m², immediately excluded).

Assume prepared required objects and clearances require at least 128 m² gross under this fixture's validated lower-bound estimator. E1 is eliminated if this is a proven bound, leaving E2. If 128 m² was merely a heuristic estimate, E1 cannot be declared impossible on that basis.

The underground fixture offers two portal locations, P1 and P2. A protected volume blocks every path through P1 under the declared tunnel graph. P2 has a feasible route, but requires the bookshelf entrance to shift one wall bay and the storage door to move accordingly. If those wall positions remain provisional, backtrack and use P2.

### Expected solver exchange

```mermaid
sequenceDiagram
  participant S as Semantic search
  participant B as Building preparation
  participant I as Interior layout
  participant U as Underground and terrain
  S->>B: Candidate envelope and required parts
  B-->>S: Wall bays, portals, footprints
  S->>I: Furniture and portal placement constraints
  I-->>S: Candidate layout with P1
  S->>U: Required route from P1 to forest
  U-->>S: P1 impossible in bounded route graph
  S->>I: Backtrack, require P2
  I-->>S: Revised shelf, door and clearances
  S->>U: P2 route
  U-->>S: Valid tunnel and exit anchors
  S->>B: Build validated joint assignment
```

This is not a single leaf-to-root dependency tree. The parent envelope influences children, a child entrance influences terrain, and terrain feeds back into parent layout. Worker scheduling must accommodate iterative coordination rather than recursively waiting on child workers.

### Failure experiments

- Independently valid interior and underground layouts use different portal transforms. Joining them produces a disconnected tunnel.
- Interior solver reports no layout after 50 random attempts. Semantic solver marks E2 globally impossible even though another placement exists.
- Builder silently shrinks the hero clearance or omits the hidden mechanism to make the mesh fit.
- A semantic near predicate uses object-center distance; a huge counter blocks access despite the desired center distances.

### Verdict and repair

**GAP F05 (critical):** prepare/layout/build is necessary but not enough. Define a common specialist feedback contract distinguishing proven domain cuts, exact rejected joint assignments, feasible witnesses and heuristic/incomplete failure. Specialists need shared variables, ownership of those variables, units, coordinate frames, revision and a plan-level final verifier. Permit hierarchical iterative solving, not only fixed leaf-first generation.

The architectural implication is a generation coordinator that owns a dependency/constraint graph and schedules specialist calls, rather than one parent builder directly invoking children and treating their outputs as immutable.

**Acceptance oracle:** final route connects both semantic portal anchors; protected volume untouched; hero can traverse the route in the tested locomotion model; storage remains reachable; area <=150 m². Test both a proven blocked route and an artificially tiny search budget. Only the former can justify a sound exclusion.

**Adopted F05 contract:** [Semantic §8.2](SEMANTIC_LAYER_PLAN.md#82-coordinator-and-bidirectional-specialist-protocol-f05). The coordinator owns the shared portal variable, schedules the coupled specialist subproblem, and checks typed evidence. A proven cut excluding P1 is scoped to the stated graph/assumptions; unknown after 50 attempts cannot exclude P1. Verify both outputs use the same P2 transform; invalidate old branch jobs and validate all hard constraints on the final plan. A test stub that returns two incompatible portal witnesses must be rejected.

---

## Case 06 — City, river and two plot-critical buildings

**Tests:** coarse-to-fine planning, spatial scale, refinement of collections, chunk boundary continuity, nonlocal commitments.  
**Baseline references:** Implementation Plan §§4, 6, 8; Semantic Layer §§8, 10.1, 11.

### Director intent

Generate a city west of a forest. The hero begins at a forest tavern beside a trail and must later reach a red-roofed three-storey stone residence in the city. Also generate a theater near the river. Other buildings should fit their districts and era. The travel route must connect the tavern, city gate and target entrance. Only chunks relevant to the opening scene should be materialized initially.

### Proposed director JSON

```json
{
  "scope":"region-1",
  "entities":[
    {"id":"forest","type":"Forest"},
    {"id":"city","type":"City"},
    {"id":"tavern","type":"Tavern"},
    {"id":"target","type":"ResidentialBuilding"},
    {"id":"theater","type":"Theater"},
    {"id":"river","type":"River"}
  ],
  "require":[
    {"op":"westOf","args":[{"ref":"city"},{"ref":"forest"}]},
    {"op":"inside","args":[{"ref":"tavern"},{"ref":"forest"}]},
    {"op":"inside","args":[{"ref":"target"},{"ref":"city"}]},
    {"op":"inside","args":[{"ref":"theater"},{"ref":"city"}]},
    {"op":"distinct","args":[{"ref":"target"},{"ref":"theater"}]},
    {"op":"eq","args":[{"ref":"target.floors"},3]},
    {"op":"eq","args":[{"ref":"target.wallMaterial"},"stone"]},
    {"op":"eq","args":[{"ref":"target.roofColor"},"red"]},
    {"op":"near","args":[{"ref":"theater"},{"ref":"river"},{"max":30,"unit":"m"}]},
    {"op":"connectedPath","args":[{"ref":"tavern.entrance"},{"ref":"city.gate"},{"ref":"target.entrance"}]}
  ],
  "commit":{"extent":"coarse-region","materialize":"opening-scene"}
}
```

The last field is proposed protocol policy, not a frozen baseline API. The director must specify whether city identity, route and target placement are promises now or merely a goal for future generation.

### Rules and data

```ts
rule("base:city", City, c => [
  ensureMany(c.residences, ResidentialBuilding, range(20, 100)),
  ensureMany(c.services, ServiceBuilding, range(4, 20)),
  ensure(c.roadNetwork, RoadNetwork),
  forall(c.buildings, b => reachableFrom(b.entrance, c.roadNetwork)),
  forallDistinctPairs(c.buildings, (a,b) => noOverlap(a,b))
]);
rule("base:crossing", match(RoadSegment, River, intersects), (r,w) => [
  ensure(r.crossingAt(w), Crossing),
  connectsAcross(r.crossingAt(w), r, w)
]);
```

The theater may refine a compatible service obligation, and target a residential obligation; a requirement for a new additional building would use a distinct new role instead. Crossings may be bridges or other allowed families. Do not assume every river requires a bridge.

### Bounded fixture and trace

Use east-positive x in a local kilometre frame. Forest occupies x=[0,2], city occupies x=[-3,-1]. A committed river runs north–south across the route at x=-0.5. Assume the director requires a walkable crossing and no ferry capability is present.

1. Coarse region solver binds city/forest/river and establishes a road corridor. It introduces a crossing role where the road intersects the river. Reserve valid banks and road approach corridor.
2. City planner chooses a district/parcel allocation. The target requires a 3-floor provider; choose a suitable footprint and reserve an entrance facing a reachable route. Theater must have a parcel within the defined near distance of a riverbank.
3. Resolve required building properties and prepare descriptors. Ordinary buildings can remain bounded unresolved obligations until their districts are needed. A materialized city sublayout receives concrete prepared buildings for the sublayout, not the entire abstract region.
4. Commit only the facts and promises intended now: stable region IDs, corridor topology, required building bindings and reserved compatible envelopes. Materialize the tavern and initial trail chunks.
5. On later movement, load/generate target chunks from the committed coarse plan. Reuse boundary keys, crossing ID and route constraints. A new chunk cannot replace the crossing with a cliff or place an unrelated building across the reserved approach.

### Failure experiments

- CityLayoutBuilder insists on receiving all 100 fully generated meshes before placing one visible street. This defeats streaming and wastes resources.
- Road is independently generated in each chunk. Both meet the local wetness field but not the same crossing portal.
- A new director request asks for a building exactly on the committed route or protected bank. Returning a plausible overlapping mesh violates the world.
- Pairwise noOverlap across 100,000 buildings produces roughly five billion pairs. A literal quantifier expansion is disastrous even though the relationship is simple.
- A coarse plan merely stores "theater near river" without any reserved suitable parcel. Later unrelated generation consumes every riverbank site.

### Verdict and repair

**PASS (model)** for the finite regional problem; **GAP F06** for levels of commitment and feasibility of deferred detail; **GAP F07** for scalable constraint representation. The parent builder contract must admit a bounded regional/sub-layout with prepared children and explicit unresolved obligations, not require the entire city's assets at once. Introduce coarse feasibility witnesses or reservations for promised future content. Compile noOverlap to a spatial index or specialist global constraint instead of generating every pair.

**Acceptance oracle:** generate east then west chunks and reverse the order with the same pinned coarse plan; compare stable boundary/route facts, not necessarily unrelated visual details; no duplicate crossing or target. Attempt to consume a reserved parcel, and require a conflict or authorized replanning before commit.

**Adopted F06 contract:** [Semantic §11.1](SEMANTIC_LAYER_PLAN.md#111-commitment-scope-and-deferred-obligations-f06). Commit the declared coarse facts, plus durable reservations/witnesses only at their validated abstraction; use an explicit pending status for unproved detail. If the director asks for a guaranteed future theater, a sufficient feasible extension or certified extension contract must exist before success. An unrelated later job cannot consume the reserved parcel. F07 scalability work remains open.

---

## Case 07 — Lazy generation and promises about unseen content

**Tests:** unknown versus absent, future cardinality, partial commitments, save/load, impossible later refinement.  
**Baseline references:** Implementation Plan §§2, 8.3, 12; Semantic Layer §§3, 11.

### Director intent

Generate a closed tavern facade now. Later the hero must find exactly three rooms behind it: a hall, a kitchen and a secret room. There must be a walkable path between all three, and every room must have a window except the secret room. Do not generate the full interior until the hero enters.

### Proposed director JSON

```json
{
  "entities":[{"id":"t","type":"Tavern"}],
  "require":[
    {"op":"exactCount","scope":{"ref":"t"},"type":"Room","count":3},
    {"op":"ensure","role":{"ref":"t.hall"},"type":"DiningRoom"},
    {"op":"ensure","role":{"ref":"t.kitchen"},"type":"Kitchen"},
    {"op":"ensure","role":{"ref":"t.secret"},"type":"SecretRoom"},
    {"op":"distinct","args":[{"ref":"t.hall"},{"ref":"t.kitchen"},{"ref":"t.secret"}]},
    {"op":"connectedRooms","args":[{"ref":"t.hall"},{"ref":"t.kitchen"},{"ref":"t.secret"}]},
    {"op":"forall","scope":{"ref":"t"},"type":"Room","as":"r",
     "expr":{"op":"implies","args":[{"op":"neq","args":[{"var":"r"},{"ref":"t.secret"}]},
       {"op":"hasPart","args":[{"var":"r"},"Window"]}]}}
  ],
  "commit":{"extent":"facade","defer":"interior"}
}
```

### Authored rules and fixture

```ts
rule("base:room-envelope", Room, r => [
  fitsInside(r, r.building.envelope),
  accessible(r.entrance)
]);
rule("base:window", Window, w => [
  mountedIn(w, w.wall),
  connectsOutside(w)
]);
```

Suppose the facade has only one possible exterior window opening, and the fixture requires separate rooms each with a distinct direct exterior window. Two required windowed rooms cannot both use the single opening. No procedural generator can repair this without modifying the facade or relaxing the request.

A second numerical fixture: usable interior area 40 m², room minimums hall 20 + kitchen 12 + secret 10 = 42 m², even before corridor area. The contradiction exists before interior geometry is built.

### Expected resolution

1. The director has promised more than a facade: certain later interior facts must remain feasible. Expand the three room roles and future quantifiers now, at least symbolically.
2. Before committing the facade, verify a bounded coarse topology/area/window allocation or store a feasible witness that reserves the necessary openings, envelopes and connectivity. If no witness exists, reject or ask for a larger facade.
3. Store durable deferred obligations and their scopes with the World revision. Unknown detailed positions remain unknown. A commitment to exact three rooms is not the same as three fully materialized meshes.
4. Later interior generation must preserve the witness or demonstrate an alternative that satisfies all earlier commitments. It may choose decoration freely but cannot add a fourth room.
5. If the director introduces a new fourth room after the exact-count commitment, it is a conflict unless an explicitly authorized world-change action or a previously defined temporal scope permits it.

### Failure experiments

- The engine sees an empty interior collection and treats forall as vacuously successful, reporting the promised window guarantee satisfied before any room obligation exists.
- It commits an undersized facade and stores only the unresolved text-like requirement. When the hero enters, the story dead-ends.
- It returns a success to the director for a condition that is merely not disproven, conflating an outstanding obligation with a proven feasible extension.
- A chair-unloading operation changes the count because the query uses resident meshes instead of persistent facts.

### Verdict and repair

**GAP F06 (critical):** storing deferred obligations alone does not preserve future feasibility. Specify commitment granularity and result semantics, including what is actually validated now. Recommended contract:

- committed facts: already fixed and verified for their scope;
- reserved/deferred obligations: durable requirements with bounds, dependency footprint and a feasibility witness or clearly stated unresolved status;
- materialization state: independent of both.

A request may return success for the committed coarse scope while explicitly reporting unresolved future obligations. If the director demands a guaranteed later outcome, require a sufficient coarse witness before success or reject the guarantee. A coarse witness is only as strong as its abstraction; do not claim proof of detailed feasibility unless the specialist supplies it.

**Acceptance oracle:** reject the 40 m² and one-window impossible fixtures before facade commitment; preserve the exact-room and window constraints across save/load; verify a feasible variant can be detailed without retroactive changes.

**Adopted F06 contract:** reject both the one-window and 40 m² fixtures before promising the full future interior. Persist the verified/witnessed/pending status, scope, pinned recipe/evidence, assumptions and reservation footprint in the World event transaction. Test authorized partial scope separately: the facade may be committed with an explicitly pending interior only if the director allowed it; it must not be reported as a fulfilled three-room guarantee. Reload must restore reservations and evidence before accepting later generation.

---

## Case 08 — Goal-directed generation from a capability

**Tests:** abstract functional requirements, provider discovery, correlated equipment and aggregate constraints.  
**Baseline references:** Semantic Layer §§5.2, 5.4, 10.2; Implementation Plan §7.

### Director intent

Create a miner in a medieval cave. The miner needs a portable tool that can extract coal, a light source suitable for the cave and a container for supplies. Total equipment mass must not exceed 8 kg. The tool should be inexpensive. Do not specify an item type.

### Proposed director JSON

```json
{
  "entities":[
    {"id":"miner","type":"Person"},
    {"id":"tool","type":"Item"},
    {"id":"light","type":"Item"},
    {"id":"bag","type":"Container"}
  ],
  "require":[
    {"op":"capability","args":[{"ref":"tool"},"extractResource",{"resource":"Coal"}]},
    {"op":"eq","args":[{"ref":"tool.portable"},true]},
    {"op":"capability","args":[{"ref":"light"},"provideLight"]},
    {"op":"contains","args":[{"ref":"miner.inventory"},{"ref":"tool"}]},
    {"op":"contains","args":[{"ref":"miner.inventory"},{"ref":"light"}]},
    {"op":"contains","args":[{"ref":"miner.inventory"},{"ref":"bag"}]},
    {"op":"lte","args":[{"op":"sumDistinct","args":[{"ref":"miner.inventory[*].mass"}]},{"value":8,"unit":"kg"}]},
    {"op":"compatibleTechnology","args":[{"ref":"miner.inventory"},"medieval"]}
  ],
  "prefer":[{"op":"minimize","args":[{"ref":"tool.cost"}],"weight":1}]
}
```

### Fixture catalog and rules

| Candidate | Mass (kg) | Cost units | Capability / condition |
| --- | ---: | ---: | --- |
| tool A | 5 | 2 | coal extraction, medieval |
| tool B | 3 | 4 | coal extraction, medieval |
| tool C | 2 | 1 | stone extraction only |
| lamp L | 2 | 2 | light, requires 1 kg fuel |
| bag B | 1 | 1 | container |

```ts
rule("base:fueled-light", match(LightSource, usesFuel), l => [
  ensure(l.fuelSupply, l.fuelType),
  enoughFuel(l.fuelSupply, l.requiredDuration),
]);
rule("base:carry", match(Person, Item, carriedBy), (p,i) => [
  portableBy(i,p),
  fitsInventory(i,p.inventory)
]);
```

The fixture defines carried fuel as a distinct mass-bearing inventory descendant. The aggregate counts each physical item once, including nested contents, not each graph path or only top-level items. A bag containing fuel does not cause fuel to disappear from mass accounting.

### Hand trace

Tool C is eliminated because its capability signature does not match Coal. Tool A is cheaper but the total is 5+2+1+1=9 kg, violating the limit. Tool B gives 3+2+1+1=7 kg and is feasible. A greedy "pick cheapest tool then generate rest" algorithm fails although a valid equipment combination exists.

The engine discovers candidates through provider capability metadata, then checks actual registered mechanics. A provider advertising extractResource(Coal) with no executable corresponding mechanic cannot satisfy the functional requirement.

### Failure experiments

- Fuel is generated after the inventory aggregate has already been finalized. The plan commits 9 kg.
- The miner's bag and its contents are counted twice because they are reachable through both ownership and containment.
- A medieval technology constraint is treated as a soft context default even though it is explicitly hard in the request.
- A new provider is installed but the core uses a fixed list of tool types.

### Verdict and repair

**PASS (model)** for joint finite selection. **GAP F03/F07** for quantified collection semantics and aggregates over dynamic nested graph scopes. Specify whether an aggregate follows containment recursively, how aliases are deduplicated, when the scope is complete, and how a derived fuel item invalidates the aggregate. **GAP F01** for executable capability verification.

**Acceptance oracle:** return tool B and 7 kg under the fixture; reject all candidates if the limit is below 7 kg; add a compatible new provider and find it without changing the miner or cave rule. Verify actual registered extraction/light mechanics in an integration test.

**Adopted F03 contract:** aggregate membership uses the declared containment traversal and counts each physical identity once. The added fuel obligation invalidates the aggregate; backtrack from tool A to tool B. F01 capability verification and F07 scale remain open.

---

## Case 09 — Reverse discovery, identity and causal history

**Tests:** queries over existing World, inverse planning, open versus closed knowledge, actor identity and narrative facts.  
**Baseline references:** Semantic Layer §§3.1, 5.4, 10.4; Implementation Plan §§2, 4, 11.

### Director intent

Find the person who owns the tavern and has a shop within walking distance of the city gate. If no suitable person exists, the director permits creating a new shopkeeper and workplace in an uncommitted district, but not changing who owns the already committed tavern. The hero must later meet that same person.

### Proposed director JSON

```json
{
  "entities":[
    {"id":"tavern","worldRef":"tavern-17"},
    {"id":"gate","worldRef":"city-gate"},
    {"id":"owner","type":"Person","reuse":"existing-only"},
    {"id":"shop","type":"Shop","reuse":"bind-compatible"}
  ],
  "require":[
    {"op":"owns","args":[{"ref":"owner"},{"ref":"tavern"}]},
    {"op":"owns","args":[{"ref":"owner"},{"ref":"shop"}]},
    {"op":"pathDistanceLTE","args":[{"ref":"shop.entrance"},{"ref":"gate"},{"value":400,"unit":"m"}]}
  ],
  "creationPolicy":{"allowedDistricts":[{"worldRef":"district-uncommitted"}]}
}
```

This request deliberately exposes ambiguity: the fallback "create a new shopkeeper" conflicts with the requirement that the person owns the committed tavern if the ownership fact is complete and immutable. The correct JSON must express the intended alternative explicitly, for example existing tavern owner with a shop, OR a different newly created shopkeeper who is not asserted to own the tavern. If the owner wants to transfer ownership, that is an authorized World action, not a search fallback.

### Authored knowledge

```ts
rule("base:shop", Shop, s => [
  ensure(s.operator, Person),
  worksAt(s.operator,s),
  ensure(s.entrance, Entrance)
]);
```

A shop operator need not own the shop, and the existence of a shopkeeper does not logically imply a Tavern. Host discovery requires explicit provider/rule metadata describing possible satisfiers and their costs or a bounded generative search.

### Trace

Assume the committed ownership relation binds owner Alice; Bob is another person who owns a nearby shop. Alice owns a shop with path distance 600 m. No ownership mutation is allowed.

1. Bind owner to Alice through the committed relation. Bob is not a valid substitution even though he has the desired shop.
2. Search existing shops owned by Alice; reject the 600 m shop.
3. If creating an additional shop owned by Alice is authorized and a suitable parcel is free, generate it with new identity; otherwise fail the first branch.
4. If the director explicitly permits the alternate goal involving a different shopkeeper, solve that branch as written; do not report that Bob is the tavern owner.
5. Return the stable person ID and meeting-place ID for future actions. An unloaded NPC remains the same person.

### Failure experiments

- A query over loaded entities returns no owner while the owner is unloaded. Creation duplicates a committed person.
- Missing ownership is interpreted as false in an incomplete scope, or interpreted as permission to invent past history.
- Automatic reversal of Tavern implies Bartender creates a tavern for every bartender, including someone in a restaurant.
- The engine chooses a role by semantic similarity and merges two persons with similar names.

### Verdict and repair

**GAP F08:** the baseline has forward derivation and suggests goal-directed search, but it does not specify which missing facts are allowed to be created, which are historical facts, or how host-generating rules are indexed. Add explicit query versus ensure versus authorized mutation semantics, creation scope/permission, known-complete relations and indexed goal-producing rule metadata. Never turn a failed read-only query into a mutation.

**Acceptance oracle:** preserve Alice's ownership; return a valid additional shop only if authorized; return an explicit conflict otherwise. A separately authorized alternate branch may choose Bob/new shopkeeper but must not falsely satisfy the original ownership predicate.

---

## Case 10 — Circular rules and world-sized quantifiers

**Tests:** existential recursion, cycle handling, finite scope, constraint explosion.  
**Baseline references:** Semantic Layer §§3.2, 7.2, 12.2.

### Director intent

Generate a city with a market, shops serving the market and housing for their workers. Every shop has a worker, every worker has a home, and every home should be close to a shop. All city buildings must avoid overlap.

### Proposed director JSON

```json
{
  "entities":[{"id":"city","type":"City"},{"id":"market","type":"Market"}],
  "require":[
    {"op":"inside","args":[{"ref":"market"},{"ref":"city"}]},
    {"op":"forall","scope":{"ref":"city"},"type":"Shop","as":"s",
     "expr":{"op":"existsRelated","args":[{"var":"s"},"worker","Person"]}},
    {"op":"forall","scope":{"ref":"city"},"type":"Worker","as":"w",
     "expr":{"op":"existsRelated","args":[{"var":"w"},"home","House"]}},
    {"op":"forall","scope":{"ref":"city"},"type":"House","as":"h",
     "expr":{"op":"existsNearby","args":[{"var":"h"},"Shop"]}},
    {"op":"noOverlapAll","scope":{"ref":"city"},"type":"Building"}
  ],
  "limits":{"entities":1000,"ruleFirings":10000}
}
```

Limits are illustrative solver budget inputs. The engine must also impose trusted upper bounds independent of director input.

### Authored rules

```ts
rule("base:shop-worker", Shop, s => [
  ensure(s.worker, Worker), worksAt(s.worker,s)
]);
rule("base:worker-home", Worker, w => [
  ensure(w.home, House), livesIn(w,w.home)
]);
rule("base:house-shop", House, h => [
  ensureNearby(h, Shop)
]);
```

### Trace and counterexample

Start with one shop S0. It requires W0, which requires H0. H0 requires a nearby shop. If reuse is permitted and S0 can be placed nearby, the loop closes with three witnesses. A solver may bind S0 to the last obligation.

If ensureNearby always creates a new shop, the chain becomes S0 -> W0 -> H0 -> S1 -> W1 -> H1 -> ... . Duplicate suppression by (rule ID, entity ID) does not terminate this chain because every new entity has a new ID.

Now strengthen the rules: every house requires a shop distinct from every shop already in the ancestry of its creation, and every such shop requires a new worker and house. This cannot be satisfied by a finite nonempty world under those semantics. A depth budget is a safety measure, not necessarily a proof of unsatisfiability.

### Failure experiments

- An unbounded forall over all future cities is evaluated by enumerating the universe.
- A recursive negative rule "if there is no shop, create one; if there is a shop, remove it" oscillates.
- A rule derives ever-tighter real intervals without reaching exact equality; the worklist runs indefinitely.
- noOverlap expands to O(n²) pairs instead of a broad-phase spatial operation.

### Verdict and repair

**GAP F07 (critical):** require bounded existential generation, role sharing, safe recursion policy, explicit completeness scopes and specialist global constraints. A practical V1 rule subset can forbid unbounded creation cycles and recursion through negation/defaults; trusted explicit recursive planners may supply termination budgets and finite topology contracts. Use deterministic step budgets and numeric tolerance policies. Report BudgetExceeded/UnsupportedOperation rather than pretending every rule program terminates.

**Acceptance oracle:** reusable cyclic fixture converges to a finite witness; deliberately fresh recursive chain stops within budget without partial commits; unsupported negative cycles rejected; repeated solves show stable graph sizes and no O(n²) materialization for indexed spatial global constraints.

---

## Case 11 — Weighted style, diversity and semantic truth

**Tests:** rule economy, objective semantics, semantic property realization, reproducibility, subjective requirements.  
**Baseline references:** Semantic Layer §§2, 5.3, 6, 7.3, 12.

### Director intent

A castle should be 80% gothic and 70% futuristic, very luxurious. All its ordinary chairs share a recognizable design language but should not be identical. One chair is required to look exactly like another previously generated chair, except for color. A throne should be the most visually impressive object in the room.

### Proposed director JSON

```json
{
  "entities":[
    {"id":"castle","type":"Castle"},
    {"id":"chairs","type":"Chair","count":12},
    {"id":"copy","type":"Chair"},
    {"id":"original","worldRef":"chair-42"},
    {"id":"throne","type":"Throne"}
  ],
  "defaults":[
    {"op":"eq","args":[{"ref":"castle.gothic"},0.8]},
    {"op":"eq","args":[{"ref":"castle.futuristic"},0.7]},
    {"op":"eq","args":[{"ref":"castle.luxury"},0.9]}
  ],
  "require":[
    {"op":"sameDesignExcept","args":[{"ref":"copy"},{"ref":"original"},["color"]]},
    {"op":"neq","args":[{"ref":"copy.color"},{"ref":"original.color"}]},
    {"op":"allDifferent","args":[{"ref":"chairs[*].appearanceVariant"}]}
  ],
  "prefer":[
    {"op":"maximize","args":[{"ref":"throne.visualProminence"}],"priority":10}
  ]
}
```

sameDesignExcept, appearanceVariant and visualProminence need registered meanings; the baseline does not yet provide them. This fixture tests whether these can be implemented compositionally rather than through a custom rule for every prompt.

### Rules and candidate scoring

```ts
rule("style:ornament", Ornamentable, o => [
  prefer(o.ornamentDensity, mul(o.gothic,o.luxury))
]);
rule("style:light", EmissiveSurface, o => [
  prefer(o.emissionIntensity, mul(o.futuristic,0.6))
]);
```

Suppose a normalized parameter x receives preference target 0.9 with weight 3 and 0.2 with weight 1. If the explicitly selected objective is weighted squared deviation, the unconstrained optimum is (3*0.9+1*0.2)/4 = 0.725. If x is hard-bounded to [0,0.5], the optimum becomes 0.5. If the objective instead uses absolute deviation, the unconstrained optimum is 0.9. Therefore "blend preferences by weight" is not a complete algorithm.

Now add 100 identical low-priority preferences due to 100 decorative children. A flat summed objective might overwhelm a high-priority director preference. A lexicographic priority policy or deliberate normalization by scope prevents unintended domination. Neither policy is universally correct; select and document one.

### Trace and failure experiments

1. Resolve shared design context to named provider controls. Style intensities are independent axes and do not need to sum to one.
2. Freeze the referenced original design/recipe for the exact-copy requirement. Distinguish visual/structural equivalence from object identity. The copy gets a new ID.
3. For the 12 chairs, define a finite appearance variant key or minimum difference metric. Distinct IDs alone do not imply visual diversity. Different seeds alone do not guarantee distinct results.
4. If the provider offers only eight allowable appearance variants under hard constraints, requiring 12 distinct variants is impossible within that complete catalog. If visual diversity is only a preference, report deviation.
5. A provider may assign visualProminence=1 to a plain stool unless the property has an authored evaluation meaning. An LLM description of the render is not automatically a mathematical verifier.
6. A global RNG consumed by traversal order produces different style assignments when worker completion order changes. Derive per-role seeds and pin versions instead.

### Verdict and repair

**GAP F01/F09:** define requested versus achieved properties, objective aggregation/priority, representation of shared design and variation, and scope of reproducibility. Subjective "looks gothic" or "most impressive" can be a mapped preference or authored observable proxy; do not promise an objective hard guarantee for arbitrary aesthetic language. Exact shape equivalence can be guaranteed against a pinned recipe/geometry descriptor, not a vague style tag.

**Acceptance oracle:** small numeric objective matches documented math; hard constraints never sacrificed for scores; identical design recipe except permitted fields; unique variant count if declared hard; deterministic result under permuted worker completion order for the same logical inputs and search policy.

---

## Case 12 — Conditional weather and runtime state transitions

**Tests:** time and state meaning, conditional requirements, committed facts versus effects.  
**Baseline references:** Implementation Plan §§2, 9–12; Semantic Layer §§5.1, 7, 9.

### Director intent

If it is cold when the hero arrives, the fireplace must already be burning. When rain starts, the bartender closes the window. After the hero leaves, the fire should go out. The tavern's physical structure must remain stable.

### Proposed director requests

Static initial generation (assuming the arrival time/weather is a known snapshot or reserved initial state):

```json
{
  "entities":[{"id":"t","type":"Tavern"}],
  "require":[
    {"op":"ensure","role":{"ref":"t.fireplace"},"type":"Fireplace"},
    {"op":"implies","args":[
      {"op":"lt","args":[{"ref":"arrival.temperatureC"},5]},
      {"op":"eq","args":[{"ref":"t.fireplace.initialBurning"},true]}
    ]},
    {"op":"capability","args":[{"ref":"t.window"},"OpenClose"]},
    {"op":"capability","args":[{"ref":"t.fireplace"},"Extinguish"]}
  ]
}
```

Proposed separate director-authorized action policy (not part of the baseline static constraint AST; this is an extension to review):

```json
{
  "scenePolicy":[
    {"on":{"event":"RainStarted"},"action":{"type":"Close","actor":{"ref":"t.bartender"},"target":{"ref":"t.window"}}},
    {"on":{"event":"HeroExited","target":{"ref":"t"}},"action":{"type":"Extinguish","actor":{"ref":"t.bartender"},"target":{"ref":"t.fireplace"}}}
  ]
}
```

The policy is scoped to the scene, one-shot or explicitly repeatable, with documented failure and cancellation semantics. An alternative simpler V1 is for the director server to observe the events and send ordinary commands, without client-side triggers.

### Rules and action contracts

```ts
rule("base:fireplace", Fireplace, f => [
  requireCapability(f, Ignite),
  requireCapability(f, Extinguish),
  ensure(f.ventilation, VentilationPath),
  safeClearance(f)
]);
rule("base:window-operation", OperableWindow, w => [
  ensure(w.handle, Handle), reachableInteraction(w,w.handle)
]);
```

Actions Close/Extinguish check actor availability, path, target part, lock and physical state. They emit actual state changes through World events when completed. A rule constructing initial geometry cannot guarantee a future successful action.

### Trace

1. If arrival temperature is a committed fact of -2 °C and the fireplace is newly generated, validate its fuel/mechanic and authorized initial state. If a committed fireplace is currently unlit, use an Ignite action before the scene barrier.
2. If the future weather is unknown, the conditional cannot be reported as already satisfied. The director can arrange an arrival prerequisite or explicitly accept a deferred contingent plan.
3. RainStarted occurs at simulation tick 100. The authorized policy or director sends Close. The bartender may need to walk; completion occurs later, not necessarily at tick 100.
4. If the window is blocked or bartender unavailable, report action failure. No magic transition occurs because a semantic rule asserted window.closed=true.
5. On save restore, reconstruct current fire/window state without replaying historical trigger effects; restore authorized policy state only if it is persisted and supported.

### Failure experiments

- Constraint propagation rewrites an already committed fireplace whenever temperature changes, violating event sourcing and director control.
- The director intends "when rain starts" as an immediate state guarantee; animation and movement introduce latency that the model never expresses.
- The engine changes the unresolved weather variable to warm to avoid creating a fireplace, even though weather is controlled elsewhere.
- A replayed RainStarted event closes a window a second time after restore.

### Verdict and repair

**GAP F10 (critical):** static generation, state predicates, temporal conditions and action effects require separate operational semantics. Distinguish initial facts, planning assumptions, runtime observations, action goals and future obligations. Do not let the constraint solver assign observed or externally controlled variables. For V1, keep temporal orchestration in the director/action scheduler with explicit barriers and failure handling; add a bounded authorized trigger language only if needed.

**Acceptance oracle:** cold initial fixture works; unknown future weather remains conditional; existing unlit fireplace requires an action; runtime rain never changes durable state without a corresponding authorized event; replay does not re-execute actions.

**Adopted F10 contract:** [Semantic §§3.1.1 and 11.2](SEMANTIC_LAYER_PLAN.md#112-static-generation-versus-temporal-execution-f10), [Engine §9](IMPLEMENTATION_PLAN.md#9-commands-actions-events-and-simulation). V1 chooses the server/director-driven event-to-command alternative, not automatic client triggers. Runtime weather is a read-only input. For a new fireplace initial state may be authorized; for an existing unlit fireplace schedule Ignite and wait for success. Keep any client trigger example above as a later extension, not a V1 requirement. Test that no generator assignment mutates committed weather/window/fire state.

---

## Case 13 — A moving car, temporal choreography and camera

**Tests:** space-time constraints, action scheduling, moving coordinate frames, camera feasibility.  
**Baseline references:** Implementation Plan §§4, 9–11; Semantic Layer §10.5.

### Director intent

Two characters talk in the back seat of a moving car. Another character drives. The camera must show both passengers in one shot for a ten-second conversation, after which the vehicle stops and both exit through different doors. One passenger is very tall. The conversation must not begin until all occupants are seated and the car is moving.

### Proposed static generation JSON

```json
{
  "entities":[
    {"id":"car","type":"Car"},
    {"id":"driver","type":"Person"},
    {"id":"a","type":"Person"},
    {"id":"b","type":"Person"}
  ],
  "require":[
    {"op":"distinct","args":[{"ref":"driver"},{"ref":"a"},{"ref":"b"}]},
    {"op":"capability","args":[{"ref":"car"},"Drive"]},
    {"op":"seatRole","args":[{"ref":"driver.seat"},"driver"]},
    {"op":"seatRole","args":[{"ref":"a.seat"},"rear"]},
    {"op":"seatRole","args":[{"ref":"b.seat"},"rear"]},
    {"op":"distinct","args":[{"ref":"driver.seat"},{"ref":"a.seat"},{"ref":"b.seat"}]},
    {"op":"eq","args":[{"ref":"b.height"},{"value":2.0,"unit":"m"}]},
    {"op":"fitsSeated","args":[{"ref":"b"},{"ref":"b.seat"},{"ref":"car"}]},
    {"op":"distinct","args":[{"ref":"a.exitDoor"},{"ref":"b.exitDoor"}]}
  ]
}
```

The rule vocabulary must bind seats and exit doors to the same vehicle and validate access; seatRole alone does not ensure containment. Add those constraints in normalization or ordinary rules.

### Proposed action graph

```json
{
  "steps":[
    {"id":"board","parallel":[
      {"action":"EnterAndSit","actor":"driver","target":"driver.seat"},
      {"action":"EnterAndSit","actor":"a","target":"a.seat"},
      {"action":"EnterAndSit","actor":"b","target":"b.seat"}]},
    {"id":"drive","after":["board"],"action":"DriveRoute","actor":"driver","target":"car"},
    {"id":"talk","when":{"event":"VehicleMoving","source":"drive"},"action":"Conversation","actors":["a","b"],"durationSeconds":10},
    {"id":"shot","during":"talk","action":"FrameBoth","targets":["a","b"]},
    {"id":"stop","after":["talk"],"action":"StopAt","actor":"driver","target":"car"},
    {"id":"exit","after":["stop"],"parallel":[
      {"action":"Exit","actor":"a","target":"a.exitDoor"},
      {"action":"Exit","actor":"b","target":"b.exitDoor"}]}
  ]
}
```

This is a sketch of director protocol semantics, not an implemented schema. In particular, drive must expose a running-state barrier distinct from completion; stop must be compatible with the still-running drive action.

### Rules and trace

```ts
rule("vehicle:seat", match(Person, VehicleSeat, assignedTo), (p,s) => [
  inside(s,s.vehicle),
  eq(p.assignedVehicle,s.vehicle),
  fitsSeated(p,s,s.vehicle),
  reachableEntry(p,s)
]);
rule("vehicle:exit", match(Person, Door, assignedExit), (p,d) => [
  eq(d.vehicle,p.assignedVehicle),
  reachableExit(p,d),
  requireCapability(d,OpenClose)
]);
```

1. Choose a coherent vehicle family with a driver seat and two distinct rear positions. A compact family with a low roof may fail tall-passenger fit; choose another family or allowed configuration.
2. Prepare seat contact frames, doorway volumes and character rig/body bounds. Solve occupancy and entry/exit navigation in the car's local frame.
3. The cinematic scheduler reserves seats, doors, actors and vehicle control. Start boarding actions; conversation waits for successful completion of boarding and the actual VehicleMoving condition.
4. Camera provider checks feasible framing in the prepared cabin, including occlusion and allowed camera placement. During movement it may use a vehicle-local camera transform and follow targets. Static camera visibility is not proof of visibility over the whole trajectory.
5. After ten seconds of actual conversation, stop the car at an accessible location. Only after stopped and doors usable, schedule exits.
6. Report interrupted actions if a door is blocked, the vehicle cannot stop safely within the route, or a passenger becomes unavailable. A generated scene is not a guarantee of future action success.

### Failure experiments

- The solver treats all required predicates as simultaneous static facts: passengers inside the car and outside after exit. That is not a contradiction in time but is contradictory in a single snapshot.
- A scheduler waits for DriveRoute completion before starting talk, but the intended conversation occurs while drive is running.
- Two actors have distinct exit doors, but their paths conflict in a narrow cabin. Resource reservation and temporal planning must handle this.
- Camera framing works in the initial pose, but animation occludes one face mid-shot; no static guarantee exists without trajectory assumptions/validation.
- Reparenting a passenger after entering changes global pose or fails to follow the moving car.

### Verdict and repair

**GAP F10:** semantic spatial feasibility cannot replace temporal action/resource scheduling. Define a separate typed action graph with start/completion/condition barriers, interrupt/cleanup policy and explicit time-scoped predicates. Where future cinematic feasibility matters, providers can expose bounded motion/framing estimates and the director can request a preflight; exact future success remains contingent on simulation. No need for a full temporal theorem prover in V1.

**Acceptance oracle:** tall passenger fits the chosen cabin; no duplicate occupancy; conversation begins after actual moving event; exit begins after actual stop; runtime transforms preserve local attachment; camera validation reports occlusion or a fallback only if authorized. Test interrupting the drive and failing one boarding action.

**Adopted F10 contract:** the scheduler supports actual running-state/condition and success barriers, not only action-completion dependencies. Board success -> VehicleMoving -> talk -> stop -> exit; reserve relevant resources and define interruption/failure policies. Static fit and framing preflight do not guarantee dynamic execution. The action graph sketch above is illustrative; its semantics are adopted, not its exact JSON schema.

---

## Case 14 — Concurrent generation and stale predicate reads

**Tests:** transaction isolation, idempotency, uniqueness, reservations, revision consistency.  
**Baseline references:** Implementation Plan §§2, 8.4, 11–12; Semantic Layer §11.

### Director intent

Two overlapping scene requests arrive concurrently. Both require the only tavern permitted in a district, and both ask for a plot-critical private room. One also reserves the only free riverside parcel for a theater; another request wants a warehouse there.

### Proposed concurrent JSON

Request A:

```json
{
  "commandId":"A",
  "scope":{"worldRef":"district-1"},
  "entities":[{"id":"t","type":"Tavern","reuse":"bind-compatible"},{"id":"theater","type":"Theater"}],
  "require":[
    {"op":"maxCount","scope":{"worldRef":"district-1"},"type":"Tavern","count":1},
    {"op":"ensure","role":{"ref":"t.privateRoom"},"type":"Room"},
    {"op":"inside","args":[{"ref":"theater"},{"worldRef":"parcel-river"}]}
  ]
}
```

Request B:

```json
{
  "commandId":"B",
  "scope":{"worldRef":"district-1"},
  "entities":[{"id":"t","type":"Tavern","reuse":"bind-compatible"},{"id":"warehouse","type":"Warehouse"}],
  "require":[
    {"op":"maxCount","scope":{"worldRef":"district-1"},"type":"Tavern","count":1},
    {"op":"ensure","role":{"ref":"t.privateRoom"},"type":"Room"},
    {"op":"inside","args":[{"ref":"warehouse"},{"worldRef":"parcel-river"}]}
  ]
}
```

### Rules and concurrent trace

```ts
rule("district:tavern-limit", District, d => [
  lte(countWithin(d,Tavern),1)
]);
rule("parcel:exclusive", Parcel, p => [
  lte(countWithin(p,MainBuilding),1)
]);
```

Assume both counts are durable district/parcel policies and their relevant scopes are complete for current committed entities.

1. A and B read World revision R, with no tavern and an empty parcel.
2. Both independently choose a new tavern and use the same parcel. Their provisional entity IDs differ.
3. A commits first at R+1.
4. B's direct write set uses different new IDs, so simple entity-write conflict checking would not detect the duplicate tavern. The predicate read count(Tavern,district) and parcel occupancy have changed.
5. A correct coordinator revalidates B's relevant predicate/range reads and reservations, or conservatively rejects any stale global revision and retries. B reuses the committed tavern/private room, but its warehouse conflicts with the occupied parcel.
6. Return a conflict or seek a different allowed parcel. Do not silently drop the warehouse requirement. Repeated command A with the same idempotency key returns its recorded outcome; a different payload with that key is rejected.

### Failure experiments

- Revalidation checks only updated entity IDs, missing phantom rows that change a count or existential query.
- A and B use deterministic role IDs derived only from local names; unrelated scopes accidentally collide.
- A stale worker uploads buffers or commits a late result after cancellation.
- Two tabs both act as authoritative writer for the same save.
- A crash occurs between durable world commit and response; retry creates duplicate entities because outcome/dedup metadata was not atomically persisted.

### Verdict and repair

**GAP F11 (critical):** the baseline already requires revision checking and one writer, but fine-grained "nonconflicting" commits need predicate/read-set tracking, including negative lookups, range queries, topology boundaries and catalog revisions. Begin with conservative whole-World revision compare-and-swap and serial commit validation; introduce finer-grained isolation only after proving it sound. Reserve exclusive resources, atomically persist idempotency outcome with mutations, and fence stale workers/tabs.

**Acceptance oracle:** simulate both orderings and the crash/retry schedule; at most one tavern and one parcel occupant; shared private room identity preserved; no stale/cancelled result commits. A and B may have different winner ordering, but invariants must hold under every permitted ordering.

**Adopted F11 contract:** [Semantic §11.3](SEMANTIC_LAYER_PLAN.md#113-serial-commit-fencing-and-retry-f11), [Engine §12](IMPLEMENTATION_PLAN.md#12-persistence-and-save-games). V1 rejects every stale authoritative base revision under the serialized commit path. A commits; B re-reads, rebinds the shared tavern and discovers the parcel conflict. Atomic durable command hash/outcome, writer epoch and branch/job tokens fence duplicate, crash and late output cases. Test two tabs and a crash immediately after durable commit before response; replay must return the original result. Fine-grained predicate-read validation is deferred, not optional in a future fine-grained merge implementation.

---

## Case 15 — Persistence, pack upgrades and stable semantic parts

**Tests:** replay without semantic drift, version pinning, nondeterminism, provider compatibility.  
**Baseline references:** Implementation Plan §§7, 10, 12; Semantic Layer §§7.3, 11.

### Director intent

Generate a tavern, place a cup on a table, and have the hero sit in a particular chair. Save at a safe point. Upgrade the furniture pack and load the save; the director expects the same tavern, same cup placement and same chair occupancy. The old provider had a semantic part named seat; the new provider changes its hierarchy and dimensions.

### Proposed requests

Initial generation:

```json
{
  "entities":[{"id":"table","type":"Table"},{"id":"cup","type":"Cup"},{"id":"chair","type":"Chair"}],
  "require":[
    {"op":"onSurface","args":[{"ref":"cup"},{"ref":"table.topSurface"}]},
    {"op":"capability","args":[{"ref":"chair"},"Sit"]}
  ]
}
```

After generation, issue a separate Sit action and Save.Create at the required barrier. Load the original slot after pack upgrade. These are protocol operations described in the parent plan; no new semantic generation request should be automatically emitted on restore.

### Authored provider contracts

```ts
provider("furniture:chair", {
  version: "1.0.0",
  parts: ["seat", "backrest"],
  capabilities: [Sit],
});
```

Version 2 exposes `seat/main` and changes seat height. An identical seed does not guarantee equivalent geometry or part paths. A migration must explicitly map semantic parts and preserve or legitimately transform dependent state.

### Trace

1. Commit stable entity IDs, selected provider/content hash, concrete params, relevant layout transforms, part IDs/bindings, cup attachment and actor seat state. The action outcome is recorded in the event pipeline.
2. Pin catalog/rule/mechanic versions needed to restore. If the geometry algorithm is not reproducible under supported platforms, retain the required artifact or sufficient exact descriptor.
3. Save an atomic checkpoint of World and director context at the same revision.
4. On load, resolve the pinned old provider and replay reducers. Do not rerun current generation rules against the old facts.
5. If old provider unavailable, return PackageUnavailable or execute an explicit tested migration. Do not silently substitute version 2.
6. If a migration is permitted, verify cup/support frame, seated character contact and all dependent references; if incompatible, fail migration or request an authorized in-world change. Loading an old slot creates a separate continuation per the parent plan.

### Failure experiments

- The seed and provider ID are stored but no version/hash. A new algorithm changes object dimensions.
- A stable part key is reused for a different semantic meaning, causing the character to sit in the backrest.
- A save contains unresolved provisional constraints with no pinned rule version or reservation state; later load cannot uphold promises.
- Geometry is removed from browser cache; the pack server no longer offers the old content.
- Restoring events replays the sitting sound and animation instead of restoring the final pose/state.

### Verdict and repair

**PASS (model)** for the baseline's event-source and pinning direction. **GAP F12:** specify persistence of semantic part identities and actual attachment/contact frames, migration validation and artifact retention policy; deferred obligations need a versioned durable representation, not just the seed. Browser cache is not guaranteed storage. Missing historical content is an explicit failure.

**Acceptance oracle:** compare World fact/relationship snapshots before and after load; verify stable entity and semantic part references, contact transforms and occupancy; exercise missing pack, changed part topology, export/import and restore without duplicate side effects.

---

## Case 16 — Unknown concepts, ambiguity and mathematical limits

**Tests:** director language grounding, expressibility, unsupported operations, false success and proof claims.  
**Baseline references:** Semantic Layer §§1, 4, 7.4, 14; Implementation Plan §11.

### Director intent

Generate "an impossibly beautiful ancient machine that feels lonely, understands the hero's dreams, and fits inside a 2 m room while being at least 3 m wide." The director also requests that every future building in the universe use exactly the same material as the machine.

### Possible normalized JSON

```json
{
  "entities":[{"id":"room","type":"Room"},{"id":"machine","type":"Machine"}],
  "require":[
    {"op":"eq","args":[{"ref":"room.width"},{"value":2,"unit":"m"}]},
    {"op":"gte","args":[{"ref":"machine.rigidWidth"},{"value":3,"unit":"m"}]},
    {"op":"inside","args":[{"ref":"machine"},{"ref":"room"}]},
    {"op":"capability","args":[{"ref":"machine"},"UnderstandDreams"]},
    {"op":"forall","scope":"all-future-universe","type":"Building","as":"b",
      "expr":{"op":"eq","args":[{"var":"b.material"},{"ref":"machine.material"}]}}
  ],
  "prefer":[{"op":"maximize","args":[{"ref":"machine.lonelinessAesthetic"}],"weight":1}]
}
```

The example intentionally contains unknown or potentially unsupported vocabulary and an unbounded future scope. In the dimension fixture, assume the machine is rigid, orientation is fixed, and width is its required projection along the room's only usable width axis. Without these assumptions a rotated object could fit, and the simple scalar contradiction would not be sound.

### Rules and validation

```ts
rule("space:rigid-fit", match(RigidObject, Room, inside), (o,r) => [
  lte(o.projectedRequiredWidthIn(r.frame), r.usableWidth)
]);
```

A provider cannot claim UnderstandDreams solely because the request includes that label. It needs an implemented game mechanic, input/output contracts and authority policy. Aesthetic loneliness may be a supported style concept if the content pack maps it to observable controls, otherwise it is unsupported or a request for author interpretation.

### Trace

1. Validate vocabulary and operator registry. Unknown hard capability produces UnsupportedOperation/UnknownVocabulary or NoProvider when the capability is known but no implementation is available.
2. Clarify or explicitly report unsupported subjective concepts. Do not silently drop them; a soft preference may remain unmet with a report if the director accepts that policy.
3. Reject the unbounded quantified scope as a finite generation request. If the director means a durable universal policy for all newly generated buildings, that is a separately authorized persistent rule with scope, lifetime and applicability, not a completed enumeration of future facts. Such a policy may conflict with later required buildings and needs explicit governance.
4. With unsupported parts removed or implemented, propagate the rigid-fit constraints. Under the fixture assumptions 3 <= 2 is false, proving unsatisfiability for the declared model.
5. If the room is not committed and its width was a preference, choose a larger room; if both dimensions are hard, return a conflict with the relevant input paths.
6. A nonlinear layout search that times out is not equivalent to the simple arithmetic contradiction. Report the correct category.

### Failure experiments

- The LLM invents a JSON operator and engine ignores it, then returns success.
- A natural language "near" is mapped inconsistently to center distance, surface clearance or walking distance in different rules.
- A request to generate an infinite world is treated as a finite forall and returns vacuous truth over the current loaded entities.
- A generic solver accepts arbitrary TypeScript predicates and promises complete reverse solving. Arbitrary programs and unrestricted recursion do not have such a guarantee.
- A solver claims unsatisfiability after a fixed number of random samples.

### Verdict and repair

**LIMIT + GAP F13:** "any requirement" must mean any composition expressible through supported typed primitives, plus trusted extension points. Add operation metadata with precise semantics, units, coordinate/temporal frame, ownership of variables, feasibility checking and supported propagation. Use strict vocabulary discovery and validation; surface ambiguous interpretations and unsupported goals. No general architecture can infer every novel human concept or guarantee all arbitrary program constraints are decidable.

**Acceptance oracle:** unsupported operations never silently succeed; precise contradiction reported only under its stated assumptions; unbounded requests rejected or transformed into an explicitly authorized policy; preserve diagnostic paths back to director input. Test that a feasible alternate interpretation is offered as a proposal, not silently chosen.

---

## Findings and proposed decisions

The logical foundation survives the review: a typed graph, composable rules and a solver over coherent alternatives can represent all the finite structural examples. **No case demonstrates a need for a separate Template entity or a different graph representation.** However, the architecture is not yet a complete executable specification. Several failure modes are serious enough to block implementation of the affected subsystem until their semantics are fixed.

The priorities below are the original review classification. The six Critical repairs are now adopted design requirements; the remaining seven findings stay open. The table's Proposed repair column preserves the original rationale; see the adoption register below for the current normative contracts.

| ID | Priority | Weak point | Proposed repair | Affected plans / cases |
| --- | --- | --- | --- | --- |
| F01 | High | A requested semantic property or capability can be copied into output without actual realization. Subjective appearance has no universal verifier. | Provider semantic binding/realization contract; distinguish requested, supported and achieved values; validate executable capabilities; subjective proxies/preferences rather than false hard guarantees. | Semantic §§3,5,8; Asset SDK; cases 1,8,11 |
| F02 | High | Context inheritance from current containment may rewrite design, culture or clothing when an entity moves. | Separate generation-time design context, origin/ownership and live environmental context via per-property source/lifetime policies; commit intrinsic properties; runtime changes use events. | Semantic §6; World model; case 1 |
| F03 | Critical | Existential ensure, collection counts and role reuse are ambiguous across rules; greedy aliasing or always-create both fail. | Explicit role variables, stable binding keys, reuse/new policy, identity/distinctness, complete-scope semantics and search over witnesses. Aggregates deduplicate physical IDs. | Semantic §§3,7; cases 2,8 |
| F04 | Critical | Defaults, guarded subtype choices and negative conditions are retractable, unlike ordinary monotonic facts. | Guarded constraints, branch-owned support/provenance, rollback and affected-component recomputation; safe negation/recursion subset; effective rule overlay immutable per scope. | Semantic §§5–7; cases 3,4 |
| F05 | Critical | Leaf-first builders cannot resolve cyclic parent/child/terrain dependencies; heuristic failure can be mistaken for proof. | Shared specialist variable contracts, prepare/layout/build iteration, typed witness/cut/rejected-assignment/unknown results, final joint verifier and coordinator-owned task graph. | Both plans' generation/SDK sections; case 5 |
| F06 | Critical | Deferred requirements and coarse plans do not automatically preserve future feasible detail. | Explicit commitment extent, durable obligations and reservation footprints, sufficient coarse witnesses for promised future outcomes; distinguish success for current scope from unresolved future goals. | World/streaming/persistence/protocol; semantic §11; cases 6,7 |
| F07 | High | Quantifiers, recursive entity creation and naive pairwise expansion can explode or fail to terminate. | Bounded scopes/cardinalities, role reuse, safe rule subset, global spatial/aggregate propagators, deterministic budgets and indexed matching; unsupported or exhausted results. | Semantic §§3,7,12; cases 6,8,10 |
| F08 | High | Reverse generation and query fallback can invent historical facts or create entities without permission. | Separate query/ensure/mutate, explicit reuse and creation policies, completeness metadata, goal-producing rule indexes; no automatic inverse implication. | Director protocol, World and semantic §5.4; case 9 |
| F09 | Medium | "Weighted mixing", visual diversity and reproducibility lack precise objective/variation semantics. | Define objective tiers, normalization and seed policy; registered design signatures/variation metrics; validate hard uniqueness; document nonuniform sampling. | Semantic §§2,6,7; case 11 |
| F10 | Critical | Static generation cannot represent future state changes, simultaneous actions or guarantees over a moving scene. | Distinguish variable ownership and time scope; temporal action graph, lifecycle barriers, resource reservations, contingency reporting and authorized runtime triggers if needed. | Action scheduler, director protocol, persistence; cases 12,13 |
| F11 | Critical | Fine-grained commit validation may miss phantom predicate reads, stale jobs and crash retries. | Conservative global revision check initially; predicate/read-set and reservation validation before finer concurrency; writer fencing and atomic idempotency records. | World, streaming, protocol, persistence; case 14 |
| F12 | High | Stable entity IDs/seed are insufficient for part references and reproducible restore across pack upgrades. | Persist actual bindings, part/attachment contracts and recipe hashes; retain required artifacts/dependencies; versioned obligation state and verified migration. | Asset SDK, saves, semantic §11; case 15 |
| F13 | High | Arbitrary director language does not imply supported, decidable constraints; ambiguous spatial/temporal predicates can mislead. | Typed operation contracts, discovery, explicit interpretation and authority, unsupported result, bounded solving and proof-status distinction. | Semantic IR, director protocol; cases 5,12,16 |

### Critical repair adoption register

| Finding | Status | Normative contract | Required executable regression gate |
| --- | --- | --- | --- |
| F03 | ADOPTED (design); unverified | [Semantic §3.3](SEMANTIC_LAYER_PLAN.md#33-collections-identity-and-existential-bindings-f03) | Cases 2, 8: role unification, reuse/new search, capacity, complete scopes and aggregate identity; finite oracle |
| F04 | ADOPTED (design); unverified | [Semantic §5.1.1](SEMANTIC_LAYER_PLAN.md#511-active-support-and-guarded-derivation-f04), [§7.2.1](SEMANTIC_LAYER_PLAN.md#721-reversible-evaluation-algorithm-f04) | Cases 3, 4: branch/default rollback equals fresh solve, independent support survives, immutable overlays |
| F05 | ADOPTED (design); unverified | [Semantic §8.2](SEMANTIC_LAYER_PLAN.md#82-coordinator-and-bidirectional-specialist-protocol-f05) | Case 5: shared portal, scoped proven cut, exact rejection vs unknown, joint verifier |
| F06 | ADOPTED (design); unverified | [Semantic §11.1](SEMANTIC_LAYER_PLAN.md#111-commitment-scope-and-deferred-obligations-f06) | Cases 6, 7: impossible promise rejected; sufficient witness/reservation, authorized partial, reload |
| F10 | ADOPTED (design); unverified | [Semantic §11.2](SEMANTIC_LAYER_PLAN.md#112-static-generation-versus-temporal-execution-f10), [Engine §9](IMPLEMENTATION_PLAN.md#9-commands-actions-events-and-simulation) | Cases 12, 13: external read-only inputs, actual action barriers, failure and replay |
| F11 | ADOPTED (design); unverified | [Semantic §11.3](SEMANTIC_LAYER_PLAN.md#113-serial-commit-fencing-and-retry-f11), [Engine §12](IMPLEMENTATION_PLAN.md#12-persistence-and-save-games) | Case 14: exact revision rejection, writer/worker fencing, atomic dedup and crash/retry |

F01, F02, F07, F08, F09, F12 and F13 remain open for separate review; incidental safeguards required by the adopted six do not close those broader findings.



### Adopted design direction and implementation priorities

1. **Keep the three semantic concepts. Strengthen their execution model, not the entity taxonomy.** The missing pieces are variable/binding semantics, support/retraction, scope and specialist contracts. These can be implemented as solver state and metadata rather than new independent semantic systems.
2. **Define three kinds of state clearly:** immutable committed World facts, reversible provisional search state, and durable deferred obligations/reservations. Add explicit ownership and time scope to properties and variables; static generation cannot choose runtime observations or rewrite history.
3. **Define a protocol for cooperating solvers.** A parent layout may receive prepared children, but parent and child choices can be coupled. Require shared coordinate/variable semantics, typed feedback and final verification, not just arbitrary nested builder calls.
4. **Make the promise boundary explicit.** Coarse world generation is compatible with partial materialization, not with promising future outcomes without evidence. Store feasibility witnesses where the director depends on future geometry.
5. **Stage temporal features separately.** Use existing World actions and director scheduling for runtime conditions in V1. Static semantic requests establish preconditions and initial state; richer contingent/temporal plans can be introduced after action contracts are working.
6. **Prefer conservative correctness before sophisticated performance.** Recompute affected provisional components rather than implement full truth maintenance immediately; serialize commits with revision checks rather than prematurely optimize concurrent transactions; use finite fixtures to verify solver behavior before nonlinear/global optimization.

### What not to add

- No separate Template runtime concept merely to select coherent families.
- No universal solver that promises to handle unrestricted TypeScript predicates, arbitrary nonlinear geometry, infinite quantifiers and all future action sequences.
- No enormous registry of rules for every combination of object, style and epoch; use capability/property interfaces and contextual mapping, but acknowledge that novel semantic concepts still need authored knowledge.
- No automatic history rewriting or "best effort" silent dropping of mandatory requirements.
- No claim that a sampled result, a proof of abstract feasibility and a fully validated materialized world are the same thing.

## Suggested implementation gate

Implement the smallest falsifiable vertical slice before scaling content. The six adopted critical repairs are required gates in the corrected implementation roadmap. Other proposed experiments remain review items; these gates do not replace the roadmap.

| Gate | Required experiments | Evidence |
| --- | --- | --- |
| G0 — IR semantics | Cases 2–4, 8, 10, 16 on finite pure fixtures | JSON/TS parity; brute-force oracle; binding, branch rollback, guard/default and proof-status tests |
| G1 — Provider realization | Cases 1, 3, 11 | Actual parameter assignments, deterministic seeds, semantic binding validation, screenshots and objective tests |
| G2 — Coupled layout | Cases 5, 6 | Shared part/coordinate contracts, exact geometry fixture, specialist feedback traces, route/navigation verification |
| G3 — Incremental World | Cases 7, 9, 14, 15 | Commit/reuse/query policies, deferred witness tests, stale/duplicate schedules, replay and missing-pack tests |
| G4 — Live director scene | Cases 12–13 | Action traces, time-scoped outcomes, moving-frame integration, failure and restore tests |
| G5 — Scale | Cases 6, 10, 11 at growing bounded sizes | Measured time/memory/branch counts, budget behavior, indexed global constraints, no silent failure |

### Test-harness shape

**Additional Stage 1 variants of cases 03, 07, 11, 14 and 15.** Use the same finite fixtures with the following changes. The historical verdicts above describe their original baseline.

- Refute provider A with a dimensional bound and exhaust provider B's search without proof. The parent reports unresolved. Supply a third eligible, checked design and require success. Exhaustively refute all alternatives in the genuinely finite variant and require a scoped proof.
- Promise two distinct buildings in the only available exclusive parcel. Each has a feasible placement in isolation. The joint guarantee must fail or obtain a second permitted parcel before publication. After a restart the first reservation still protects its owner.
- Install two setting packs exporting the same display label. Request two class instances and one persistent named subject in a strict setting. Start two same-revision requests for the subject from different chunks, reverse worker order, reload it cold and remove the original resource. Require distinct class IDs, at most one subject binding and explicit dependency failure. A subsequent demand for that subject at a contradictory committed pose cannot create a copy. A permitted crossover applies only to its declared scope. [B15](BUILDER_ARCHITECTURE_PLAN.md#121-builder-regression-gates) · [Stage 1 fixtures](STAGE_1_WORLD_GENERATOR_PLAN.md#positive-release-fixtures)

Each future executable fixture should contain:

```text
fixtures/semantic/<case>/
  request.json                # normalized director input
  catalog.ts                  # small pinned types/providers/rules
  initial-world.json          # committed facts, completeness, revision
  expected.json               # invariants, allowed result categories and evidence
  variants/                   # adversarial modifications and expected failures
  oracle.ts                   # brute-force or independent verification where finite
  visual/                     # seeded layout/asset evidence when relevant
```

Do not use a golden serialized plan as the only oracle: several different plans can satisfy the same requirements. Check hard invariants and allowed solution sets; assert exact selected values only for deterministic fixtures or uniquely forced choices. Use a small complete enumerator as a reference for finite CSP tests. Add permutation tests for rule order, candidate order and worker completion order; metamorphic tests that adding a hard constraint cannot expand the feasible set in a fixed effective rule model; and rollback tests comparing a reused session with a fresh solve. Defaults and changes to rule overlays alter the effective model, so the monotonicity assertion does not apply indiscriminately to those changes.

Track all negative outcomes separately. A request intentionally designed to be impossible passes the test when the engine returns a justified rejection without side effects. A request intentionally exhausting a budget passes when it returns BudgetExceeded rather than Unsatisfiable. A request containing an unsupported operator passes when validation identifies that exact input path. Any returned successful plan must be independently checked before it can enter World.

**Final assessment:** the proposed architecture is a plausible and expressive foundation, not a proof of universal generation. The stress cases expose gaps at the boundaries between logical constraints, entity identity, geometric feasibility, partial world commitments and temporal execution. F03–F06, F10 and F11 have now been incorporated into the corrected plans at the design level. Implement and execute their acceptance gates before building a large content catalog. The remaining seven findings still require separate review; no automated runtime test has been executed.
