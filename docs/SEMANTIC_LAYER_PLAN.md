# Scenurgy — Semantic Layer and Constraint Resolution Implementation Plan

> **Version:** 0.1 — proposed implementation baseline  
> **Status:** Design, not an implemented API  
> **Parent plan:** [Engine Architecture & Implementation Plan](IMPLEMENTATION_PLAN.md)  
> **Scope:** Director requirements, semantic knowledge, procedural generation, parameter resolution and spatial feasibility.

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
11. [Incremental world generation and persistence](#11-incremental-world-generation-and-persistence)
12. [Diagnostics, validation and performance](#12-diagnostics-validation-and-performance)
13. [Implementation sequence and acceptance tests](#13-implementation-sequence-and-acceptance-tests)
14. [Open implementation decisions](#14-open-implementation-decisions)

## 1. Purpose and decisions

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

### 3.3 Collections and references

Collections are not append-only lists of unrelated generated objects. Support these composable operations in the request/authoring facade:

- ensure: bind a compatible existing or provisional entity, or create one if policy allows.
- ensureMany: enforce count bounds and distinct identities within a declared scope.
- refine: intersect constraints on a named entity or selected member; preserve its identity.
- append/new: explicitly require another distinct member.
- exclude: forbid a class, entity or combination in the specified scope.
- replace: rewrite a provisional binding or a replaceable rule obligation, never mutate committed facts silently.

Implement the operations as existential/cardinality/reference constraints and binding policy, not separate resolvers. A role such as tavern.counter is a stable named binding, not an array position. Repeated roles have deterministic slot keys; alternative search branches must not leak IDs or objects. Explicitly state when different role bindings may share an entity and when allDifferent is required.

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
rule("base:tavern.structure", Tavern, t => [
  isA(t, Building),
  ensure(t.hall, DiningRoom),
  ensure(t.counter, BarCounter),
  ensure(t.bartender, Bartender),
  ensureMany(t.tables, Table, range(2, 12)),
  inside(t.counter, t.hall),
  inside(t.bartender, t.hall),
  ...forAll(t.tables, table => inside(table, t.hall)),
  defaultTo(behind(t.bartender, t.counter)),
  defaultTo(near(t.bartender, t.counter)),
]);
```

Here ensure introduces or binds a named entity, and the ellipsis expands a helper's generated expressions; the core does not inspect the name Tavern. The actual syntax may instead return one quantified AST node. Required functional structure and replaceable defaults are separate effects. A ruined or abandoned tavern should use explicit overrideable population rules or a more appropriate type, not break mandatory facts silently.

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

## 7. Resolution algorithm

### 7.1 Bounded transaction and state

A generation session reads an immutable World revision plus a pinned catalog and rule set. It owns a provisional graph, constraint store, variable domains, candidate alternatives, dependency indexes, pending worklist, rollback trail and budget. These are implementation structures, not more semantic abstractions.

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
- Cardinality constrains how many entities may be created or reused; each existential key (rule ID, scope ID, role, bound IDs, index) has stable identity and duplicate suppression.
- Conditional constraints become active only for proven guards or explicit choice assumptions.
- Quantifiers register dependencies on collection membership and are rechecked for newly created members.
- Providers contribute required fields, capabilities, parameter domains and structural constraints.

Iterate until no domain or relevant obligation changes. Empty domain, violated hard relation or impossible cardinality is a conflict. Reaching a propagation fixpoint does **not** prove satisfiability: correlated constraints may require search.

Reject unsupported recursive creation, cap depth/cardinality/number of firings and detect cycles. Finite monotone propagation terminates under finite domains; interval narrowing and non-monotonic assumptions need explicit tolerances, iteration limits and rollback. Use stratified or explicitly guarded negation initially. Avoid recursively generating an unbounded world.

### 7.3 Search and sampling

Choose a variable or unresolved branch (entity identity, family/provider, count, topology, numeric parameter). Prefer constrained choices first, e.g. minimum remaining values with stable tie-breaking. Order choices using hard feasibility, declared priority, contextual soft score and deterministic randomization. For discrete choices, use finite candidate sets; for continuous ones use supported propagators, derived values, bounded numeric solving or explicit discretization with unit-aware precision.

After each assignment, rerun affected propagation and rule expansion. Backtrack over choice points, restoring provisional facts, constraints, defaults, bindings, reservations and derived state. Prefer a trail or persistent snapshots over copying the entire world per candidate. Constraint provenance can help identify conflict variables and learn sound exclusions later. Only use sound exclusions; a single failed heuristic layout is not proof that the entire family is impossible.

Do not independently sample each field after propagation if cross-variable constraints remain. The sampler is part of search: construct a joint satisfying assignment. It may use deterministic weighted random choices or choose among a bounded pool of feasible solutions. A seed derives from world seed, stable scope/entity/role, purpose and pinned algorithm version; never depend on worker completion order or global RNG call order. A seed alone is not a stable save format across changed catalogs or algorithms.

V1 can use a modest finite-domain/interval propagator and bounded backtracking implemented in TypeScript. Add specialist solvers via contracts when real use cases justify them. General nonlinear, integer, continuous and geometric search cannot be guaranteed complete or fast. Do not promise a universal optimal solver.

### 7.4 Result semantics

| Result | Meaning |
| --- | --- |
| Satisfied | Complete checked assignment for the requested commitment scope |
| InvalidRequirement | Schema, type, unit, reference or scope error |
| UnknownVocabulary / UnsupportedOperation | Engine does not implement a requested semantic primitive |
| NoProvider | No available registered provider supports the requested output/capability |
| Unsatisfiable | Contradiction proven within the declared model and bounds |
| BudgetExceeded / Unresolved | Search ended without a verified solution or proof |
| StaleRevision / Cancelled | Session must be revalidated, retried or abandoned |
| InvalidAsset / PackageUnavailable | Provider output or dependency failed validation |

Return actual values, resolved IDs, unmet preferences, provenance and diagnostic evidence. Where possible propose changes, but never apply them without authorization. A timeout is not unsatisfiability. A partial plan may be reported for diagnosis but cannot masquerade as a successful atomic generation.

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

### 8.2 Feedback and bidirectional coordination

A naive one-pass leaf-first build fails when a room envelope restricts furniture or a parcel restricts a house. Use prepare -> layout -> build, with feedback. Coarse parent constraints can narrow child sizes before expensive preparation. If a prepared child does not fit, return a proven bound, an exact rejected assignment, or an unresolved layout outcome. Only the first two can safely exclude corresponding choices. Search may revise provisional dimensions, family, count or provider while preserving hard requirements.

Spatial feasibility can be checked at multiple resolutions: cheap bounds/footprints first, then detailed collision, navigation, visibility and attachment checks. Validate final output against its promised parts/capabilities, units, transforms and constraints. Do not commit invalid geometry. Workers receive immutable jobs; scheduling and dependency ordering belong to the generation orchestrator. Dispose rejected geometry and reservations.

## 9. Worked scenario: a complex tavern

### 9.1 Director intent

A poor medieval gothic tavern in a forest, maximum one-floor gross area 150 m². Seven visitors; three sit at one table near a window. Exactly one chair should be expensive and futuristic; other furniture should match the local style. The bartender stands behind the counter. A storage room is accessed through a door behind the counter. A hidden cellar passage leads out into the forest. If the exterior temperature is below 5 °C, a fireplace must be burning. The tavern owner is wealthy, independent of the tavern's appearance.

For this example assume the gross-area limit applies to the above-ground floor, not the cellar or tunnel; the director may specify a different scope. Also require six additional distinct seats if all seven visitors are seated, but do not assume unrequested visitor grouping. Temperature is a World fact or unresolved variable, not invented by the rule.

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
  countWhere(t.hall, Chair, c => eq(c.futuristic, 0.9), 1),
  ensure(t.storageRoom, StorageRoom),
  ensure(t.storageRoom.entrance, Door),
  behind(t.storageRoom.entrance, t.counter),
  ensure(t.cellar, SecretBasement),
  connects(t.cellar.exit, forest),
  implies(lt(t.outsideTemperature, celsius(5)),
          and(exists(t.fireplace, Fireplace), eq(t.fireplace.burning, true)))
]
```

The numeric style threshold and exact predicate defining the exception must be explicit (e.g. future intensity >= 0.8 if that is what the director means). Real request schemas must bind all referenced roles, validate units and distinguish select versus create. All helper names in this document are proposed examples.

### 9.3 Rule expansion and dependency propagation

The abstract Tavern rule creates/binds hall, counter, bartender and a bounded number of tables without knowing the epoch. Storage and cellar rules introduce entrances and required access. The dining rule activates for each assigned visitor and introduces seating capacity obligations. It can bind the special chair to one existing seat obligation instead of creating an unnecessary extra chair.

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

## 11. Incremental world generation and persistence

World is the authoritative owner of committed facts. The semantic graph over committed entities is a revision-consistent projection of World, and the provisional graph belongs to a generation session. Query existing records even if presentation is unloaded. Separate containment, semantic relations, context propagation and spatial chunk ownership.

Generation requests must declare extent, depth, expected commitment granularity, scope and budget. Plan coarse regions and long-range topology before fine detail; reserve river crossings, road continuations and plot-critical building sites before chunk materialization. The semantic layer need not instantiate every tree, chair or galaxy simultaneously. Deferred obligations are explicit durable records with stable IDs and bounds, not silently dropped requirements.

Use stable seeds and canonical boundary/ownership keys independent of generation order. Scope a solver to the requested region and dependency closure, with committed border constraints and reservations. Merge only validated nonconflicting changes at the World transaction boundary. If a dependency revision changes while a worker solves, reject stale results or revalidate against the current snapshot; never overwrite blindly.

Commit concrete facts, bindings, chosen provider/version/parameters, rule/catalog version, relevant spatial commitments and deferred obligations through events. Rebuild derived semantic indexes from replay. Existing recipes and results must remain reproducible or be stored explicitly where deterministic regeneration is not guaranteed. Do not rerun newer rules to reinterpret committed history on load. Saving remains at safe points per the parent plan.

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
| S2 / M1 | Bounded rule matching, existential bindings, cardinality, defaults/overrides | Abstract tavern expansion is idempotent; no duplicate chairs; local override remains local |
| S3 / M2 | Candidate disjunctions, propagation, backtracking and seeded sampling | Chair-family coherence; incompatible alternatives eliminated; joint table/seat example solves in both directions |
| S4 / M2 | Provider selection, semantic mappings, prepare/layout/build contracts | Two different providers fulfill the same type/capability; invalid asset or layout rejected with feedback |
| S5 / M3 | Incremental scopes, spatial commitments, deferred obligations, transaction/replay integration | City/forest/river fixture succeeds in different chunk orders and preserves committed facts |
| S6 / M4–M6 | Advanced quantifiers, goal-directed host selection, runtime capabilities, Studio, performance | All supported complex fixtures exercise reusable rule paths; unsupported operations explicitly diagnosed |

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

## 14. Open implementation decisions

The following are engineering spikes, not unresolved product direction:

- Final JSON Schema, combinator syntax, namespace conventions, internal graph/index representation and precise unit model.
- Supported V1 expression subset, arithmetic precision, numeric propagators and specialist backend selection. Consider existing solver libraries only after measuring browser/WASM compatibility, licenses, incremental solving and cancellation.
- Default conflict precedence across multiple context sources, soft scoring and seeded diversity policy; define fixture-based acceptance criteria before freezing.
- Goal-directed planning index, choice heuristics and whether conflict learning is worth the cost.
- Geometric feedback vocabulary and staged layout algorithms per provider; identify what is provable versus heuristic.
- Concrete performance budgets and package layout after vertical slices, not before.

Do not add a separate general template engine merely for convenient syntax. Do not attempt a complete universal theorem prover or world-wide optimizer in V1. Implement the small common model, test each feature through a real scenario, and expand only when a missing primitive cannot be expressed compositionally.

**Success criterion:** a director can specify a small or intricate set of requirements in JSON, leave unrelated parameters free, and receive a coherent, reproducible, physically validated generation plan or a precise failure. The engine remains unaware of individual genres and concrete content; new families, styles, relationships and mechanics arrive through typed rules and provider contracts.
