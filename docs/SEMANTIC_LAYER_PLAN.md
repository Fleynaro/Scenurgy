# Scenurgy — Semantic Layer and Constraint Resolution Implementation Plan

> **Version:** 0.4 — setting-scoped resolution and proof scope
>
> **Status:** Design with owner-approved critical corrections; not an implemented API  
> **Parent plan:** [Engine Architecture & Implementation Plan](IMPLEMENTATION_PLAN.md)  
> **Scope:** Director requirements, semantic knowledge, procedural generation, parameter resolution and spatial feasibility.

**Design validation:** [Adversarial stress tests](SEMANTIC_LAYER_STRESS_TESTS.md) (F03, F04, F05, F06, F10 and F11 are adopted design requirements; executable acceptance gates remain pending).

**Issue status and resolution history:** [PROJECT_ISSUES.md](PROJECT_ISSUES.md). The F and N identifiers used below are permanent references to that register. N01–N08 are adopted in the [engine plan](IMPLEMENTATION_PLAN.md); relevant semantic boundaries are specified below.

## Contents

1. [Purpose and decisions](#1-purpose-and-decisions)
2. [Mathematical model](#2-mathematical-model)
3. [Minimal semantic representation](#3-minimal-semantic-representation)
4. [One representation, two authoring interfaces](#4-one-representation-two-authoring-interfaces)
5. [Rules and coherent families](#5-rules-and-coherent-families)
6. [Context, inheritance and overrides](#6-context-inheritance-and-overrides)
7. [Resolution algorithm](#7-resolution-algorithm)
8. [Builders and spatial solvers](#8-builders-and-spatial-solvers)
9. [Worked scenario: a complex tavern](#9-worked-scenario-a-complex-tavern)
10. [Additional demanding scenarios](#10-additional-demanding-scenarios)
11. [Incremental world generation, commitments and persistence](#11-incremental-world-generation-commitments-and-persistence)
12. [Diagnostics, validation and performance](#12-diagnostics-validation-and-performance)
13. [Implementation sequence and acceptance tests](#13-implementation-sequence-and-acceptance-tests)
14. [Open implementation decisions](#14-open-implementation-decisions)

## 1. Purpose and decisions

**Fundamental director freedom requirement (MANDATORY): The director may specify any characteristics of the future world at any level of abstraction, from global distributions to precise details of individual objects. Everything left unspecified is chosen autonomously by the engine within the given context, rules and constraints.**

The director may combine coarse intent with sparse exact pins, named exceptions, bounded counts, ranges, densities, distributions, relationships, and scoped rules at any depth. No mandatory world hierarchy or pre-enumerated list of ordinary objects, coordinates, or connections may be imposed on the director. Unknown or omitted is not zero, prohibition, or a demand to fill every gap: exactly two isolated houses in a field must remain two, while a dense residential region may need the engine to choose many houses. Explicit hard constraints and committed facts are preserved; replaceable defaults and preferences guide only free choices. Accept open-ended intent through extensible vocabulary; report unsupported requirements, contradictions, and exhausted budgets honestly. This is a requirement on expressiveness and autonomous completion, not a promise of unlimited content or computation.

Represent unspecified details as free domains or bounded provisional collections, not missing mandatory input fields. Support symbolic multiplicity, aggregate capacity, exact/ranged counts, typed density/distributions, scoped quantifiers over later inferred members, and defaults with explicit local exceptions. Rules may derive new bounded obligations, roles and candidate domains; selected specialist results may activate further rules within the same reversible attempt. Distinguish explicit prohibitions, ordinary defaults and incomplete membership. The director need not enumerate collection members unless individual identities are part of the intended scene.

The director describes **what should be true of the world**, not how meshes, rooms, roads or animations should be constructed. The semantic layer turns incomplete, abstract and potentially interdependent requirements into a consistent generation plan. It must be possible to leave most details to the engine, constrain only a few plot-critical entities, reuse existing entities, express relationships and quantify over collections.

The primary problem is **constraint satisfaction over a structured, partially unknown world**. Requirements narrow the space of permissible configurations; authored knowledge defines coherent object families and relations; a seeded search selects a feasible configuration. A builder receives concrete typed inputs, not natural language or an arbitrary bag of independent random values.

Accepted design direction:

- Use a native TypeScript object/relationship graph with stable IDs and typed indexes. No external semantic graph standard, query language or general-purpose ontology reasoner is required.
- The conceptual core consists of **Entity, Constraint and Rule**. Domains, references, expressions, selectors, cardinalities and types are value representations or vocabulary metadata used by those three concepts.
- Do not introduce an independent Template abstraction, catalog, inheritance engine or resolver. A reusable abstract object definition or named specialization is expressed using types and ordinary rules. A helper for authoring those rules is not a new runtime entity.
- Rules derive obligations and constraints; a solver propagates them and searches alternatives. Rules alone do not constitute a solver.
- The director submits validated JSON. Trusted pack authors write a concise, typed TypeScript DSL using functions and combinators; both compile to the same canonical semantic representation. Ordinary TypeScript is available to authors for constructing rules and implementing registered specialized operators, but arbitrary director-supplied code is never executed.
- Use one logical constraint system, with multiple cooperating solvers where appropriate. There is no requirement to solve all world geometry using a single mathematical backend.
- Context consists of arbitrary typed properties and relationships. Continuous style intensities and other numeric profiles are useful, but are not the representation of the entire semantic layer.
- Explicitly distinguish commitments, hard obligations, replaceable defaults and soft preferences. Never silently relax a hard constraint or change a committed fact.
- Extensibility comes from composable vocabulary, rules, providers and registered operations, not special cases in the core for each genre or object.
- The goal is to support arbitrary **expressible** requirements, including director-defined combinations and scoped rules. Unknown concepts, unavailable capabilities, contradictions, unbounded requests and exhausted search budgets must be reported, not pretended away.

The six critical repairs are normative: explicit reference-variable binding; reversible rule evaluation; a coordinator for coupled specialists; evidence-backed scoped commitments; static/temporal separation; and serial, revision-checked World commitment. These are implementation contracts, not additional fundamental semantic entities. Where examples use shorter syntax, the contracts in sections 3, 5, 7, 8 and 11 take precedence.

The old Fantasy GPT implementation demonstrated useful ideas: weighted alternatives, reusable compositions, final-family selection, local references, context matching and delayed randomization. Preserve their intent while fixing limitations such as independent property choices, order dependence, shallow context propagation, incomplete backtracking and silent omission of required array elements. Do not port its special-purpose operations wholesale.

## 2. Mathematical model

Let D describe the initial domains of all relevant variables (including types, providers, counts, entity references, scalar properties and geometric variables). Let C contain all active mandatory constraints and F contain committed facts. A valid solution is a configuration x in D satisfying every member of C and F.

```text
valid = { x in D | every hard constraint holds AND committed facts hold }

preferences(x) = weighted or lexicographically ordered soft scores

result = a seeded, feasible selection from valid, guided by preferences
```

The representation of valid is normally implicit: domains, disjunctions and relations, not an explicitly enumerated multidimensional space. Intersecting independent intervals is insufficient: a chair and table may each be valid on their own yet have incompatible heights. A coherent family is itself a conjunction of restrictions; alternative families form a disjunction, not a field-wise union that discards correlations.

Example: a Chair may be a FourLeggedChair, PedestalChair or CantileverChair. Each choice activates its own structural constraints. If the director requires a central support, the four-legged and cantilever alternatives can be eliminated. The selected family can still permit many materials, dimensions and finishes. The exact same mechanism works for fictional item families, house roof types, vehicle interiors and room layouts.

A resolved semantic plan may leave positions and other geometry-owned variables symbolic until the spatial solver runs. The completed plan must satisfy the combined constraints. A partial solution is not proof of global feasibility.

Weighted alternatives are not hard restrictions. A sampling weight is not an absolute probability of occurrence; rejected candidates, correlations and feasibility checks change the distribution. V1 promises deterministic, varied feasible choices, not statistically uniform sampling across arbitrary constrained spaces.

## 3. Minimal semantic representation

### 3.1 Entities, types and identity

An entity is a graph node with a stable ID, typed properties and references to other nodes. It may represent a physical object, a location, a semantic part, a group or another meaningful concept. Type declarations define vocabulary and subtype relations; they are not automatically instantiated objects.

```ts
// Illustrative internal contracts, not final SDK signatures.
type EntityId = string;
type SymbolId = string;
type Ref = { entity: EntityId; path?: readonly string[] };

type Domain =
  | { kind: "unknown" }
  | { kind: "exact"; value: Value }
  | { kind: "range"; min: number; max: number; integer?: boolean; unit?: string }
  | { kind: "set"; values: readonly Value[] };

type Value = null | boolean | number | string | Ref
  | readonly Value[] | { readonly [key: string]: Value };

interface SemanticEntity {
  readonly id: EntityId;
  readonly typeDomain: Domain;
  readonly properties: Readonly<Record<SymbolId, Domain>>;
  readonly status: "provisional" | "committed";
}

interface Constraint {
  readonly id: string;
  readonly expression: Expr;
  readonly strength: "hard" | "default" | "soft";
  readonly source: Provenance;
  readonly priority?: number;
  readonly weight?: number;
}
```

Expr is a typed, versioned, serializable AST. Relations such as inside(a,b), owns(a,b) and connects(a,b) are typed predicates or reference properties; a relationship index is an efficient derived storage structure, not a second source of truth. Type domains can hold multiple candidates until a branch commits to one. A reference identifies an entity, not a copied object. Entity IDs, relation signatures, property names, units and namespaces are validated. Distinguish object identity from type equality and equal property values.

Native vocabulary registration supplies type/subtype edges, applicability, property schemas, units, requiredness, inheritance policy, relation signatures and operator metadata. Type inheritance must be acyclic; support multiple parents and capability interfaces. Explicitly declare mutually exclusive families when appropriate: subtype membership is not automatically exclusive.

Unknown is not false, zero, null or absent. A collection with a known complete membership may be closed for quantification; an ungenerated city or unloaded region is not an empty collection. Store absence and completeness explicitly. Committed but unloaded entities remain queryable.

### 3.1.1 Variable ownership and lifetime (F10)

Each symbolic variable has a declared type/domain, owning subsystem, scope and lifetime. Ownership is independent of whether a value happens to be known. Classify variable access before solving:

| Kind | Solver access | Examples |
| --- | --- | --- |
| Provisional generation decision | May assign within its domain; retract on backtrack | New chair family, room dimensions, new initial pose |
| Specialist-owned decision | Shared symbolic variable; assigned by the declared specialist and checked by coordinator | Portal transform, road crossing position, clearance |
| Committed fact at a revision | Read-only in generation | Existing chair shape, current occupancy, established owner |
| External observation / runtime state | Read-only snapshot or explicit unresolved input; not a search choice | Actual weather, vehicle motion, player position |
| Future state / action outcome | Not a static assignment; action graph or deferred conditional obligation | Window closed after rain, hero seated after Sit |

An initial-state field of a newly generated entity can be a generation decision only if initialization is explicitly permitted by its schema and the request. An observation with unknown value must not be sampled merely to satisfy a goal. Conditional constraints over unknown external facts can remain contingent; a universally guaranteed condition must be validated over its declared alternatives, not by selecting a convenient value. Runtime changes require authorized commands/actions and events. Intrinsic committed properties are not re-inferred when context changes.

A transient observation carries its source, sampling tick/epoch and lifetime. A static receipt can cite it as of that tick. If publication or an action requires the condition to hold at effect time, recheck it under the corresponding authority barrier or an authorized safe window. The whole-World revision can remain equal while a body moves. A mixed stale observation and current durable snapshot cannot certify a current precondition. Return unresolved or retry within budget when a current check cannot be made.

### 3.2 Expressions and constraints

Use a small composable core, adding operations only when justified by consumers:

| Category | Initial operations |
| --- | --- |
| Values and domains | exact, set membership, integer/real ranges, unit conversion |
| Logic | and, or, not, implication, conditional, type membership |
| Arithmetic | equality, inequality, add, subtract, multiply, min/max, clamp; bounded supported nonlinear expressions |
| References | entity ID, typed property path, identity equality/difference, semantic part reference |
| Collections | bounded count, exists, forall, distinct, sum, group and filter over typed scopes |
| Relations | contains, owns, partOf, supports, connects, occupies and registered predicates |
| Spatial | inside, near, distance, facing, westOf, onSurface, noOverlap, accessible, connectedPath |
| Preferences | weighted target, interval, type preference, explicit priority |

Each operation has a signature, validation, evaluation and, where supported, a propagation or specialist-solver adapter. Arithmetic over unknowns is symbolic. For example eq(height, mul(floors, floorHeight)) is not a JavaScript boolean. For unsupported symbolic operations, allow an explicitly registered bounded check-only implementation; do not claim reverse propagation or completeness.

Quantifiers are scoped. For every chair in a hall includes chairs subsequently introduced by rules within that generation scope. Universal constraints must be checked after expansion and before commit. Existential obligations have stable bindings and bounded multiplicity. Negative existence requires a complete scope or an explicit prohibition on future generation. An absence of evidence cannot activate a negated predicate accidentally.

### 3.3 Collections, identity and existential bindings (F03)

A role is a typed reference variable with a candidate domain of compatible entity identities and, where permitted, a bounded fresh-entity alternative. It is not an entity, and a rule firing is not an entity factory. Logical reference equality unifies variables; equality of ordinary properties never merges identities. The solver chooses bindings jointly with family, count, spatial and parameter decisions.

**Stable keys.** A semantic role key is the canonical owner binding/entity ID + namespaced role declaration + stable slot key (where the role is repeated). For example, `person-17/base:seat` means the same role to every rule, regardless of the rule ID. Rule ID + match bindings + effect ID identify a *support* for a role or constraint, not the identity of the role. Request-local names are scoped to a request; use an explicit link to a shared semantic role or equality constraint to unify them. If owner references are still symbolic, canonicalize aliases when their bindings unify; roll that unification back on branch change. A role shared by two rules intersects their type and eligibility requirements. Independent roles may share a witness only if their identity, capacity, ownership and relation constraints permit it.

**Binding policy.** Each role declares its eligible scope, type, candidate/reuse policy, cardinality, ownership/creation permissions, and identity restrictions. The default for ensure is bind-compatible within the authorized scope, with fresh creation only if allowed. Existing-only has no fresh alternative; new requires a fresh identity distinct from existing objects and other explicitly distinct roles. Prefer reuse when appropriate, but it is a choice, not a greedy commitment. A selected existing entity contributes its fixed facts; attaching it to a new relation is allowed only when this is a legitimate uncommitted fact or an explicitly authorized World action, never a silent rewrite.

```ts
// Conceptual authoring API; emits role constraints into the common IR.
ensure(p.seat, Seat, { reuse: "bind-compatible", within: hall });
ensure(p.seat, Chair);                // same role, narrower type
ensureMany(t.visitors, Visitor, exactCount(7), { distinct: true });
select(t.group, t.visitors, exactCount(3)); // subset; no new visitors
allDifferent([a.seat, b.seat]);       // if seats are single-person
lte(count(occupants(seat)), seat.capacity); // permits a shared bench
```

**Shared fresh candidates.** Keep one branch-local table of provisional entities. Role domains reference its entries. Unify mandatory reference equalities and identical (continuity, qualified subject) bindings before allocating fresh identities. Intersect the linked roles' permissions, types, designs and pins. Consult existing bindings, tombstones and reservations first (§5.2.1). Use the continuity and qualified subject as the shared identity for named candidates. For anonymous candidates derive stable keys from the canonical owner, role, slot and alternative. Compatible independent roles may also choose the same fresh candidate. Preserve separate alternatives where permitted. Reject inconsistent definitions of a candidate and enforce distinctness, capacity and ownership across all uses.

For example, two roles requesting the same previously unbound courier in one continuity get one genesis event and two bindings to its published ID. Requiring those roles to be distinct contradicts that identity. Two roles requesting only the same *design* can still bind different couriers.

Repeated rule matches add support idempotently. Remove an unsupported role without discarding candidates still needed elsewhere. Rollback restores unions, domains, supports and allocations. Only surviving entities receive durable IDs at commitment. Provisional IDs never escape to a caller, save or another session.

**Collection operations.** Ensure/ensureMany are existential/cardinality constraints; refine intersects an identified member's requirements; append/new requires another distinct member; select binds a subset; exclude prohibits a candidate or relation; replace applies only to provisional bindings or authorized overridable effects. These are facade operations over one solver, not new semantic systems.

Define a collection by its owner/scope, traversal relation, element type and completeness. Distinguish closed committed membership, a bounded provisional membership whose final count is still being solved, and open/deferred membership. ExactCount and forall over a bounded generation scope include later members introduced by active rules; they cannot be finalized until the scope is closed for the current commitment or explicitly recorded as deferred. Never infer absence from unloaded meshes. Aggregate mass/count operations specify traversal depth and count each distinct physical entity ID once, not each reference path. Membership changes invalidate dependent aggregates and quantifiers. A durable policy for future additions is not a closed snapshot count.

**Required algorithm:** maintain a role table and equality/identity constraints in the session; intersect eligible candidate domains, propagate allDifferent/capacity/cardinality and membership; branch over existing and fresh witnesses when needed; expand rules for chosen witnesses; validate scope membership and occupancy after stabilization. Do not resolve an existential binding irreversibly before its constraints have been checked. A small finite fixture with three persons and three seats must agree with exhaustive enumeration; a two-seat variant is infeasible if simultaneous seating and single-person capacity are hard and no other seats are allowed.

These are solver data structures, not a separate Template or role-entity subsystem.

## 4. One representation, two authoring interfaces

```mermaid
flowchart LR
  P[Director prompt] --> L[LLM]
  L --> J[Validated JSON]
  T[Trusted TypeScript author] --> D[Typed combinators]
  J --> I[Canonical semantic IR]
  D --> I
  I --> R[Rule expansion and constraint solving]
  R --> G[Generation plan]
  G --> B[Builders and spatial solvers]
  B -->|Feasibility feedback| R
```

The JSON wire format must be versioned and discoverable. It should accept entity declarations, hard/soft constraints, references, bounded quantifiers, scoped overrides and local declarative rules. The director can combine supported operations in novel ways without requiring a new hardcoded rule for each narrative. The LLM should use a compact relevant vocabulary/operation schema supplied by the engine rather than invent IDs.

For example, a director requests three distinct visitors sharing a table near a window. The following is an illustrative canonical JSON fragment (expression names and schema version remain provisional):

```json
{
  "version": 1,
  "scope": "tavern",
  "entities": [
    { "id": "tavern", "type": "core:Tavern" },
    { "id": "table", "type": "core:Table" },
    { "id": "window", "type": "core:Window" },
    { "id": "a", "type": "core:Visitor" },
    { "id": "b", "type": "core:Visitor" },
    { "id": "c", "type": "core:Visitor" }
  ],
  "constraints": [
    { "op": "distinct", "args": [{"ref":"a"},{"ref":"b"},{"ref":"c"}] },
    { "op": "inside", "args": [{"ref":"table"},{"ref":"tavern"}] },
    { "op": "partOf", "args": [{"ref":"window"},{"ref":"tavern"}] },
    { "op": "near", "args": [{"ref":"table"},{"ref":"window"}] },
    { "op": "sittingAt", "args": [{"ref":"a"},{"ref":"table"}] },
    { "op": "sittingAt", "args": [{"ref":"b"},{"ref":"table"}] },
    { "op": "sittingAt", "args": [{"ref":"c"},{"ref":"table"}] }
  ]
}
```

Request-local IDs are mapped to stable generation bindings; they are not arbitrary existing World IDs. Existing references use a separately validated world-reference form. An omitted strength on a director constraint means hard. A production schema carries scope, source IDs, resource limits, and diagnostic paths.

Trusted TypeScript authors can express identical constraints using functions:

```ts
const visitors = [a, b, c];
const constraints = [
  distinct(...visitors),
  inside(table, tavern),
  partOf(window, tavern),
  near(table, window),
  ...visitors.map(p => sittingAt(p, table)),
];
```

Callbacks may construct AST nodes using regular loops, functions, generic types and pure computations on known values. They must not accidentally branch on unresolved symbolic values. Keep rule callbacks deterministic and side-effect-free; no World mutations, I/O, ambient clock, Math.random or renderer handles. Prefer compiling rules into declarative definitions on registration; if a trusted extension needs a dynamic hook, require declared dependencies, bounded execution, deterministic inputs and validated output, and mark the relevant replay version.

Validate JSON against the same contracts as generated AST, including unknown names, type mismatches, scope escape, invalid ranges, unit mismatch, cyclic reference paths, unsupported operators and excessive expansion. No eval, generated scripts, arbitrary imports, or new native plugins from director JSON. The director may request a new semantic concept; the engine must return an unsupported-vocabulary result or approved existing mapping unless a trusted content pack implements it.

## 5. Rules and coherent families

### 5.1 Rule semantics

A rule is a named, versioned pattern plus an effect expression. Its effects are constraints (including existence), not immediate World mutations.

```ts
interface Rule {
  readonly id: SymbolId;
  readonly match: Pattern;
  readonly derive: readonly ConstraintExpression[];
  readonly scope?: Scope;
  readonly priority?: number;
  readonly overridePolicy: OverridePolicy;
}
```

The TypeScript facade may accept a function of typed bindings and compile the result to derive. The matcher supports types, capabilities, reference joins, scoped relations and guarded property predicates. Guards over unknown variables use three-valued evaluation or compile to conditional constraints; a guard that is merely possible must not be treated as definitely true. Apply rules when guards become entailed or when search explicitly selects the corresponding branch. Avoid arbitrary negation through unknown facts.

Rules may:

1. constrain an existing variable or introduce a bounded new one;
2. assert existence or require a relation between bindings;
3. define a disjunction of coherent configurations;
4. derive another predicate, which may activate further rules;
5. contribute scoped defaults or preferences.

A reusable abstract definition is merely a type-matched rule. For example:

```ts
rule("base:tavern.hall", FunctioningCounterServiceTavern, t => [
  isA(t, Building),
  ensure(t.hall, DiningRoom),
  ensure(t.counter, BarCounter),
  inside(t.counter, t.hall),
]);
rule("base:tavern.staff", staffedOperationInScope, t => [
  defaultTo(ensure(t.bartender, Bartender)),
]);
```

The first guard selects a pack family with counter service. The second matches a functioning venue with an active staffing policy. A seating effect can similarly derive a bounded table collection under the selected service policy. Apply role-specific placement and capabilities only after the corresponding role has support. A director's explicit staff requirement stays hard. In an abandoned venue with unknown staffing and no authorized request for people, the structure rule cannot create a bartender. An existing character still has an identity there.

### 5.1.1 Active support and guarded derivation (F04)

A rule match contributes immutable, uniquely keyed derivations with an activation condition. A support records rule/effect/version, canonical bound roles, scope, source facts/constraints, and the assumptions/choice literals under which it holds. A constraint or existential obligation may have multiple supports. It is active when at least one valid support remains; mandatory input constraints and committed facts are roots and cannot be retracted by a rule.

A family choice is an explicit decision variable; family-specific rules are guarded by that choice. Do not fire all rules for possible types or permanently assert facts when a guard is unknown. An unknown guard may be represented by implication, with branch-specific effects materialized only when the guard is established or assumed in the branch. Negated matches are allowed only over a declared complete scope and a lower, stabilized stratum, or as explicitly supported symbolic negation. Reject recursion through negation/default dependencies in V1; bound existential cycles and numeric iteration.

Defaults are not permanent hard facts. Build a session-local effective rule overlay without mutating registered rules. Authorized effect replacement preserves nonreplaced effects and may have a binding-level exception selector. Resolve scope/priority/specificity and report incompatible equal-ranked defaults. A default becomes a retractable assumption; if a mandatory constraint defeats it, withdraw it under the declared policy rather than reporting a hard contradiction solely because the default was selected. If the default's value is mandatory after an explicit authorized promotion, treat it as hard. Recompute dependent rules when active assumptions change.

### 5.2 Coherent object families without a Template entity

Declare concrete or intermediate semantic types with ordinary rules. Catalog registration identifies which concrete types/providers can fulfill an abstract type. A generic selection operator creates a finite disjunction over compatible, registered families, including new packs automatically. A family can use the same geometry builder as other families.

```ts
type(FourLeggedChair, { extends: [Chair], selectable: true });
type(PedestalChair, { extends: [Chair], selectable: true });
type(CantileverChair, { extends: [Chair], selectable: true });

rule("base:chair.fourLegged", FourLeggedChair, c => [
  eq(c.legCount, 4),
  eq(c.centralSupport, false),
  eq(c.cantileverFrame, false),
  between(c.seatHeight, 0.40, 0.55),
]);

rule("base:chair.pedestal", PedestalChair, c => [
  eq(c.legCount, 0),
  eq(c.centralSupport, true),
  eq(c.cantileverFrame, false),
  between(c.seatHeight, 0.40, 0.60),
]);

rule("base:chair.cantilever", CantileverChair, c => [
  eq(c.legCount, 0),
  eq(c.centralSupport, false),
  eq(c.cantileverFrame, true),
]);
```

Candidate selection is an explicit choice variable with guarded rule constraints. Do not fire every subtype's rule for an unresolved Chair. The registry can filter by type ancestry, required capabilities, schema/domain compatibility, availability and context. A concrete family is not necessarily fully specified. Each alternative may have free parameters, additional child obligations or alternative providers. A compatible provider that does not implement a concrete family's geometry is excluded.

Example: a fictional guard needs a Weapon with a particular game combat role. Candidate rules define coherent families, their game stats, visual parts and permitted modifications. A more specific requirement removes incompatible families. The remaining branch fixes correlated properties while leaving permitted variation. This is exactly the benefit of the previous final-template selection, without another semantic runtime type or resolver.

Different families are not combined by independently unioning each parameter; doing that would permit incoherent hybrids. Where cross-family combinations are deliberately allowed, author an explicit compatible family or a compositional rule.

### 5.2.1 Resolving a setting, design and named subject

Use the ordinary typed design context, catalog symbols, F03 role bindings and F05 provider alternatives. Distinguish four inputs to resolution.

| Input | Example | Constraint on the solve |
| --- | --- | --- |
| Setting, continuity and edition | A particular Star Wars continuity and era | Select eligible types, families, rules, operations and neutral exports for the bound scope |
| Type or design family | Stormtrooper or Venator-class ship | Each role may bind a different entity sharing the design. Multiplicity and capacity come from the request |
| Exact design and permitted variants | A specified authored hull edition | Intersect the allowed realizations and variant domains with hard requirements. A weighted resemblance score cannot satisfy design equality |
| Named subject or existing World reference | The Millennium Falcon in that continuity | Bind the same individual across requests, including when unloaded. A display name carries no uniqueness guarantee |

1. Resolve scoped metadata against the pinned catalog. A setting is ordinary registered data. Its dependency lock pins implementations, while its eligibility declarations select the exports allowed in this scope. A terrain utility imported by two packs does not activate either pack's characters or rules everywhere. Carry scope into rule matches, derived roles, provider discovery, dependency fingerprints and diagnostics. An authorized crossover explicitly composes scopes or admits a qualified role exception. A change of physical location does not re-author existing objects.
2. Discovery may suggest names, aliases, editions or candidates. Normalize a unique qualified reference under the selected setting. Multiple valid interpretations require a director selection or an explicitly allowed set. An unknown symbol, known design with no eligible implementation and an unavailable pinned dependency have different outcomes. World queries still return authorized historical facts even when current generation policy excludes producing more of that design.
3. For a pack-declared individual, look up the persistent binding by continuity instance and qualified subject key within the timeline, including cold records, tombstones and protected reservations. Resolve the continuity against World authority. Creating another continuity requires explicit authorization. Check actual identity, edition, location, history and role constraints. Only an authorized genesis in a sufficiently complete identity scope can create the first binding. Commit the binding and entity in the same F11 transaction. A fresh copy requires its own identity and an explicit replica role. A generic class carries no singleton rule. Two regions sharing a continuity share the subject. Two independent continuities can instantiate it separately.
4. Intersect eligible types/designs, locked traits, explicit pins, parts/ports, capabilities and hard spatial constraints. Verify authored output against the pack contract before applying preferences among feasible alternatives. A fixed hull that cannot fit the committed hangar requires a different permitted placement, a diagnostic or a director revision. Record the realized design, edition, permitted settings, recipe and subject binding. Design equality can also be required for two distinct roles through a shared design value.

See the [builder contract and fixtures](BUILDER_ARCHITECTURE_PLAN.md#43-authored-designs-and-permitted-variation) and [ADR 0002](adr/0002-setting-content-and-first-generator.md). The registry indexes these existing declarations. One solver handles exact, procedural and mixed requests.

Installing a pack makes its metadata available for discovery. A new World selects a lock explicitly. To enable additional exports in an existing World, authorize a catalog/context change through the World transaction path. Pin the new lock for subsequent attempts, fence work based on the old head and retain historical locks/resources for committed recipes and obligations. Revalidate any affected protected guarantees before publication. Replaying an old save restores the lock at its checkpoint. A fresh neutral generation scope can omit setting restrictions where the author permits ordinary catalog selection.

For an unnamed background role, the setting still controls authenticity. A pack rule can match an Imperial patrol, the applicable era and an infantry slot, then restrict that slot to the pack's approved trooper families. A director asking only for the patrol gets eligible recognizable uniforms without mentioning a builder. A civilian crowd in the same space triggers different guarded rules. An import scoped to neutral vegetation cannot supply generic humanoids. A deliberately mixed costume requires an authorized exception to the applicable rule or a compatible approved variant.

### 5.3 Reusable abstract rules

Rules should target capabilities and property interfaces where possible, rather than Cartesian products of styles and concrete builders.

```ts
rule("style:pointedArches", ArchGeometry, o => [
  prefer(o.archPointiness, o.gothic, { weight: o.gothic }),
]);

rule("style:ornament", Ornamentable, o => [
  prefer(o.ornamentDensity, mul(o.gothic, o.luxury)),
]);

rule("style:finish", Finishable, o => [
  prefer(o.finishQuality, o.luxury),
]);
```

Only match entities exposing the semantic interface with an actual mapping to their provider. The same rule can influence chairs, windows and arches. Distinct geometry systems still need appropriate authored knowledge. Sharing a property name is not sufficient to establish identical semantics or units.

Style values are intensities, typically normalized 0..1, not mutually exclusive labels. Gothic 0.8 and futuristic 0.7 may coexist. A provider can map semantic controls to named low-level parameters via registered equations, constraints or deterministic transforms. Conflicting soft targets contribute to the objective; do not blindly average hard restrictions or use one global vector similarity as feasibility. Meaningful material or topology changes may require choosing another family.

### 5.4 Composition, inverse planning and local rules

A dining rule can use an abstract Seat type, independent of Chair. A requirement to sit at a table introduces a usable seat, relates its contact frames to the person and table, and constrains relative heights. An existing compatible bench is valid if its capacity and occupancy permit it.

Conversely, a director may request a bartender in a suitable place without naming a tavern. Discover host candidates through indexed provider/rule metadata advertising which obligations a host can satisfy, or through bounded goal-directed planning. Search for an existing compatible host first. Only generate a new host if allowed. Forward implication Tavern -> Bartender does not logically imply Bartender -> Tavern; restaurants and other hosts may work.

The director may supply a local declarative rule, for example all chairs in this room must face away from their associated tables. Rules can be scoped to a generation request, region, type, named entity or bounded selector. They use the same AST, validation and precedence policy as pack rules. Do not introduce a separate rule interpreter for director input.

For Stage 1, use [ADR 0003](adr/0003-demand-led-composition.md#from-intent-to-a-verified-plan) at the boundary between rule expansion and scheduling: resolve each active obligation to eligible existing witnesses or authorized alternative producers under one catalog lock. A provider's output declaration makes it a candidate, not an implication, authority to create a role, or evidence that its result fits. The coordinator compiles jobs from the selected candidates and declared reads, not from a recognized list of request roles. New combinations of known rules must not require another scene handler.

### 5.5 Goal-driven resolution is mandatory

Follow [Goal-driven generation](GOAL_DRIVEN_GENERATION_PLAN.md) and the [main plan's anti-specialization review](IMPLEMENTATION_PLAN.md#mandatory-anti-specialization-review--how-to-detect-architectural-drift). A goal is a supported unsatisfied instance of an existing typed constraint (including bounded existence), not a new entity kind, imperative action or World fact. Rules emit requirements; indexed satisfier declarations advertise effect signatures and scoped prerequisites; the solver unifies candidates and explores AND prerequisites / OR alternatives. Explicit concrete and named-identity constraints remain mandatory. A forward rule is not automatically invertible.

Normalize newly derived roles through F03 identity/reuse/authority and capacity policy. Bind rule formals against the active scoped branch including provisional roles, not only the original director entity list. Use canonical obligation/slot keys, independent supports, bounded worklist closure, deduplication and branch rebuild (F04). A hard relation requirement may enable positive matches without asserting physical truth. A selected default or a provider's claim cannot prove itself. Cycles without productive progress, unsupported policy, open scope and budget exhaustion produce classified unknowns, not invented facts or contradictions. Respect F06 evidence and F10 temporal boundaries.

The solver must actively request candidate offers and specialist evidence before final selection, then re-expand and replan as prerequisites or measurements change. Do not restrict the public pipeline to exact scene compositions, manually pre-expanded roles or one provider per type. Local specialized finite algorithms may decline unsupported inputs but cannot define the global language. GD01–GD06 are required in addition to the existing semantic gates.

## 6. Context, inheritance and overrides

Context is the set of relevant facts, domains, defaults and preferences reachable through explicitly declared relationships and scope. It is not a fixed list of global float parameters. A region may define climate, language, civilization reference, gravity, economic context, building practices or resource availability. A parent object may define style or function.

Register per-property policies rather than hardcoding one rule per property:

```ts
property("core:gothic", { domain: range(0, 1), inherit: containmentDefault });
property("core:futuristic", { domain: range(0, 1), inherit: containmentDefault });
property("core:luxury", { domain: range(0, 1), inherit: containmentDefault });
property("core:civilization", { domain: ref(Civilization), inherit: regionDefault });
```

Inheritance is opt-in; do not copy every property of the parent into every child. Propagate along a designated acyclic context-parent relation or another registered relation with a defined scope and conflict policy. Physical containment can change at runtime; it is not necessarily the correct source of cultural origin or clothing style. Ownership, location, manufacture and residence can provide different context channels. An entity with multiple potential sources needs explicit precedence or a constraint joining them.

Separate luxury appearance, economic cost and owner wealth. They may correlate through preferences but are not interchangeable. A poor tavern can have a wealthy owner and an expensive chair. When an object does not expose a property, it may carry contextual information for descendants without pretending that it implements that property.

| Strength | Meaning |
| --- | --- |
| Invariant | Hard world/asset/physical rule, not ordinarily overridable |
| Hard | Mandatory requirement after authorized rule overlay resolution |
| Default | Replaceable assumption, applied only under its declared precedence |
| Soft | Objective contribution; never authorizes hard violations |

Resolve authorized scoped overrides before compiling effective hard constraints. A replaceable default may be suppressed or replaced by a stronger local value. Hard requirements intersect and conflict instead of silently overriding each other. A director can explicitly replace an overridable rule effect in the requested scope; it cannot disable immutable physics, type invariants or committed facts. Effect IDs allow replacing orientation while keeping proximity. A local override does not alter the global catalog.

For defaults, use explicit scope and source priority, then specificity; equal-priority incompatible values must be diagnosed rather than depending on registration order. Recompute effective defaults when branches, scope or relevant facts change. Separate retractable assumptions from monotonic facts. Record all sources and suppressed defaults. Soft weights must have documented normalization and priority tiers; do not let many tiny preferences defeat an explicit higher-priority goal.

If medieval is a contextual default, a locally requested futuristic chair can override it or combine styles. If the director explicitly requires all objects to have medieval technology and also requires an incompatible technology, report the conflict. A hard universal material constraint needs an explicit exception for a non-wooden special chair.

In the [two-tavern counterexample](adr/0003-demand-led-composition.md#context-is-a-scoped-read-not-an-ambient-bag), `assignedTo(seat, table)` activates distance/access and a replaceable facing effect for that pair. A seat merely located in the hall does not acquire a table. Likewise service access is relative to the bound station, not all furniture in the tavern. Context lineage and the spatial witness are separate: the former explains why a rule applies; the latter must establish whether the resulting hard geometry holds.

## 7. Resolution algorithm

### 7.1 Bounded transaction and state

Each attempt reads an immutable World revision plus a pinned catalog and rule set. Its provisional graph, constraint store, variable domains, candidate alternatives, dependency indexes, worklist and rollback trail belong to that attempt. The command session shares one cumulative budget across all attempts (§11.3).

```mermaid
flowchart TD
  A[Validate request and snapshot] --> B[Bind existing entities or provisional roles]
  B --> C[Expand rules and resolve defaults]
  C --> D[Propagate constraints]
  D --> E{Conflict?}
  E -->|Yes| F[Backtrack or report]
  E -->|No| H{Unresolved choice?}
  H -->|Yes| I[Choose branch with seeded ranking]
  I --> C
  F -->|Alternative exists| I
  H -->|No| J[Prepare concrete provider inputs]
  J --> K[Spatial feasibility and output validation]
  K -->|Conflict| F
  K -->|Feasible| L[Revision check and atomic World commit]
```

### 7.2 Worklist propagation

Start with user obligations, committed facts and schema domains. Query indexes for relevant existing entities and candidate providers. Attach each constraint to the variables and entities it reads. Enqueue only affected rule matches and propagators when a domain changes or an entity/relation appears.

- Equality intersects domains or binds references; intervals and finite sets can narrow bidirectionally.
- For height = floors * floorHeight, use supported interval/finite-domain propagation and additional search where necessary.
- Cardinality constrains how many entities may be created or reused; each semantic role key has a stable reference variable (section 3.3); rule/effect/match keys deduplicate supports, not entity identities.
- Conditional constraints become active only for proven guards or explicit choice assumptions.
- Quantifiers register dependencies on collection membership and are rechecked for newly created members.
- Providers contribute required fields, capabilities, parameter domains and structural constraints.

Iterate until no domain or relevant obligation changes. Empty domain, violated hard relation or impossible cardinality is a conflict. Reaching a propagation fixpoint does **not** prove satisfiability: correlated constraints may require search.

Reject unsupported recursive creation, cap depth/cardinality/number of firings and detect cycles. Finite monotone propagation terminates under finite domains; interval narrowing and non-monotonic assumptions need explicit tolerances, iteration limits and rollback. Use stratified or explicitly guarded negation initially. Avoid recursively generating an unbounded world.

### 7.2.1 Reversible evaluation algorithm (F04)

V1 deliberately chooses correctness and simplicity over a fully incremental truth-maintenance system. Use immutable roots (snapshot, request, pinned catalog, effective override overlay), an explicit decision trail, and rebuild the provisional state on backtrack or assumption invalidation. Initially rebuild the entire bounded session; component-local rebuilding is permitted only when dependency closure is proved. Within a fixed set of assumptions use indexed worklist propagation.

```text
solve(roots, decisions, budget):
    rebuild provisional graph from roots and active decisions
    expand positive hard rules and propagate until stable or conflict
    resolve eligible defaults in deterministic strata
    apply them as separately tracked assumptions
    expand guarded consequences and propagate
    if a default is defeated: withdraw/replace it by policy and rebuild
    if hard conflict: backtrack a decision, or report proven contradiction
    if unresolved decision: branch and repeat
    dispatch specialist jobs for ready inputs
    validate and integrate evidence, then propagate or backtrack
    independently verify every active hard constraint in commitment scope
    return a scoped plan or an explicit non-success result
```

When defaults jointly conflict, use the declared precedence to withdraw a conflicting lower-ranked eligible assumption; diagnose equal-ranked incompatible defaults rather than choosing by incidental order. If the proof is only a budget exhaustion, do not classify the default as logically defeated. Hard infeasibility may be reported only after excluding the effect of retractable defaults and exhausting or proving the relevant mandatory alternatives. When a default is tried and defeated, retain its rejection under the relevant active assumptions for that solve branch, so rebuilding does not endlessly reselect it. A changed upstream choice invalidates branch-local rejection evidence. Rebuild must preserve independent active supports, release rejected branch reservations and invalidate prepared assets/jobs derived from obsolete inputs. Use deterministic stable ordering and explicit step/expansion budgets. A worklist fixpoint alone never proves feasibility. If unsupported nonmonotonic recursion or a nonconverging default policy is detected, stop with a diagnostic, not a partially committed graph.

The initial implementation may optimize forward propagation within a branch using a trail. Any future incremental retraction implementation must produce equivalent results to a fresh solve from the same roots and surviving decisions. Test cold-to-warm conditional removal, a child with two independent supports, failed subtype selection, and a local override that leaves other taverns unchanged.

### 7.3 Search and sampling

Choose a variable or unresolved branch (entity identity, family/provider, count, topology, numeric parameter). Prefer constrained choices first, e.g. minimum remaining values with stable tie-breaking. Order choices using hard feasibility, declared priority, contextual soft score and deterministic randomization. For discrete choices, use finite candidate sets; for continuous ones use supported propagators, derived values, bounded numeric solving or explicit discretization with unit-aware precision.

After each assignment, rerun affected propagation and rule expansion. Backtrack over choice points according to the rebuild contract in section 7.2.1. Rebuild only bounded provisional state, never copy or mutate the entire committed World; a trail or persistent snapshots may optimize this after equivalence tests. Constraint provenance can help identify conflict variables and learn sound exclusions later. Only use sound exclusions; a single failed heuristic layout is not proof that the entire family is impossible.

Do not independently sample each field after propagation if cross-variable constraints remain. The sampler is part of search: construct a joint satisfying assignment. It may use deterministic weighted random choices or choose among a bounded pool of feasible solutions. A seed derives from world seed, stable scope/entity/role, purpose and pinned algorithm version; never depend on worker completion order or global RNG call order. A seed alone is not a stable save format across changed catalogs or algorithms.

V1 can use a modest finite-domain/interval propagator and bounded backtracking implemented in TypeScript. Add specialist solvers via contracts when real use cases justify them. General nonlinear, integer, continuous and geometric search cannot be guaranteed complete or fast. Do not promise a universal optimal solver.

### 7.4 Result semantics

| Result | Meaning |
| --- | --- |
| Satisfied | Complete checked assignment for the requested commitment scope; all promised guarantees at their declared evidence level verified |
| Partial / Deferred | Explicitly authorized partial result; identifies verified scope and outstanding goals, never claims those goals are satisfied |
| InvalidRequirement | Schema, type, unit, reference or scope error |
| UnknownVocabulary / UnsupportedOperation | Engine does not implement a requested semantic primitive |
| NoProvider | No available registered provider supports the requested output/capability |
| Unsatisfiable | Contradiction proven within the declared model and bounds |
| BudgetExceeded / Unresolved | Search ended without a verified solution or proof |
| StaleRevision | The attempt lost its base revision or the client's explicit precondition failed. Apply §11.3. |
| Cancelled | An authorized command cancellation won before publication. Redelivery returns the same terminal outcome. |
| InvalidAsset / PackageUnavailable | Provider output or dependency failed validation |

Return actual values, resolved IDs, unmet preferences, provenance and diagnostic evidence. Where possible propose changes, but never apply them without authorization. A timeout is not unsatisfiability. An incomplete diagnostic plan is not a commit. A partial result may commit a separately authorized, validated scope atomically, with explicit outstanding goals/reservations; it cannot masquerade as Satisfied for the full request. See section 11 for evidence levels.

**Combining branch results.** A verified witness suffices for an existential choice. To refute the choice, prove every alternative impossible in the same complete domain under the surviving assumptions, or supply a sound root contradiction. Keep an unresolved flag and reason for every unsupported check, truncated candidate list, exhausted specialist and unsearched interval. If A is refuted and B times out, the parent is unresolved. A later verified C can still satisfy it. A failed sample on a numerical grid excludes only that sample unless the request itself defines that finite domain. Keep catalog coverage, resource limits and proof scope in the returned report. Apply the same rule when dropping defaults, trying another provider or simplifying a spatial constraint. See the [Stage 1 solver oracle](STAGE_1_WORLD_GENERATOR_PLAN.md#4-semantic-resolution-and-verification).

## 8. Builders and spatial solvers

The semantic layer resolves **what** should be produced; geometry specialists determine **how** to produce it. An entity may have a selected provider, typed concrete parameter assignment and prepared asset descriptor before a parent layout solver places it. A city layout builder receives already resolved/prepared buildings, not an abstract request to invent unspecified houses itself.

```ts
interface Provider<P, Prepared, Output> {
  readonly id: SymbolId;
  readonly outputTypes: readonly SymbolId[];
  readonly parameterSchema: Schema<P>;
  readonly capabilities: readonly CapabilitySignature[];
  readonly semanticBindings: readonly BindingDescriptor[];
  prepare(params: P, context: PreparationContext): Prepared;
  build(prepared: Prepared, context: BuildContext): Output;
}
```

The provider metadata describes input/output types, domains, units, semantic mappings, compatibility, costs and available parts. It can contribute ordinary rules or pure feasibility/estimation hooks. Builder-specific algorithms remain encapsulated. A provider receives only concrete parameter values it owns plus references/prepared inputs and registered specialist constraints. It must not silently rewrite requirements.

### 8.1 GenerationProps is ordinary data

GenerationProps can select a registered layout/terrain/geometry provider and carry its typed inputs, including spatial expressions delegated to that solver. It is a normal nested property in the generation representation, not a separate semantic reasoning subsystem. A user may require a provider or let the registry select one. Semantic relationships are lowered into a provider's declared spatial contract; don't let a builder ignore unrecognized relations.

```ts
// Illustrative resolved inputs; transforms are still spatial variables.
const generationProps = {
  builder: "base:interiorLayout",
  objects: [preparedCounter, preparedBartender, preparedTable, preparedChair],
  constraints: [
    behind(ref("bartender"), ref("counter")),
    near(ref("chair"), ref("table")),
    facing(ref("chair"), ref("table")),
  ],
};
```

Prepared child assets expose footprints, local bounds, contact frames, anchor/part references, collision envelopes, clearance and access requirements. Layout solves transforms and verifies spatial predicates; near uses declared distance semantics, behind uses a defined local frame, onSurface uses a support anchor. Accessibility uses appropriate navigation/clearance tests, not just center distance. Geometry-owned variables may remain symbolic until the specialist is invoked.

### 8.2 Coordinator and bidirectional specialist protocol (F05)

A naive one-pass leaf-first build fails when a room envelope restricts furniture or a parcel restricts a house. GenerationCoordinator is the existing generation orchestrator made responsible for one bounded, joint plan. It owns the session's dependency graph, shared variable registry, search decisions, specialist job scheduler and final verification. It is not another semantic entity or another source of World truth.

Use prepare -> layout -> build as the normal local lifecycle, not an irreversible global ordering. Preparation exposes geometry-independent estimates and exact prepared bounds/parts where available. Layout may constrain a parent envelope, child parameters, portals and terrain simultaneously. A city layout receives prepared buildings for the relevant bounded sub-layout; it must not require all meshes in the whole city. Coarse envelopes and constraints may be solved before preparing expensive child geometry.

**Shared variables.** Every inter-specialist variable has a stable key (entity/part + property or pose), declared domain, units, coordinate frame, owner, revision and dependencies. A portal between an interior and a tunnel has one canonical transform, not two unrelated coordinates. Exactly one declared owner proposes its value; other specialists constrain or consume it. A specialist receives immutable assigned inputs, the bounded domains it is allowed to solve, relevant constraints, dependency fingerprint and session/branch token. It cannot mutate unrelated parameters, World or another job.

```ts
// Proposed logical contract; transport and schemas are validated.
type SpecialistResult =
  | { kind: "witness"; assignments: Assignment[]; verified: ConstraintId[];
      evidence: Evidence }
  | { kind: "provenCut"; restriction: Expr; assumptions: Assumption[];
      evidence: Evidence }
  | { kind: "rejectedAssignment"; assignment: Assignment[]; violated: ConstraintId[];
      evidence: Evidence }
  | { kind: "unknown"; reason: "budget" | "heuristic" | "unsupported" };
```

All results are bound to the job's input revision, catalog hash and branch/dependency fingerprint. A witness is evidence for the stated constraints and scope, not necessarily a full solution. A proven cut is logically necessary under its listed assumptions and can narrow those domains only while the assumptions hold. A rejected assignment excludes only the exact joint configuration proven invalid (including placement variables when relevant). If no feasible placement was found by a heuristic, return unknown; do not label a family, room size or provider impossible. Unsupported delegated constraints cannot be ignored. Validate specialist results and require independent checks appropriate to the constraint's contract; a provider's self-reported success alone is insufficient.

**Coordination loop.** The coordinator builds a dependency graph of semantic choices, prepared descriptors and specialist jobs. Schedule ready independent jobs in bounded workers; coupled strongly connected components are solved iteratively as a bounded joint subproblem, with feedback propagated to shared variables. Do not block a worker waiting for another child in the same saturated pool. When input domains or chosen values change, invalidate affected outputs, cancel/fence stale jobs and re-prepare only what changed. An accepted cut or exact rejection can cause backtracking; an unknown result may trigger a different search strategy or a budget result, not a proof. Limit iterations, memory and temporary assets.

Example: interior selects portal P1, tunnel routing proves P1 disconnected from the forest within the declared route graph, coordinator excludes P1 under the current assumptions, interior selects P2 and moves the bookshelf/door, both specialists verify the same P2 transform. This does not require generating the entire city or rerunning unrelated rooms.

Before commit, run a plan-level verifier over the surviving joint assignment, actual output descriptors and authoritative snapshot: all active semantic constraints, bounds/units/frames, cross-provider part bindings, collision, access/navigation, required topology, capabilities and durable reservations for the declared scope. Verify again at the commit boundary against the exact accepted revision. Dispose rejected geometry, stale buffers and temporary reservations. The final verifier must distinguish unsupported validation and budget exhaustion from a demonstrated violation.

Reference: [stress-test Case 05](SEMANTIC_LAYER_STRESS_TESTS.md#case-05--secret-cellar-room-envelope-and-coupled-geometry).

## 9. Worked scenario: a complex tavern

### 9.1 Director intent

A poor medieval gothic tavern in a forest, maximum one-floor gross area 150 m². Seven visitors; three sit at one table near a window. Exactly one chair should be expensive and futuristic; other furniture should match the local style. The bartender stands behind the counter. A storage room is accessed through a door behind the counter. A hidden cellar passage leads out into the forest. If the exterior temperature is below 5 °C, a fireplace must be burning. The tavern owner is wealthy, independent of the tavern's appearance.

For this example assume the gross-area limit applies to the above-ground floor, not the cellar or tunnel; the director may specify a different scope. If all seven visitors are explicitly required to sit in single-person seats and the special chair is one of them, require seven distinct seat bindings in total; otherwise do not assume unrequested seating or visitor grouping. Temperature is a World fact or unresolved variable, not invented by the rule.

### 9.2 Request bindings

The director JSON declares tavern, forest, owner, seven distinct visitors, a shared table, window and special chair; the other furniture remains unspecified. Hard requirements include exact cardinality, upper area bound, grouping, local style exception, containment, hidden access and conditional fireplace state. Gothic and luxury intensities are inherited preferences/defaults unless explicitly quantified as hard. For example an explicit hard requirement on the special chair's futuristic intensity is distinct from the soft visual mappings.

A compact equivalent TypeScript expression set is:

```ts
[
  isA(t, Tavern), inside(t, forest),
  eq(t.floors, 1), lte(t.grossArea, sqm(150)),
  defaultTo(eq(t.era, Medieval)),
  defaultTo(eq(t.gothic, 0.8)),
  defaultTo(eq(t.luxury, 0.2)),
  ensure(t.owner, Person), owns(t.owner, t), eq(t.owner.wealth, 0.9),
  ensureMany(t.visitors, Visitor, exactCount(7)),
  ensure(t.sharedTable, Table), ensure(t.window, Window),
  near(t.sharedTable, t.window), partOf(t.window, t.hall),
  ...takeDistinct(t.visitors, 3).map(p => sittingAt(p, t.sharedTable)),
  ensure(t.specialChair, Chair), inside(t.specialChair, t.hall),
  eq(t.specialChair.futuristic, 0.9), eq(t.specialChair.luxury, 0.95),
  countWhere(t.hall, Chair, c => gte(c.futuristic, 0.8), 1),
  ensure(t.storageRoom, StorageRoom),
  ensure(t.storageRoom.entrance, Door),
  behind(t.storageRoom.entrance, t.counter),
  ensure(t.cellar, SecretBasement),
  connects(t.cellar.exit, forest),
  implies(lt(arrival.temperature, celsius(5)),
          and(exists(t.fireplace, Fireplace), eq(t.fireplace.initialBurning, true)))
]
```

The symbolic arrival.temperature is supplied by an explicitly declared external snapshot input (not a newly generated entity); the arrival temperature is never a value the solver may choose to avoid the fireplace. The initialBurning predicate applies only to newly initialized state; an existing unlit fireplace requires an authorized Ignite action before arrival. If arrival weather is unknown, report a contingent goal or validate a sufficient conditional plan without claiming the future state already holds.

The numeric style threshold and exact predicate defining the exception must be explicit (e.g. future intensity >= 0.8 if that is what the director means). Real request schemas must bind all referenced roles, validate units and distinguish select versus create. All helper names in this document are proposed examples.

### 9.3 Rule expansion and dependency propagation

The selected counter-service family binds the hall and counter. In this scenario the director requires the bartender, and the operating policy derives bounded table roles. Storage and cellar rules introduce entrances and required access. The dining rule activates for each assigned visitor and introduces seating capacity obligations. The special chair can satisfy an existing seat role.

```ts
rule("base:sittingAt", match(Person, Table, sittingAt), (p, t) => [
  ensure(p.seat, Seat),
  sittingOn(p, p.seat),
  near(p.seat, t),
  defaultTo(facing(p.seat, t)),
  between(sub(t.height, p.seat.seatHeight), metres(0.25), metres(0.35)),
]);
```

The illustrative height interval is a game design heuristic; use actual provider contact/fit rules rather than treating it as a universal physical standard. Capacity and occupancy prevent two people from using one single-person seat. A three-person table must have at least three usable seating positions. Shared bindings and allDifferent govern identity.

An abstract concealed-entrance rule requires a traversable opening when its concealment mechanism is operated; a passage rule requires a connected path and a valid exit anchor. If a cold exterior fact becomes known, the conditional obligation activates; the fireplace contributes a compatible ventilation path and safe clearance according to game mechanics. These rules are reusable in any supported building type, not specific to a medieval tavern.

### 9.4 Choosing a coherent configuration

The solver narrows table and chair dimensions, available hall area, opening clearances and seat capacities jointly. Suppose the shared table is selected with height 0.76 m and the illustrative clearance rule requires 0.25..0.35 m: seat height must lie in 0.41..0.51 m. A selected special-chair family with seat range 0.52..0.60 m becomes incompatible; backtrack to another family or adjust the table height if allowed.

An example feasible semantic candidate (not a verified geometry result): above-ground envelope 12 x 12 m, hall and storage allocations within 144 m² gross area, several tables, seven distinct seats, ordinary wooden furniture, one futuristic pedestal chair. The special chair inherits gothic context unless overridden, but has a local high luxury value. Owner wealth affects the owner's clothing preferences through owns/person relations, not the tavern's luxury.

If the table, window, counter and storage door all need the same wall area, layout may reject this assignment. Search can vary provisional window placement, table dimensions, interior layout or other free parameters. It may not remove the hidden passage or a required visitor to obtain a superficially plausible result.

### 9.5 Materialization

```mermaid
flowchart TD
  T[Tavern] --> H[Dining hall]
  T --> S[Storage]
  T --> C[Cellar]
  H --> B[Counter and bartender]
  H --> W[Window and shared table]
  W --> V[Three visitors and compatible seats]
  H --> O[Other visitors and furniture]
  S --> D[Door behind counter]
  C --> P[Concealed access and forest exit]
  H --> F[Conditional fireplace]
```

Prepare furniture and characters; the interior provider places them with collision and navigation constraints. The building/cellar provider resolves envelopes, doorway alignment, vertical connections and terrain exit. Validate that the final plan includes a usable route to the forest, access to storage, the required seating and all plot-critical relations. Actions such as conversation or lighting the fire are initialized or executed through director-authorized mechanics and events, not by an autonomous generation rule after commit.

A successful generation commits named bindings, concrete parameters, relevant poses/relations, recipes and any explicitly deferred obligations. Report the IDs to the director for subsequent commands.

## 10. Additional demanding scenarios

These are acceptance fixtures, not special core algorithms. Domain-specific knowledge is supplied by asset packs; the same rule and constraint machinery must handle all of them.

### 10.1 City, forest, river and two plot-critical buildings

Intent: medieval city west of a forest; road from a forest tavern to an expensive three-storey stone house with red roof and a theater beside the river. Other houses should match local districts; no overlap, reachable entrances, at least one crossing if the road network requires it.

- Declare city, forest, tavern, road, river and named destination buildings; use reference constraints for westOf, connectedPath, adjacent and near. Set building count and district budgets explicitly for the generation scope.
- Generic City rules ensure a mixture of residences, shops, services and transport; refine existing compatible roles with named requirements rather than always append two more buildings. Separate forced distinct buildings from reusable bindings.
- Context reaches buildings and materials through region/district/containment relationships; the theater can override luxury. A building family with incompatible floors or footprint is eliminated.
- Regional planner supplies parcel/terrain domains and shared river/road commitments. A river crossing triggers a crossing obligation only when topology requires it; bridges are candidate providers, not unconditional objects on every river.
- Prepare selected buildings with concrete params, entrance frames and footprints. CityLayoutBuilder receives them as inputs; return a fit conflict if parcel capacity is insufficient. Reconsider provisional sizes or parcel layout, never silently change a required red roof or location.
- Verify connectivity, no intersections, terrain alignment, boundary continuity and stable city/destination IDs across chunk generation orders. A coarse city plan may precede detailed neighborhoods; retain obligations across unloaded chunks.

### 10.2 Character equipment by function, not concrete name

Intent: a medieval miner with a portable tool capable of extracting coal, a suitable light source and a compatible carrying container. Request only inexpensive equipment and limit total carried mass.

- Match declared capability signatures with the resource argument; concrete pickaxe-like or other tool families can satisfy the abstract requirement if they have registered mechanics.
- Select coherent equipment family/provider alternatives, not independently randomized features. A futuristic tool is rejected only if a hard technology restriction applies, otherwise ranked by contextual fit.
- Link tool dimensions, grip/attachment parts, character ergonomics, inventory volume and summed mass. A light source requires the appropriate energy/fuel compatibility through generic capability rules.
- Reuse existing equipment if authorized; otherwise create distinct items. A missing required tool is a failure, not an empty inventory slot. Installing a new compatible pack must make it discoverable without changing cave/miner core code.

### 10.3 Mixed style castle and deliberately anomalous furniture

Intent: a luxurious gothic castle with varying intensity of futuristic elements. Throne must be futuristic, surrounding chairs predominantly gothic, every chair at the banquet table must face away from it, except two specified seats. All other castle rooms remain normal.

Use inherited typed style values and independent capability rules for ornament, lighting, arch geometry, material finish, etc. Apply a request-local override to the seating orientation effect only, with explicit scope and exceptions; near, fit, support and accessibility remain active. A hard orientation obligation from the director cannot be defeated by an ordinary facing preference. If a required chair has no valid futuristic provider, return NoProvider or a conflict; do not rename a normal chair as futuristic. Inspect rule traces to prove other rooms/taverns are unaffected.

### 10.4 Reverse requirements and shared references

Intent: find a specific existing NPC who owns a shop and has a meeting place within walking distance of a city gate. If no such NPC exists, create one and a suitable workplace, but only inside an allowed uncommitted district.

Use indexed typed selectors and existential role bindings, with explicit reuse/create policy and reachable-distance constraints. Ownership is a relationship, not containment. Discover viable host candidates through rule/provider metadata rather than reversing implication blindly. The shop and meeting-place references must remain the same entities throughout the request and subsequent director commands. Existing facts are fixed; if no feasible district exists, return failure rather than replacing the existing NPC's history.

### 10.5 Moving train or vehicle cinematic

Intent: two passengers converse on the back seat of a moving car while another person drives; camera must see both passengers, and they can exit at a chosen stop.

Use capability requirements (drivable, seats, exits, camera anchors), cardinality and occupant uniqueness. Select a vehicle family with an appropriate interior, prepare character contact/seat constraints, and solve placement in the vehicle's local reference frame. Route/stop feasibility is delegated to navigation. The generation plan supplies stable actor/seat/vehicle IDs and action preconditions; action scheduling, synchronized conversation, camera transitions and movement belong to the cinematic runtime. Do not simulate dynamic trajectories as static global position constraints or autonomously start actions from a generation rule.

### 10.6 Conflicts, quantifiers, arithmetic and conditional requirements

- Exactly two chairs and three simultaneously seated people on single-person chairs: contradiction unless another permitted seat type exists.
- A 2 m wide immutable room and a 3 m wide rigid object inside it: report bound conflict, no silent scaling.
- A four-leg family with central support forbidden and central support explicitly required: eliminate that family, try a compatible alternative if allowed.
- All wooden furniture except chair X: universal predicate with exclusion; validate late-generated furniture too.
- Two guards wear identical uniforms but are distinct persons: equality of designated appearance properties or shared design reference, not identity equality of both people.
- If rain occurs, require a covered path for a scene: unknown rain state remains conditional; a committed dry snapshot does not activate the rain branch. Runtime rain changes need an authorized action/replanning policy, not implicit regeneration.
- Total cost or mass of inventory below a limit: aggregate constraint over a bounded complete collection.
- Unknown requirement such as an unregistered fictional mechanic: report unsupported vocabulary/capability and available alternatives.
- Dense city layout search exhausted: return BudgetExceeded with attempted choices, not a false impossibility proof.

### 10.7 Change requests after commitment

Intent: after a hero has entered the tavern, demand that its committed front door face the opposite direction and its still-unexplored interior contain a secret room.

The first change conflicts with committed geometry unless an authorized in-world construction/mutation action is explicitly requested. The second may be feasible within the existing envelope and commitments. Resolve only uncommitted variables, retain already promised access paths and IDs. If impossible, offer alternative locations or legitimate world-change actions. Loading/unloading meshes is irrelevant to whether a fact is mutable.

## 11. Incremental world generation, commitments and persistence

World is the authoritative owner of committed facts. The semantic graph over committed entities is a revision-consistent projection of World, and the provisional graph belongs to a generation session. Query existing records even if presentation is unloaded. Separate containment, semantic relations, context propagation and spatial chunk ownership.

### 11.1 Commitment scope and deferred obligations (F06)

Track three kinds of logical state separately: committed World facts, reversible provisional search state, and durable deferred obligations/reservations. Materialization/residency is an independent resource state. A coarse plan may commit stable identities and envelopes before meshes exist; a provisional witness is not automatically a committed fact. World owns durable reservations after commit; abandoned session-local reservations are released.

Every generation request declares its bounded scope, commitment extent and guarantees. Normalize [Stage 1 commitment groups](STAGE_1_WORLD_GENERATOR_PLAN.md#commitment-groups) into the same IR for all input modes. Unlisted mandatory roots retain `requiredNow`. A group's **policy** specifies what the director requires. Its **evidence** records what the solver established.

| Policy | Minimum evidence for publication |
| --- | --- |
| `requiredNow` (default) | Verify the actual accepted assignment at the requested scope and level now. |
| `guaranteedLater` | Verify now or retain a sufficient joint witness and protect the resources for later realization. Failure to prove the guarantee blocks publication. |
| `optionalLater` | Verify now or retain this group's goals as pending only with explicit partial permission from the request and host authorization for that group. Preserve its outstanding requirements and diagnostic. |

`allowPartial` alone names no deferrable work. Include every prerequisite of a retained obligation, including derived rules, shared identities, counts and spatial interfaces. If a required route crosses an optional bridge, the route still needs a verified crossing. A pending bridge cannot support it. Check the retained scope together with existing commitments. Where separation cannot be proved, solve the coupled requirements together or withhold publication. A timing policy never changes constraint strength or authorizes a violation.

| Evidence status | Meaning |
| --- | --- |
| Verified | The constraint holds in the actual accepted assignment for its scope. |
| Reserved / witnessed | A specified, reproducible feasible extension exists under declared assumptions at the stated abstraction; durable reservations protect the relevant resources. |
| Pending / contingent | A durable goal is recorded, but a feasible extension or future input is not yet established. Not a guarantee. |

Report the evidence for each group with its source IDs and scope. Any pending group makes the result partial. A sufficient witness can establish a guarantee while the future room remains unbuilt. A coarse necessary condition or plausible sketch cannot. Exhausting the budget for a mandatory guarantee returns `Unresolved` or `BudgetExceeded` without committing a weaker result.

A durable obligation record contains stable ID and bound roles; canonical constraint and completeness scope; priority/authority; required evidence level, status and checked assumptions; witness/recipe or sufficient extension contract and pinned provider/rule versions; reservation footprint (envelopes, portals, parcels, capacity, boundary facts, dependencies); invalidation/revalidation policy and lifecycle. All are serializable and versioned. Commit these with facts and reservation ownership atomically.

Before committing a facade promised to contain three rooms and two distinct exterior windows, solve room envelopes, window allocations, connectivity and area at a sufficient level. A 40 m² envelope cannot contain minimum areas 20+12+10 m²; reject before facade commitment. If detailed geometry is needed to establish feasibility, compute it now but postpone rendering. Reserve the feasible window/portal slots and room volumes. Later generation may choose another extension only after proving it preserves the earlier guarantees. A new request conflicting with a reservation must fail, or explicitly authorize a revised plan before releasing it. It must never silently consume the last feasible site for a promised theater.

A snapshot cardinality (e.g. exactly seven current visitors) differs from a durable policy governing future additions. Keep complete scopes and deferred quantifiers explicit. A guarantee is conditional on its recorded assumptions; authorized future actions that invalidate a commitment must be handled according to its lifetime and authority, not hidden regeneration.

For the static generator, label each positive witness with timeline, verified World revision, scope, assumption keys and evidence level. Verify the resulting batch including its own proposed writes. A live query at another revision must recheck the relevant predicates on a fresh snapshot or answer unknown at that revision. A reservation persists independently and later generation must protect it in the joint post-state. Runtime-only conditions such as an actively moving obstruction require a fresh tick/readiness check even at the same World revision. Restoring a route witness never grants traversal authority. The gate-closing counterexample and the decision about continuously maintained live obligations remain tracked in [P11](PROJECT_ISSUES.md#p11).

Promises that can apply together need a **jointly feasible extension**. For example, two distinct future buildings can each fit the last parcel when checked alone. They cannot both reserve its exclusive footprint. Gather overlapping obligations by resource, spatial bounds, capacity and declared lifetime. Verify their witnesses together, or prove independence with disjoint dependency/resource footprints. If the closure exceeds budget, withhold the new guarantee. A new provisional choice cannot invalidate an older promised extension. Mutually exclusive director alternatives may share a resource only under explicit guards preserved in the obligation record.

### 11.2 Static generation versus temporal execution (F10)

Generation solves static configuration and authorized initial state; runtime state transitions belong to World commands, actions, simulation and the director. An entity's current weather/occupancy/pose is a fixed observation at a revision, not a decision variable. Future constraints such as "after rain, close the window" become director-controlled action goals with time/condition scope. The initial plan may ensure a closable window, reachable handle and suitable actor, but does not certify the future action outcome.

V1: the director subscribes to World events and sends ordinary validated commands/action graphs. The action scheduler supports after-start, after-success/completion, running-state/condition and synchronization barriers, explicit duration when meaningful, resource reservations and cancellation/failure policies. For example board -> actual VehicleMoving -> conversation for ten seconds -> stop -> exit. Do not wait for the entire DriveRoute to complete before a concurrent conversation, or assert both inside and outside as simultaneous static facts. Camera feasibility preflight is an estimate under stated motion assumptions. Later optional bounded triggers must be explicitly director-authorized, persisted with lifecycle/once semantics, and replay-safe; no autonomous rule-driven plot effects.

### 11.3 Serial commit, fencing and retry (F11)

V1 prepares proposals in parallel and publishes them through one serialized World writer. The [Stage 1 transaction](STAGE_1_WORLD_GENERATOR_PLAN.md#7-authoritative-commitment-save-and-recovery) applies to every generation command.

1. **Admit one command.** Authenticate the caller and check current permission for the requested scope or historical receipt. Key the command by (World, timeline, commandId) and bind a canonical hash of the normalized intent. For a known key use its original schema and catalog lock to compare the submitted intent, even after a catalog change. Reject a different hash, join a matching active session or report its progress, and return a matching completed receipt with its original revision and bindings. Reading a receipt never invokes a provider. New work requires the active lock.
2. **Fence each attempt.** Hash the optional client precondition `expectedRevision` when present, including zero. Leave it absent when omitted. Every attempt captures an exact base revision, pins, writer epoch and session/branch/job tokens. Keep execution metadata outside the intent hash. On a stale base, discard the proposal. With no client revision, re-read, rebind and verify from a fresh snapshot under the same command and remaining budget if authority, pins and other preconditions still hold. An explicit revision mismatch returns `StaleRevision`. Changing intent, including preconditions or requested lock, requires a fresh command ID.
3. **Order cancellation against publication.** Releasing one consumer or stopping a stale attempt does not cancel the command. An authorized command cancellation competes with publication under the same writer. If cancellation wins, persist a terminal `Cancelled` receipt before acknowledging it and fence every attempt and late worker result. If publication wins, return the recorded outcome. A retryable attempt failure leaves no terminal receipt.
4. **Publish atomically.** Recheck command identity, outcome, authority, timeline, durable writer epoch and cancellation inside the transaction. For success, require the exact current base revision, live tokens, dependency pins and verified joint post-state including reservations and obligations. Write domain changes, events, revision and receipt together. When all requirements already hold with no domain changes, record only the verified receipt. This path still requires full validation. A new obligation, reservation or durable binding is a domain change.
5. **Recover receipts independently of event count.** Each new terminal receipt advances the command cursor once. Recording a receipt alone, including cancellation, leaves World revision, event sequence and unrelated attempts unchanged. Save both event and command cursors and their consistent prefixes. Restore deduplication before admission. An older save forks a new timeline with read-only parent history through those cursors. Fence late parent work. Return results only after durable completion. An abort leaves the previous state intact.

Long-running actions atomically record acceptance and the stable action ID with the scheduling event. Subsequent lifecycle transactions update the outcome independently. Never hold a transaction open during animation. Dispose late output and follow the parent plan's blob-first recovery protocol for external artifacts.

Two requests can both observe `count(Tavern,district)=0` and create different IDs. Disjoint write sets miss that predicate conflict. After A commits, a permitted retry of B must recheck negative queries, counts and occupied parcels. Defer fine-grained merges until predicate, topology and reservation dependencies can be tracked and serializability tested. Use the bounded retry and safe window policy in §11.4.

### 11.4 Streaming and replay

Use stable seeds and canonical boundary/ownership keys independent of generation order. Scope a solver to the requested region and dependency closure, with committed border constraints and reservations. Plan coarse regions and long-range topology before fine detail; reserve river crossings, road continuations and plot-critical building sites before materializing chunks. The semantic layer need not instantiate every tree, chair or galaxy simultaneously.

Commit concrete facts, reference bindings, chosen provider/version/parameters, rule/catalog version, spatial commitments, verified/deferred obligations and command outcome through the event pipeline. Rebuild derived semantic indexes from replay. Persist witness recipes and required artifacts; a seed alone is insufficient. Do not rerun newer rules to reinterpret committed history. Restore durable reservations, obligation state and dedup metadata before accepting new commands. Do not replay historical actions or triggers as live effects. Saving remains at safe points per the parent plan.

**N02 integration:** exact revision validation in §11.3 is unchanged. Under continuous commits, the engine uses bounded retries and authorized safe planning windows with fresh snapshot, fencing, wall-clock expiry and traversal-safe fallback; see [engine §8.5](IMPLEMENTATION_PLAN.md#85-bounded-forward-progress-and-traversal-safety-n02). Reuse only validated immutable artifacts; no stale commit or unchecked dependency merge. N06 transition evidence is scoped to the registered graph edge/mechanic and assumptions; N07 residency is orthogonal to committed facts. The semantic solver does not own runtime activation, controller leases, simulation clocks or director checkpointing.

### 11.5 Causal refinement and scene prerequisites (N01/N03/N08)

The static solver receives an explicitly authorized bounded scope and a consistent World snapshot. Opening requests resolve the dependency closure of typed roles, provider contracts, frames, routes and prior commitments; there is no compulsory planet role or whole-universe expansion. Temporal setup and entry readiness belong to the action/scene runtime, not the static AST. A verified static result is not a promise that runtime actions will complete.

Query is read-only. Ensure can bind compatible existing roles or introduce authorized fresh entities/refinements, but it cannot turn missing historical information into an arbitrary past occurrence. For time-sensitive facts and complete scopes, use valid-time interval plus recorded-at sequence, explicit genesis/refinement permission and provenance. Treat committed facts, objective complete-scope evidence and relevant causal dependencies as immutable roots for the requested historical interval. Distinguish subjective statements/beliefs from objective closure; absence of an observation is not proof of absence. A complete recorded drawer search at t=10 prevents adding a letter to its membership at t=10; insertion at t=30 requires a real action. A previously undefined origin may remain unknown. Reject or return Unresolved for unsupported historical refinements; no arbitrary historical event synthesis or global temporal inference. Existing F08 reverse-search indexing remains a separate open issue.

Director-private intentions, attributed beliefs, disclosure and actual World truth are distinct inputs/projections. Generation cannot choose a future outcome, sample character knowledge as objective truth, or overwrite committed values. Offscreen actions are checked World mechanics, not rule effects. World owns the resulting events. See engine §§4.1, 9.3 and 10.3.

A blocked dramatic beat can be revised by the director through a new authorized request. Preserve the original hard requirements, classify solver failure, return provenance and distinguish verified/witnessed/pending and runtime readiness. N08 bounds negotiation; do not add LLM narrative objectives to the constraint solver or weaken hard constraints. F13 remains open for broader operation semantics.

**Gate:** NS02 empty-space opening, NS07 identical current state with distinct closed history, NS08 offscreen effect, NS14 bounded negotiation. Validate no unauthorized mutation or historical rewrite, explicit result status and no false runtime readiness.

## 12. Diagnostics, validation and performance

### 12.1 Provenance and explainability

Every derived obligation records director input path or rule/effect ID, bindings, scope, source constraints and catalog version. Preserve why a domain narrowed, why a family/provider was removed, why a default was suppressed, and which specialist returned a conflict. Report a useful conflict subset when known; do not claim it is minimal unless verified. Include a suggestion only if feasibility is actually established or clearly mark it as hypothetical.

Studio must visualize the object/constraint graph, active/inactive rules, property domains, candidates, local overrides, selected branch and spatial feedback. A user should be able to inspect why an expensive futuristic chair appeared in a poor medieval tavern without reverse engineering builder code.

OpenTelemetry is mandatory per parent plan. Trace validation, indexed lookup, rule matching/expansion, propagation, branching, provider preparation/layout, cancellation and commitment; log bounded summaries and reproducible seeds. Do not use unbounded entity IDs as metric labels. Collect candidate counts, propagation steps, branch counts, peak provisional entities, solver/layout duration, retry and failure categories, memory and worker queue utilization.

### 12.2 Performance policy

Use indexes for type ancestry, capabilities, property values, reference joins, scope membership and rule dependencies. Do not scan the full rule catalog or every final family for each child. Cache immutable compiled rules and provider metadata by content hash. Cache only pure subproblems with all relevant context/constraint inputs included in the key. Avoid eager Cartesian products; branch lazily and propagate early.

Partition by connected constraint components where sound; coupling constraints and spatial commitments can prevent independent solving. Schedule pure independent tasks in bounded workers; no worker waits on its own saturated pool. Budget expansion, candidate branching, numeric precision, wall time, memory and output size. Use a deterministic step budget for reproducible tests; wall-clock budget is a safety limit and can vary by device.

V1 should demonstrate small and medium fixtures before optimizing huge worlds. A proposed benchmark ladder is 10/100/1,000 provisional entities in bounded graphs, then multi-chunk city tests. Measure on named browser/device configurations, record actual results and choose budgets after measurement. No unsupported performance guarantee.

## 13. Implementation sequence and acceptance tests

Proposed package/module boundaries (adapt to actual workspace, avoid empty scaffolding):

```text
packages/semantic/
  vocabulary/       types, property and relation/operator declarations
  ir/               canonical JSON/AST, refs, constraints, validation
  authoring/        typed combinators and rule declaration helpers
  graph/            entity facts, scoped selectors, indexes
  rules/            matching, bindings, expansion, precedence, provenance
  solver/           domains, propagation, branching, rollback, budgets
  diagnostics/      resolution reports and trace facade
packages/generation/
  catalog/          provider discovery and capability filtering
  planning/         solve sessions and generation plans
  spatial/          specialist dispatch and feedback contracts
  materialization/  worker orchestration and output validation
asset-packs/
  base/             reusable object/function/family/style rules
  medieval/         content-specific families and providers
```

| Phase | Deliverable | Exit gate |
| --- | --- | --- |
| S0 / M0 | Vocabulary, versioned IR, typed combinators, validation, seeded utilities, trace contracts | JSON/TS parity; malformed references, units and expressions rejected |
| S1 / M1 | Entity graph, committed projection, finite domains, constraints, scoped queries | Equality/ranges, reference identity, unknown vs absent, stable replay |
| S2 / M1 | Bounded rule matching, reference-variable binding, cardinality, immutable overlays, support tracking and provisional rebuild | Shared seat role resolves once; distinct matching agrees with brute force; local override and retraction agree with fresh solve |
| S3 / M2 | Candidate disjunctions, propagation, backtracking and seeded sampling | Chair-family coherence; incompatible alternatives eliminated; joint table/seat example solves in both directions |
| S4 / M2 | Provider selection, shared specialist variables, coordinator, typed feedback and final verifier | Coupled interior/tunnel fixture backtracks to common portal; heuristic failure never becomes a proven cut |
| S5 / M3 | Scoped evidence, deferred witnesses/reservations, whole-revision commit, fencing and durable idempotency | Impossible facade rejected before commit; reserved sites survive reload; stale predicate/crash-retry tests pass; chunk continuity preserved |
| S6 / M4–M6 | Advanced quantifiers, goal-directed host selection, runtime capabilities, Studio, performance | All supported complex fixtures exercise reusable rule paths; unsupported operations explicitly diagnosed |

Critical design repairs are mandatory gates, not optional future improvements. Static/temporal ownership is part of IR validation from S0, and action barriers are exercised in S6/M4–M5. Use [stress-test cases 2–7 and 12–14](SEMANTIC_LAYER_STRESS_TESTS.md) as executable regression specifications. No phase is complete simply because this document specifies its contract.

Each phase includes strict type checks, unit/property-based tests, documented invariants, structured traces and integration tests. Advanced operators should be staged, not advertised before implementation. The initial end-to-end vertical slice should be chair/table/tavern with at least two coherent chair families and one local style/orientation override.

Required acceptance tests:

- Domain intersection and empty-domain detection; booleans/zero/empty string distinct from unknown; finite set and interval boundaries; units and nonfinite values.
- Disjunction preserves property correlations; a selected family activates only its rules; an impossible selected branch rolls back without leaked entities or constraints.
- Rule idempotence under repeated matching; bounded recursive generation; guard unknown vs true; defaults retract when a stronger permitted value appears; equal-priority conflicts diagnosed.
- Scope isolation, deterministic references, collection refine/reuse/append semantics, distinct roles, cardinality, late membership under forall and explicit absence.
- Bidirectional height/area/count propagation; aggregate constraints; hard contradiction vs budget exhaustion; compare small finite fixtures against brute-force reference enumeration to test solver soundness and supported completeness.
- Context propagation through declared relations; mixed style; local exception; no accidental propagation of owner wealth to building luxury.
- JSON and TypeScript normalization produce equivalent AST/results; local JSON rule has no code execution; malformed/unknown operator rejected.
- Provider extension registration without core edits; required capabilities actually implemented; spatial fit, navigation and contact anchors validated; provider rejection backtracks; heuristic failure not reported as proof.
- Deterministic replay and seed behavior, stale snapshot/cancellation, atomic failure with no partial committed state, chunk boundary/order tests and save/reload with pinned versions.
- Complex tavern, city, equipment, mixed castle, reverse query, vehicle and conflict fixtures in sections 9–10; visual screenshots and layout overlays when relevant; benchmark and trace reports.

Additional critical acceptance gates (F03–F06, F10, F11):

- Compare bounded role binding and reuse/new search with brute force, including a shared role from independent rules, a shared bench, late collection membership and role-owner unification/rollback.
- Bind two roles to one new named subject in either order. Require one published ID on both roles after rollback and reload. Reject a distinctness conflict. Retain a positive control with two fresh instances of the same design.
- Compare rebuilt provisional state against a fresh solve under identical surviving assumptions; test independent supports, rejected defaults, guarded subtype obligations and override exceptions. Reject nonconverging rules within budget.
- Couple two specialist jobs via one portal transform; verify cut assumptions, exact rejection and unknown handling; fence obsolete branch outputs and validate the final joint geometry.
- Reject impossible deferred promises and reservation theft. Replay an authorized pending group alongside verified and guaranteed groups. Repeat with a required dependency on the pending group and reject a partial answer lacking that evidence.
- Never sample external weather or rewrite committed state to satisfy a future condition; exercise actual action start/running/success barriers, interrupted boarding, camera contingencies and replay without historical effects.
- Simulate concurrent negative/count queries and writer changes with both omitted and pinned client revisions. Race duplicate delivery against cancellation in both orders, including a conflicting hash during preparation. Restart after publication but before reply.
- Revisit an existing subject with a new command, save before and after its receipt at the same World revision, then destroy the subject and change the catalog lock. An authorized duplicate still returns the original binding. Verify both checkpoint prefixes, including terminal cancellation, and deny access after revocation.

Additional mandatory narrative gates (see [narrative stress tests](NARRATIVE_DIRECTOR_STRESS_TESTS.md)): time-scoped genesis/refinement and complete-history distinction (N03); empty-space dependency closure and static/ready separation (N01); bounded stale-retry and safe window behavior (N02); capability/requirement failures with no silent relaxation (N08). Preserve all previous semantic gates. Implementation and verification remain pending.

## 14. Open implementation decisions

The following are engineering spikes, not unresolved product direction:

- Final JSON Schema, combinator syntax, namespace conventions, internal graph/index representation and precise unit model.
- Supported V1 expression subset, arithmetic precision, numeric propagators and specialist backend selection. Consider existing solver libraries only after measuring browser/WASM compatibility, licenses, incremental solving and cancellation.
- Exact source priority tables and soft scoring/seeded diversity policy within the adopted default/rebuild semantics; define fixture-based acceptance criteria before freezing.
- Goal-directed planning index, choice heuristics and whether conflict learning is worth the cost.
- Concrete specialist evidence schemas and staged layout algorithms per provider, within the adopted witness/cut/rejected-assignment/unknown contract.
- Concrete performance budgets and package layout after vertical slices, not before.

Do not add a separate general template engine merely for convenient syntax. Do not attempt a complete universal theorem prover or world-wide optimizer in V1. Implement the small common model, test each feature through a real scenario, and expand only when a missing primitive cannot be expressed compositionally.

**Success criterion:** a director can specify a small or intricate set of requirements in JSON, leave unrelated parameters free, and receive a coherent, reproducible, physically validated generation plan or a precise failure. The engine remains unaware of individual genres and concrete content; new families, styles, relationships and mechanics arrive through typed rules and provider contracts.
