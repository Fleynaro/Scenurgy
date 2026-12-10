# Scenurgy — Engine Architecture & Implementation Plan

> **Version:** 0.1 — initial architecture baseline  
> **Status:** Draft for review; not a specification of an existing implementation  
> **Technology:** TypeScript, Babylon.js, browser-first thick client  
> **Scope:** Single-player, director-driven interactive cinematics first; general gameplay later.

## Table of contents

1. [Vision and scope](#1-vision-and-scope)
2. [Architectural decisions and invariants](#2-architectural-decisions-and-invariants)
3. [System architecture and repository layout](#3-system-architecture-and-repository-layout)
4. [World model and spatial identity](#4-world-model-and-spatial-identity)
5. [Semantic layer: RDF, requirements and rules](#5-semantic-layer-rdf-requirements-and-rules)
6. [Generation orchestration and solvers](#6-generation-orchestration-and-solvers)
7. [Asset SDK, packages and delivery](#7-asset-sdk-packages-and-delivery)
8. [Spatial planning, semantic fields and streaming](#8-spatial-planning-semantic-fields-and-streaming)
9. [Commands, actions, events and simulation](#9-commands-actions-events-and-simulation)
10. [Interactions, perception and cinematic presentation](#10-interactions-perception-and-cinematic-presentation)
11. [Director protocol and player interaction](#11-director-protocol-and-player-interaction)
12. [Persistence and save games](#12-persistence-and-save-games)
13. [Rendering, concurrency and performance](#13-rendering-concurrency-and-performance)
14. [Scenurgy Studio](#14-scenurgy-studio)
15. [Engineering standards](#15-engineering-standards)
16. [Testing and visual validation](#16-testing-and-visual-validation)
17. [Observability](#17-observability)
18. [Implementation roadmap](#18-implementation-roadmap)
19. [End-to-end reference scenario](#19-end-to-end-reference-scenario)
20. [Risks, open decisions and deferred work](#20-risks-open-decisions-and-deferred-work)

---

## 1. Vision and scope

Scenurgy is a **high-level game and cinematic engine**, not a particular game, a collection of cutscenes, or merely a procedural world generator. It provides an executable, persistent, semantically understandable universe in which an AI director can tell stories using high-level intentions. Procedural generation is one subsystem of that engine.

The director requests a setting and orchestrates actors, dialogue, actions and cameras. The engine discovers or generates compatible surroundings, executes actions in a physical world, and reports what actually happened. A scene is a narrative and execution context within an existing universe, not a disposable level. Subsequent scenes must reuse and extend that universe rather than reset it.

The artistic target is believable, realistic 3D: physically based materials, convincing lighting, appropriate proportions, coherent environments and natural interactions. Support medieval, fantasy, contemporary, retrofuturistic and science-fiction settings without embedding any particular fictional universe into the engine.

The initial product is a director-controlled cinematic experience with limited player interaction (especially dialogue and narrative choices). The long-term architecture must also accommodate conventional third-person or first-person gameplay, combat, vehicles, free exploration, inventories, maps, travel, destruction and multiplayer. Do not require those features to be complete before shipping the first cinematic vertical slice.

### 1.1 Goals

- A persistent universe that can grow according to narrative needs while preserving all committed facts.
- A high-level, bidirectional interface between an external director and a client-side World.
- Declarative requirements expressed in terms of semantic entities, capabilities, relationships and constraints, rather than concrete meshes or builder-specific parameters.
- Independent, dynamically delivered procedural and conventional asset packs; new content and mechanics must not require modifications to the core engine.
- Rich semantic parts and interaction contracts so generated objects are usable, not decorative geometry.
- Parallel, incremental generation and bounded streaming suitable for mobile devices.
- Event-sourced durable world state, local save slots, and a reliable restore path.
- A separate developer studio with visual inspection, manual director controls, automated builder validation and diagnostics.

### 1.2 Initial non-goals

No autonomous narrative agents replacing the director, authoritative multiplayer, unrestricted third-party code execution, arbitrary-time saves, complete destruction simulation, exhaustive biome/content catalogs or perfect procedural human anatomy in the first release. Do not mistake a prototype limitation for a permanent architectural restriction.

## 2. Architectural decisions and invariants

The following owner decisions are accepted as the initial baseline.

| Decision | Consequence |
| --- | --- |
| Client is thick and authoritative in single-player | World generation, simulation, interactions and rendering run locally. The director server supplies intentions, not per-frame state or rendered scenes. |
| World persists across scenes | New requests query existing facts first; generation extends or refines only genuinely undefined content. |
| Director controls the world initially | No independent NPC or background narrative decision may unexpectedly advance or derail the plot. Director-authorized ambient activity, physics and action execution are allowed. |
| Committing a fact fixes it | Observation or mesh creation is not the commitment boundary. A committed fact may change through legitimate subsequent events, not silent regeneration. |
| Save at safe points initially | Mid-action and mid-physics restoration are not required in v1. The format remains extensible. |
| Extensive physical and semantic interactions | Do not artificially restrict the engine to dialogue or a small set of scripted cutscenes. Director control is a policy, not a limit on mechanics. |
| Asset packs may add mechanics | Packages can register namespaced actions, components, event schemas and behavior implementations via controlled SDK contracts. |
| Semantic vocabulary is extensible | Packs can contribute classes, relations, capabilities, property definitions and rules. |
| Infeasible intentions receive structured feedback | Do not violate world constraints to please the director; report conflicts and possible alternatives. |
| No fixed normalized profile vectors | Builder parameters have explicit names and types, including normalized floats, integers and enums. Spatial fields are a separate spatial representation. |

**Invariants:** one authoritative writer for each World timeline; all durable mutations are committed through the event pipeline; no builder directly mutates World; no core dependency on a concrete asset pack; no renderer handle in durable domain state; no silent relaxation of hard requirements; no retroactive rewrite of committed facts. Derived indexes, cached meshes, diagnostic logs and transient per-frame state are not separate sources of truth.

The choices below regarding exact libraries, package names, rule evaluation strategies, schemas and performance targets are proposals for validation rather than frozen APIs.

## 3. System architecture and repository layout

```mermaid
flowchart TD
    D[Director server / LLM] <-->|Commands, queries, results, events| G[Client command gateway]
    P[Player input and choices] --> G
    S[Studio] --> G
    G --> W[World runtime / transaction coordinator]
    W --> A[Action and simulation runtime]
    W --> GEN[Generation orchestrator]
    GEN --> SEM[Semantic planner / rule resolver]
    SEM <--> RDF[Semantic graph and indexes]
    GEN --> R[Asset registry and resolver]
    R --> WP[Bounded worker pool]
    WP --> GEN
    W --> ES[Event store and snapshots]
    ES --> RDF
    W --> STR[Spatial streaming]
    A --> PRES[Presentation]
    STR --> PRES
    PRES --> B[Babylon.js rendering / physics / animation]
    PACK[Independent asset packs] --> R
    PACK --> A
```

World is the logical universe and its mutation boundary. A Babylon Scene is only a loaded runtime representation; one World may use multiple scenes or local coordinate spaces over its lifetime. The simulation adapter may invoke Babylon physics through a controlled interface. Domain reducers never depend on Babylon classes.

Suggested workspace layout (adapt after the first tooling spike):

```text
Scenurgy/
  AGENTS.md
  docs/
    IMPLEMENTATION_PLAN.md
    adr/
  packages/
    contracts/           # IDs, schemas, wire and domain types
    core/                # World, transactions, entity state
    semantic/            # RDF adapter, vocabulary, rules, queries
    generation/          # planning, requirements, candidate resolution
    asset-sdk/           # stable public extension contracts and helpers
    asset-runtime/       # manifests, loading, registry, validation
    spatial/             # reference frames, spatial fields, indexes
    streaming/           # chunk lifecycle and task scheduling
    simulation/          # actions, mechanics, control, world clock
    persistence/         # event journal, snapshots, save slots
    renderer-babylon/    # graphics, physics, animation adapters
    protocol/            # bidirectional RPC and director interface
    telemetry/           # structured logs, tracing and metrics
    test-harness/        # reusable builder/mechanic tests
  apps/
    client/
    director-server/
    studio/
  asset-packs/           # independently built and delivered, NOT core code
    base/
    nature/
    characters/
    medieval/
  templates/
    asset-pack/
```

Start with a small number of meaningful packages, then split as boundaries become real. Do not create dozens of empty packages merely to match this diagram. Enforce dependency direction through workspace exports and CI. Asset packs depend on public contracts, SDK and explicitly permitted utilities, never private runtime modules. Engine startup loads a selected catalog; even baseline furniture, terrain and character generation live outside core. Asset packs can move into separate repositories without changing their public contract.

## 4. World model and spatial identity

Use stable identifiers for universes, spaces, entities, semantic parts, actions, events and generation requests. A record may exist without an active mesh. An entity has typed component/state data and semantic facts; use data-oriented storage or ECS where hot simulation paths justify it, not an inheritance hierarchy for every possible object.

Separate three kinds of structure:

- **Containment / local coordinate frames:** Universe → star system → planet → region → building → room, or Universe → space region → moving starship → deck → compartment. A cave or dungeon can be nested in a terrain region.
- **Semantic relations:** ownership, membership, part-of, located-in, attached-to, connected-to, facing, near, inside, supports, occupied-by. Relations need not form a tree.
- **Streaming partitions:** spatial chunks/cells are resource management units, not entity ownership or the ontology hierarchy.

Use hierarchical reference frames with explicit units and transform conventions. Keep global coordinates at suitable precision and convert to local render/physics coordinates near the active origin. Reparenting a character entering a moving vehicle must preserve the correct world pose and then follow the vehicle's frame. Support interiors of moving ships, not only static terrain.

A large entity crossing several chunks is created once with one durable ID and one owner record. Maintain overlapping spatial references and shared residency; unload only when no loaded partition or active action requires it. A region, building or container may contain undefined child content. Distinguish unknown, explicitly absent, planned, committed, loaded and unloaded.

Authoritative state includes meaningful entity/component values, relationships and committed generation recipes. Spatial and RDF indexes are derived projections. Large geometry buffers are derived artifacts or versioned binary resources, not triples or domain events.

## 5. Semantic layer: RDF, requirements and rules

This is a foundational subsystem, not just a search feature. Its purpose is to let a director or a builder state **what must exist and how it relates to the world**, without naming a concrete asset implementation.

### 5.1 RDF knowledge model

Adopt RDF as the logical semantic graph model. Use a bounded subset of RDFS/OWL-style type inheritance and inference where useful. Evaluate an in-process RDF implementation, SPARQL queries, and SHACL or equivalent shape validation during the foundation spike. Do not commit to a heavyweight general-purpose reasoner before measuring browser cost.

| Layer | Responsibility |
| --- | --- |
| Vocabulary / ontology (TBox) | Classes, subclass relations, properties, domains, ranges, capability definitions, semantic relation meanings. |
| World facts (ABox) | Actual generated objects, characters, parts, locations, capabilities and committed relationships. |
| Asset catalog | Declared output types, supported capabilities, parameter domains, specialization rules, versioned provider metadata. |
| Rule definitions | Contextual defaults, requirements, composition, parameter restrictions and spatial relations. |
| Request overlay | Director or parent-builder requirements and scoped rule overrides for a specific generation request. |

Use stable namespaced IRIs or equivalent stable identifiers (examples: `core:Tavern`, `core:extractResource`, `pack.medieval:OakChair`). Pack vocabularies may extend the common ontology without redefining reserved core meanings. Validate namespaces, property types, units, schema versions and dependencies when registering packs.

An example graph in illustrative Turtle:

```turtle
@prefix core: <https://scenurgy.example/core/> .
@prefix w: <urn:scenurgy:world:> .
@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .

core:Tavern rdfs:subClassOf core:Building .
core:Pickaxe rdfs:subClassOf core:MiningTool .
core:MiningTool rdfs:subClassOf core:Item .

w:tavern17 a core:Tavern ;
    core:locatedIn w:forest1 ;
    core:era core:Medieval .

w:chair42 a core:Chair ;
    core:locatedIn w:tavern17 ;
    core:near w:table8 ;
    core:facing w:table8 .
```

These identifiers and serialization details are illustrative, not registered namespaces. RDF stores semantic relationships, not triangle meshes or all physical transforms. Runtime state remains event-sourced; a semantic projection can be rebuilt from its snapshot plus committed events and pinned vocabulary versions. Query results must identify the World revision they describe.

RDF is open-world by default: lack of a fact is not proof that it is false. Explicitly represent generation status and known absences; use bounded closed-world checks only over declared complete scopes (for example, the known inventory of a committed container). Validation is not the same thing as inference, and neither is the same as generation. RDF alone cannot invent a valid floor plan or allocate coordinates.

### 5.2 Typed requirements versus concrete parameters

| Concept | Example |
| --- | --- |
| Semantic type | Chair, Weapon, Tavern, MiningTool |
| Property | Luxury, cost, era, condition, portability |
| Capability | Sit, open, carry, extractResource(coal) |
| Requirement | A portable tool that can extract coal |
| Builder parameter | Leg count, seat height, material finish |
| Constraint | No intersecting colliders; legs must support a seated character |

Parameters are named typed values: normalized floats where meaningful, bounded integers, enums, booleans, and dimensional quantities with explicit units where needed. Prefer schema-declared domains, defaults, descriptions and UI metadata. Do not use an anonymous all-purpose vector of 0–1 features. A specific builder can expose its native controls; common semantic properties need not map one-to-one onto those controls.

Requirements specify acceptable sets or ranges, not just target scalars. Supported operators should include equality, numeric ranges, enum membership, existence, type/subtype, relation predicates, cardinality, and capability matching with arguments. Introduce richer logical composition only as needed.

- **Hard:** must hold; intersection of mandatory domains must be satisfiable.
- **Soft:** preferences ranked by a declared weight or priority; deviations are reported.
- **Inherited context:** scoped defaults or constraints with explicit hardness and provenance. Inherit property by property, not by replacing an entire profile.
- **Invariant:** world, asset or safety constraint that cannot be disabled by a director's ordinary override.

A chair request with luxury in [0.7, 1.0] and cost in [0.1, 0.4] should produce any feasible combination. Do not average incompatible hard ranges. If cheapness is a soft preference, a more expensive chair can be returned with a deviation report; if both ranges are hard and no candidate satisfies them, return a typed unsatisfiable result. An unsuccessful search or timeout is not proof of mathematical infeasibility.

### 5.3 One rule representation, two authoring interfaces

Use a declarative, serializable rule model over RDF facts and typed requirement expressions. The director emits JSON; TypeScript authors use strongly typed wrappers/combinators that compile to the same canonical representation. There must not be two independent semantics or an arbitrary JavaScript interpreter exposed to the director. Exact public DSL syntax remains open; the examples establish intended semantics only.

A rule consists of a stable ID, scope, selector, optional condition, effects, priority, and override policy. Scope may cover the entire universe, a region, a class, a particular entity or a generation request. Effects may introduce required entities, restrict parameter/property domains, require relations, forbid candidates, and inherit context.

| Effect | Meaning |
| --- | --- |
| ensureExists | Introduce a typed requirement for an entity or collection, with stable binding and cardinality. Reuse compatible existing facts when permitted. |
| constrainParameter / constrainProperty | Narrow a candidate's allowed domain. |
| setDefault | Supply a replaceable default when no stronger applicable value exists. |
| ensureRelation | Require a semantic or spatial relationship between bound entities. |
| forbid | Exclude a type, capability, property combination or relation. |
| inheritContext | Explicitly propagate selected contextual properties to another requirement. |

The system must support forward and goal-directed generation. A Tavern may imply a bartender and seating. Conversely, a request for a bartender can make a Tavern a suitable host candidate. The latter is an explicit planning search over rules and provider capabilities, not an automatic reversal of every implication.

### 5.4 Specializations without unnecessary abstractions

Previous template discussions identify a useful concept: a named specialization is a **subspace of the parameter domain**, possibly with composition and relation requirements. For example, a particular weapon family constrains mechanism, appearance and compatible parts while leaving other properties variable.

Do not introduce a second template resolver merely to represent this. Prefer ordinary semantic types plus reusable named rules and constraints that narrow the domain. A named specialization can have its own asset provider if its geometry differs fundamentally. A general weapon builder and a specialized energy-blade builder can coexist; selection is by output contract, not hardcoded switch statements. Keep a distinct template abstraction only if future use cases demonstrate that the rule model cannot express reusable parameter subspaces or composition adequately.

### 5.5 Rule precedence and local overrides

RDF inference is generally additive; it does not automatically replace conflicting defaults. Implement an explicit rule-resolution policy:

1. Collect applicable rules from pinned pack catalogs, ontology, inherited context, existing facts and request scope.
2. Resolve explicit overrides by target rule ID and scope. Validate that the target is overridable and that its scope permits the change.
3. Combine invariant and hard constraints by intersection; reject conflicts rather than picking an arbitrary winner.
4. For replaceable defaults, prefer explicit overrides, more-specific scope and declared priority. Use stable ordering for reproducibility; incompatible equally ranked defaults should be diagnosed, not silently chosen when meaningful.
5. Evaluate remaining soft preferences when ranking feasible assignments.
6. Record the applied/suppressed rules, bindings, provenance and resulting constraints in a resolution report.

A scoped override may disable a default rule, replace selected effects or conditions, or add a rule. Preserve unspecified effects (e.g. a chair remains near a table even when its orientation changes). Local overrides cannot rewrite already committed facts or bypass non-overridable physical invariants.

Implement bounded evaluation, explicit rule phases, stable generated requirement IDs, duplicate suppression, cycle detection, maximum expansion depth, candidate/search budgets and cancellation. Validate rule references and reject unsupported or ambiguous recursion. If monotonic inference is used, isolate it from non-monotonic override resolution. Never execute unconstrained SPARQL updates or arbitrary director-supplied code.

### 5.6 Tavern composition and local rule example

Consider a default rule that seats chairs around tables in any tavern. The rule creates semantic obligations and does not place meshes.

```json
{
  "id": "core:tavern.seating",
  "scope": { "type": "core:Tavern" },
  "select": { "bind": "table", "type": "core:Table", "within": "scope" },
  "effects": [
    {
      "op": "ensureExists",
      "bind": "chair",
      "type": "core:Chair",
      "count": { "min": 2, "max": 6 },
      "within": "scope"
    },
    {
      "id": "distance",
      "op": "ensureRelation",
      "subject": "chair",
      "predicate": "core:near",
      "object": "table"
    },
    {
      "id": "orientation",
      "op": "ensureRelation",
      "subject": "chair",
      "predicate": "core:facing",
      "object": "table"
    }
  ],
  "priority": 10,
  "overridePolicy": "local"
}
```

A separate furniture composition rule ensures tables exist; the seating rule is evaluated for each table binding. Repeated evaluation must not create duplicate chairs. Each required chair is independently resolved, with stable bindings and a shared spatial layout plan.

Illustrative director overlay for a particular tavern being generated:

```json
{
  "scope": { "entity": "tavern-request-1" },
  "overrides": [
    {
      "rule": "core:tavern.seating",
      "replaceEffect": "orientation",
      "with": {
        "op": "ensureRelation",
        "subject": "chair",
        "predicate": "core:facingAwayFrom",
        "object": "table"
      }
    }
  ],
  "requirements": [
    {
      "select": { "type": "core:Chair", "within": "scope" },
      "property": "core:style",
      "equals": "core:HighTech",
      "strength": "hard"
    }
  ]
}
```

The tavern remains medieval while its chairs are deliberately high-tech, because the overridable style default is locally replaced. The chairs still have to fit, remain near tables and be physically usable. Other taverns are unaffected. If the setting has a hard technological restriction, the override fails with an explanation rather than silently breaking the world.

TypeScript asset authors should express the same default with typed builders, not handcrafted JSON:

```ts
// Illustrative SDK syntax; names and generics are not finalized.
defineRule("core:tavern.seating")
  .scope(types.Tavern)
  .forEach("table", select(types.Table).withinScope())
  .ensure("chair", types.Chair, count(2, 6))
  .relate("chair", relations.near, "table", { id: "distance" })
  .relate("chair", relations.facing, "table", { id: "orientation" })
  .priority(10)
  .allowLocalOverride()
  .build();
```

The wrapper returns the canonical AST. Include round-trip serialization, validation and parity tests between JSON and TypeScript authoring. A director must be able to inspect rule IDs and valid vocabulary rather than guessing them.

### 5.7 Capability-based asset resolution example

A cave requests an item capable of extracting coal, not a Pickaxe by name.

```json
{
  "type": "core:Item",
  "requires": [
    {
      "capability": "core:extractResource",
      "arguments": { "resource": "core:Coal" }
    },
    { "property": "core:portable", "equals": true }
  ],
  "prefers": [
    { "property": "core:cost", "range": [0.1, 0.4], "weight": 1 }
  ]
}
```

The catalog may offer a medieval pickaxe, contemporary drill or futuristic laser cutter. Inherited epoch and technology rules eliminate or rank candidates, and their own solvers check feasibility. A newly installed compatible pack becomes a candidate automatically. Core cave generation never imports concrete tools. Semantic capabilities are tied to actual registered mechanics, not merely descriptive labels.

## 6. Generation orchestration and solvers

Separate the semantic planner, parameter solver and spatial solver. A builder is a specialist black box for producing geometry, materials and semantic parts from a typed domain, not a global rule engine. A layout builder or regional planner may compose other providers through declarative child requests.

### 6.1 Pipeline

1. Normalize the request, assign stable bindings and resolve scope/context at a known World revision.
2. Query existing committed entities and reuse those satisfying the requested constraints, unless the request explicitly requires a new entity.
3. Resolve applicable rules and derive a bounded dependency graph of semantic obligations.
4. Discover providers by output type, capabilities, property declarations and pack availability.
5. Filter and rank candidates; prefer feasible constraints, then soft score, context fit and seeded diversity. Do not use popularity or nearest-vector distance as a substitute for compatibility.
6. Run the candidate's parameter solver; select a feasible typed assignment, including specialization constraints.
7. Resolve layout/placement requirements using geometry bounds, parts, paths, collision checks and regional commitments. Backtrack to another candidate or assignment when necessary.
8. Materialize the plan in workers into validated serializable asset descriptors. Validate output semantics, geometry, resources and physical/spatial constraints.
9. Recheck the relevant World revision, dependencies and reservations. Atomically commit accepted facts, entity IDs, relations, chosen recipes and generation events.
10. Stream/materialize presentation resources as needed; report actual results, unmet soft preferences and any failures to the director.

Planning is provisional until commitment. Meshes can be prepared before commit but must not become authoritative facts. A failed scene request must not leave half-committed dependent entities unless explicitly split into documented independent transactions. Release reservations and temporary buffers on cancel/failure. A renderer failure after a successful commit is a materialization problem, not permission to delete history.

### 6.2 Builder and resolver contracts

A provider advertises output classes, capability signatures, property domains, parameter schema, feasibility/estimation hooks, resource costs and supported quality levels. Its solver receives a normalized constraint set, context and deterministic random source. It returns success with chosen parameters and achieved properties, or a typed failure with reasons. A builder then produces a descriptor from the chosen assignment; it must not silently change hard constraints.

Geometry specialists may use arbitrary appropriate algorithms behind this contract. Do not require every provider to use the same solver algorithm. Composition is orchestrated through SDK interfaces, not unrestricted mutual imports. Avoid worker deadlocks caused by a worker blocking while recursively waiting on its own saturated pool: schedule dependency graphs centrally or use non-blocking child jobs.

Suggested failure categories: InvalidRequirement, UnknownVocabulary, NoProvider, Unsatisfiable, BudgetExceeded, StaleRevision, Cancelled, InvalidAsset, PackageUnavailable. Include conflicting constraint IDs, rejected providers and feasible alternatives when known; distinguish exhausted search budgets from proven unsatisfiability.

## 7. Asset SDK, packages and delivery

### 7.1 Asset types

Procedural builders (objects, terrain, materials, textures, layouts, characters), procedural animations and motion providers, conventional GLB/glTF models and animations, audio files, effects, environment resources, semantic vocabulary/rule contributions, and behavior/mechanic extensions are all supported asset categories.

Core must not contain the concrete implementation of a chair, tavern, planet, cave, car, or weapon. The geometry complexity belongs to separately authored, testable black boxes. A specialist author or AI agent should receive only the SDK, its package, documentation and harness to work independently.

Use multiple focused builders where fundamentally different structures are involved (e.g. four-legged chairs versus wheeled office chairs). A builder can span diverse styles, but must not become an unmaintainable universal mega-builder. The registry, not the core, handles diversity.

### 7.2 Package format and discovery

Each independently built package exposes a manifest containing package ID, version, content hash, SDK compatibility, dependencies, entry points, resource URLs/hashes, vocabulary and provider metadata, exported actions/components/events, and declared execution permissions. Metadata should be discoverable without executing every builder or downloading every geometry file.

Compile TypeScript to compact versioned JavaScript modules; use immutable, content-addressed delivery and HTTP compression. Deliver modules, GLB, textures and audio on demand. Support local developer packs and a curated remote catalog first. Later allow registered external repositories to publish validated packages rather than executing arbitrary Git checkout contents.

Pin package and dependency versions in World/save manifests. Cache by content hash; verify integrity and compatibility. Missing historical versions must produce a recoverable load error or an explicit migration, not silent replacement. Track licenses, resources, and package attribution.

### 7.3 Generated asset descriptor

The following is conceptual, not a frozen TypeScript interface:

```ts
interface GeneratedAsset {
  readonly geometry: readonly GeometryDescriptor[];
  readonly materials: readonly MaterialDescriptor[];
  readonly parts: readonly SemanticPartDescriptor[];
  readonly colliders: readonly ColliderDescriptor[];
  readonly capabilities: readonly CapabilityDescriptor[];
  readonly animations: readonly AnimationDescriptor[];
  readonly lods: readonly LodDescriptor[];
  readonly properties: PropertySet;
}
```

Descriptors include units, local transforms, stable semantic part keys, bounds, resource references and schema versions. Use typed arrays and transferable buffers for geometry and generated texture data. Support node-material graphs through validated, versioned descriptors or approved Babylon integrations; avoid inventing a second general-purpose renderer.

Babylon Mesh/Material/Scene objects are runtime handles, not serialized builder output. The Babylon adapter owns GPU resources and disposal. A controlled render-thread extension may be necessary for advanced Babylon features; document it as an exception with lifecycle and security limits.

### 7.4 Extensible mechanics

A package may register namespaced actions, capability implementations, components, validators, pure event reducers, behavior providers and presentation bindings. The SDK must expose read-only queries and a checked transaction/effect interface. Example: a teleportation asset registers an action with a validated destination, costs, effects and event schemas without gaining arbitrary access to mutate World.

Version mechanic state and events. Validate registry collisions, dependencies and serialization. Support migration or retain historical reducers needed for replay. A semantic capability must point to an available compatible mechanic implementation before being advertised as executable.

### 7.5 Trust boundary

Remote JavaScript is executable code. Start with trusted curated packages. Worker isolation is for responsiveness, not a sufficient security sandbox. Hashes/signatures verify integrity/provenance, not behavior.

Before unrestricted community content, design a separate-origin restricted execution environment, narrow message-based APIs, network/storage restrictions, resource budgets and watchdogs. Review extensions that run on the simulation or render thread. No direct access to saves, director credentials or arbitrary network by default. Validate all outputs, bound sizes, reject non-finite geometry and malformed descriptors. An invalid or hanging package must fail its job without corrupting World.

## 8. Spatial planning, semantic fields and streaming

### 8.1 Spatial representations

Use **semantic field + spatial graph + spatial constraints** rather than a single universal grid.

| Representation | Purpose |
| --- | --- |
| Semantic field | Continuous or categorical spatial intent: forest density, moisture, water coverage, temperature, elevation preference, civilization, danger. |
| Spatial graph | Connected roads, rivers, tunnels, corridor networks, room adjacency, entrances and travel routes. |
| Spatial constraints | Named objects, distances, direction, areas, containment, avoidance, accessibility and required connections. |

A field is a sparse, tiled, multi-resolution grid with explicit coordinate frame, cell size, channels, units, interpolation and revision. It is not necessarily a render chunk. For categorical values, define valid blending/transition rules. An unspecified cell is not zero; preserve unknown versus explicit requirements. A director or Studio user can paint regions or submit sparse shapes/brush operations. Fields can be 2D for terrain, floor-local for interiors, or volumetric for special cases.

The director normally states high-level intentions (forest with a tavern, city to the west, road between them). A regional planner constructs the coarse field and connected graph. A detailed grid is optional for precise authorial control. Use graph topology for river flow, route continuity and dungeon accessibility; a wetness bitmap alone cannot define a plausible river. For a starship, prefer modular sections and connection constraints initially; field-based shape guidance is optional research.

### 8.2 Terrain and world content

Plan for all major biome families: forests, meadows, jungle, deserts, mountains, snowy terrain, wetlands, oceans, coastlines and transitions. Support elevation, climate and hydrology constraints, coherent water bodies and river slopes, roads/trails, settlements and building sites.

Caves and dungeons need natural entrances, valid underground volume, connected passages, room layouts, accessibility and appropriate loot or objects. A cave entrance must align with terrain rather than simply cut an arbitrary hole in a heightmap. Evaluate separate cave volume/mesh and terrain stitching techniques. Cities require non-overlapping parcels, connected transport, suitable zoning and coherent object placement.

Regional, terrain, cave and settlement planners/builders are asset-pack providers, not hardcoded core content. The engine supplies spatial contracts and coordination utilities. Start with limited biomes and one settlement type; grow coverage through packs.

### 8.3 Incremental generation and commitments

Maintain spatial planning reservations separately from committed facts and loaded resources. Undefined content can receive new requirements at any time. Planned content may be revised before commitment, subject to existing obligations. Committed content is stable; legitimate events may change it. Materialized/resident is an independent runtime property.

Generate chunks as needed around cameras, active actors, route destinations and director requests; prefetch along anticipated motion. Unload distant geometry, physics and animation instances using hysteresis and reference counts. Retain durable world state and IDs. A house facade may be committed while its unseen interior remains undefined. Later requests can fill rooms or unopened containers while respecting their envelope, entrances, existing facts and previously established obligations. Never use lack of observation as permission to overwrite committed facts.

### 8.4 Seamless parallel generation

Regional planning creates low-cost shared commitments for long-range features: river/road centerlines, boundary elevations and samples, tunnel portals, water levels, terrain seed functions, feature IDs and building footprints.

Use a canonical boundary key independent of which neighbor generates first. Jobs receive immutable plans, neighbor commitments, coordinate frames, explicit seeds and revision tokens. Use global-coordinate sampling or agreed border samples for terrain. Use overlap/halo data and deterministic ownership for border vegetation and features. Handle LOD seams independently with compatible edge geometry or stitching.

Workers generate detail concurrently, not independent contradictory global plans. A central coordinator validates stale results, resolves conflicting reservations, and commits changes serially or in verified non-conflicting transactions. A new request for an uncommitted neighbor may alter its plan but must satisfy the already committed border. If infeasible, return a constraint conflict or propose a transition region. Large structures spanning chunks have one owner and a stable identity.

Tests must cover different generation orders, concurrent overlapping requests, context revision changes, canceled jobs, save/reload, unload/reload, cross-chunk buildings, road and river continuity, and lazy interiors.

## 9. Commands, actions, events and simulation

Do not conflate requests, processes, facts and animation.

| Concept | Definition |
| --- | --- |
| Query | Read-only request for facts, available interactions or state. |
| Command | Validated intention to modify World or orchestrate presentation. May be rejected. |
| Action | An executing, potentially long-running process with lifecycle, resources and outcome. |
| Event | Immutable record of a fact that has occurred, used to derive durable state. |
| State | Current authoritative domain state obtained from committed events and snapshots. |
| Presentation | Visual/audio realization of action phases, state and live cues. |

A command acceptance is not completion. Implement action states such as queued, running, completed, failed, cancelled/interrupted. Support sequential/parallel groups, explicit dependencies, barriers, actor/part reservations, cancellation, timeouts, failure policies and cleanup. Schedule against a World clock, not network arrival or browser rendering frequency. Define simulation ticks and presentation interpolation independently.

Example: SitOnChair validates actor and target seat, reserves it, obtains a path, emits ActionStarted, approaches and aligns the actor, runs the sit transition, then commits CharacterSeated and ActionCompleted. A chair removed during the action causes a legitimate failure or replanning, not an impossible animation. Persistent state updates occur through events; transient physics and pose samples need not flood the journal. Commit meaningful physical outcomes and required transforms.

A camera pan may be presentation-only; if a shot or cue must survive narrative replay, give it an explicit recorded timeline representation. Do not invent domain mutations for every cosmetic frame.

### 9.1 Live versus restore

In live execution, committed events and action-phase signals drive presentation (animation, particles, sounds, UI). During save restore, pure reducers reconstruct state without repeating historical side effects. Reconcile the renderer to restored state. A future cinematic playback/replay mode may intentionally schedule recorded cues; it is not equivalent to state recovery.

Events carry type/version, stable event ID, sequence, world/timeline ID, simulation time, causation/command/action IDs and payload. Reducers validate versions, are deterministic over their inputs and never make network requests or run physics. Avoid depending on cross-platform deterministic floating-point physics replay.

### 9.2 Director-controlled policy

Initially the director authorizes all narrative activity. Ambient NPC behaviors (tending a bar, idle motions, walking designated routes) may be launched by director-approved scene plans and constrained to their assigned roles. Do not let NPC planners independently kill characters, relocate story objects or advance the plot. Low-level pathfinding, collision, locomotion, IK and animations remain engine responsibilities.

Use an extensible command-source and actor-control policy: director, player, Studio and future autonomous AI. Director retains control by default. Player input in later gameplay can be delegated for a bounded actor/region/time; high-frequency input stays local and shares mechanics with cinematic actions. Remote commands do not bypass physical or permission checks.

## 10. Interactions, perception and cinematic presentation

### 10.1 Semantic parts are anchors

A generated object must expose meaningful labeled parts, such as a seat, backrest, handle, hinge, door, wheel, window, roof, facade or trigger. A part has a stable key, type, local coordinate system, geometry/region descriptor, relevant state and capabilities. It may expose a point, direction, surface, volume or contact frame. Do not introduce a separate parallel anchor entity for each part: anchoring is a use of the semantic part.

A chair seat supports sitting, its backrest may support grasping, a tabletop supports placement, a door handle supports gripping, and a river surface supports floating objects. Semantic parts can be nested and survive LOD changes, even if visually simplified. Do not require labels for every triangle or meaningless decorative scratch.

Provide placement/contact queries, occupancy, reachability, collision and compatible affordances. Design general interactions for grasping, moving, carrying, placing, sitting, leaning, looking, entering, opening, operating, driving and combat. Use appropriate interaction quality levels for decorative versus fully simulated objects while preserving gameplay intent.

### 10.2 Behaviors and physical state

A door is not just a method on a mesh. It has durable open fraction, lock state and semantic parts; opening is an action subject to collision, permissions and interruption. A vehicle has moving components and local frames; a weapon action can invoke animation, particles and audio, with actual effects represented by mechanics and events. Asset-specific behaviors attach through the SDK.

Integrate Babylon-supported physics and collision rather than writing a new general physics engine. Provide navigation, path planning across portals, dynamic obstacle handling, IK/contact alignment and interaction transitions. Test a baseline navigation solution against chunk streaming and moving frames. Favor simple colliders and navigation representations over full render meshes.

### 10.3 Perception

Implement observer-relative semantic perception: field of view, range, direction, line-of-sight occlusion, relevant lighting/visibility policy, visible parts and interaction candidates. Use spatial indexes and bounded ray tests rather than inspecting all triangles. Return stable IDs, descriptions and relevant properties in a token-efficient structured result for the director.

Distinguish what the director knows from what a character can perceive. Do not report the hidden contents of a closed chest as visible. Screenshots can supplement text when necessary but should not be mandatory for every query.

### 10.4 Characters, animation and cameras

Define a common skeleton/rig and retargeting contract, character body proportions, clothing attachment points, facial channels, locomotion, hand/foot IK, root motion, gaze, gesture and action synchronization. Support conventional GLB characters and animations immediately; procedural realistic characters and motions are major long-term assets, not a blocker for initial action infrastructure.

Use Babylon animation groups, skinning, morph targets and supported animation features as appropriate. Define clip/procedural motion providers, blend layers, masks, transition rules and semantic contact targets. Support dialogue gestures, facial expressions, two actors conversing in a moving car, and camera shots synchronized with actions. Camera orchestration should support cuts, tracking, framing, targets, transitions, occlusion avoidance and director-specified cinematic intent.

Destruction is deferred, but preserve stable part hierarchy, collider separation, durable damage state and optional fracture metadata. Later builders may supply pre-fractured pieces, break joints and appropriate debris effects.

## 11. Director protocol and player interaction

Use a versioned bidirectional RPC protocol over WebSocket initially (or an equivalent transport after a spike). Director server supplies commands and can issue queries; client returns accepted/rejected responses, asynchronous action/generation outcomes, relevant world events, available choices and perception results. Large generated meshes remain client-side; asset delivery is separate from RPC.

Specify command IDs, correlation/causation IDs, world/timeline identity, expected revision where needed, schema versions, idempotency keys, cancellation, progress and structured failures. Handle disconnect, reconnect, duplicate delivery, stale commands, ordering and bounded queues. Do not assume exactly-once delivery: deduplicate mutations by command identity and resume event subscriptions by sequence. Use authentication and per-command authority checks. Keep LLM API secrets on the server.

Expose discovery endpoints for semantic vocabulary, supported query/command schemas, rules, affordances and loaded or persistent entities. Treat LLM output as untrusted data. Validate schema, references, scope, permissions and resource budgets before executing. Return concise structured errors and alternatives so the director can adjust the story.

Illustrative operations (not finalized): World.Query, World.EnsureScene, World.Generate, World.GetEntity, World.GetPerception, Action.Start, Action.Cancel, Action.Wait, Camera.Execute, Player.OfferChoices, Save.Create, Save.Restore. A scene request references existing or desired entities and a narrative context, not a reset operation. Separate presentation commands from authoritative domain commands.

Use declarative JSON for director semantic requests/rules and typed TypeScript helpers for authored asset rules. The final command DSL, action graph syntax and JSON Schema generation strategy are open; avoid an unnecessary custom text parser now.

### 11.1 Player-facing evolution

V1 supports director-authored choice sets with stable choice IDs, validation against current state, submission and narrative continuation. Reject stale/duplicate choices and present an explicit waiting state. The director decides how the story proceeds, with actual effects executed via World commands.

Next add an inventory GUI using the same entity IDs and mechanics for pickup, use, transfer, equip and drop; a map and travel commands; then temporary player control in combat or exploration. Future keyboard/mouse/controller movement, attacks, evasions and vehicles use the local action/simulation interfaces, not ad hoc mutations. Director can grant and revoke control and receive the resulting events. Multiplayer later may relocate authority to a headless server using the same validated domain interfaces, but current clients are not trusted multiplayer authorities.

## 12. Persistence and save games

The Event Store is the durable source of truth for each timeline. Use append-only, versioned event batches with monotonic sequence numbers and atomic snapshot/checkpoint metadata. Store meaningful generation facts, entity creation, relationships, inventory transfers, action outcomes and physical state changes. Do not use diagnostic logs as events.

Use local browser storage initially: evaluate IndexedDB for transactional metadata/events and OPFS for larger immutable binary resources. Cross-store commits need an explicit recovery protocol (for example, write immutable blobs first, then atomically publish references in IndexedDB; garbage-collect unreferenced blobs). Handle quota errors, interrupted writes, unavailable historical packs, version migrations and corrupt saves. Provide export/import and request persistent storage where available; browser storage is not a guaranteed backup.

Each save slot contains or references:

- World/timeline ID, schema version, committed revision and event sequence.
- A consistent domain snapshot plus required event tail.
- Committed generation records: seed, resolved parameters, selected provider/version/hash, relevant plan/boundaries, generated semantic facts and stable IDs.
- Asset/vocabulary/rule/mechanic dependency manifest and any non-reproducible artifacts required for restoration.
- World clock, actor state, director narrative checkpoint and active scene/choice context.
- Integrity metadata and recovery information.

Never depend on the latest builder regenerating old geometry identically. Use pinned versions, deterministic generation contracts and stored artifacts when exact regeneration cannot be guaranteed. Record significant layout/physics results instead of relying on physics replay.

V1 saves at safe barriers: no unresolved domain transaction, in-flight non-restorable action or outstanding required physical transition. Coordinate director checkpoint with the committed client revision; reject or defer saves that cannot obtain a consistent checkpoint. Loading restores snapshot, replays reducers without live effects, rebuilds indexes, reloads compatible assets, reconstructs presentation and resumes the director from the matching checkpoint. Reconnect must not replay stale commands against the wrong timeline.

Loading an older slot creates a separate continuation rather than destroying the original history. Branch lineage can be stored as parent snapshot/event cursor; no general-purpose merge system required initially. Test browser restart and actual load, not just an in-memory round trip.

## 13. Rendering, concurrency and performance

### 13.1 Babylon.js and realistic presentation

Use Babylon.js as the rendering and animation foundation, including PBR and Node Material capabilities, glTF loading, shadows, environment lighting, instancing, supported physics, culling, LOD and profiling tools. Reuse built-in functionality wherever it meets requirements. Evaluate WebGL2 as a broad baseline and WebGPU where supported; define capability-based fallbacks. Establish a consistent art pipeline: units, color spaces, material channels, texture formats, exposure, lighting and scale. No promise that all mobile devices can render desktop-quality graphics.

### 13.2 Worker pool and scheduling

Use a bounded adaptive worker pool; each chunk is an independent job, not a permanently dedicated thread. A priority queue favors visible/nearby chunks, required scene assets and active interactions, then prefetch and distant LOD. Support cancellation, deadlines, backpressure, memory limits, stale revision rejection and worker restart.

Move CPU-intensive geometry, textures, terrain, rule/plan evaluation where beneficial, and navigation preprocessing to workers. Workers consume immutable input and return serializable proposals. They never directly commit World or share unsynchronized mutable state. Transfer ownership of large ArrayBuffers rather than copying; use SharedArrayBuffer only if deployment and isolation requirements are justified. Keep GPU materialization and input/render work on the appropriate owning thread; budget main-thread uploads per frame. Do not rely on OffscreenCanvas or a specific thread count being available on every target.

Use seeded random streams derived from stable world/feature/builder identities, not global Math.random or job execution order. Ensure results do not change merely because worker scheduling changes. Test numeric reproducibility and persist any authoritative output that cannot be reproduced reliably.

### 13.3 Runtime resource budgets

- Geometry LODs generated alongside or asynchronously from the same accepted recipe; semantic parts and physical identity remain stable. LOD quality is a rendering parameter, not permission to change object identity.
- HLOD or merged distant geometry, thin instances for repeated static meshes, batching, material/texture reuse and bounded caches.
- Frustum/spatial culling, limited dynamic shadows, adaptive resolution and quality tiers, compressed textures and efficient mesh formats when justified.
- Simplified colliders and navigation; activate detailed physics, animations and perception only within relevant simulation scopes.
- Explicit disposal of meshes, textures, materials, physics bodies, observers, event subscriptions and worker buffers. Enforce shared-resource reference counting.
- Separate visibility, generation, residency and simulation distances; hysteresis and prefetch to reduce thrashing.

Benchmark real mobile devices early. Proposed initial acceptance target for a reference low-tier device is sustained 30 FPS in the tavern vertical slice at a documented quality/resolution, with no unbounded memory growth during repeated chunk streaming. Device selection, frame-time, memory, draw-call, polygon, texture and generation latency budgets must be measured and approved rather than guessed. Report median and tail latency, frame stalls and thermal degradation. Asset authors receive explicit quality budgets and a way to profile their providers.

## 14. Scenurgy Studio

Ship Studio as a separate entry point or dynamically loaded bundle. The normal player does not download its editor, inspectors or test UI. Studio must exercise the same runtime, SDK and protocol as the game, not implement a parallel world.

Required tools: catalog browser with provider and package versions; schema-driven parameter and requirement forms; seeded preview of procedural/conventional assets; multi-angle capture; material/LOD/collider/semantic-part overlays; rule trace and candidate rejection inspector; free-flight world viewer; semantic field painting and graph visualization; chunk/worker/reservation visualization; manual JSON RPC console; action/camera/animation tests; entity and inventory inspectors; event timeline, save/load and replay inspection; telemetry links and resource statistics.

Support exporting a reproducible fixture containing request, seed, catalog hashes, configuration and screenshots. Builder authors can use the standalone harness without launching a complete world or director server. Restrict development-only mutation and diagnostics controls in production.

## 15. Engineering standards

**These are mandatory project policies, not optional cleanup tasks. Mirror them in root AGENTS.md and apply them to engine code and all maintained asset packs.**

### 15.1 TypeScript and modularity

Enable strict TypeScript checking, including strict null handling, noUncheckedIndexedAccess and exactOptionalPropertyTypes where practical. Prefer explicit domain types, discriminated unions, readonly boundaries, exhaustive handling, branded IDs and runtime validation of external data. No unexplained any, unsafe casts, non-null assertions or suppression directives. Distinguish domain failures from programming errors.

Keep modules cohesive; avoid giant files, giant classes, broad barrels causing hidden cycles and arbitrary layers with no responsibility. Separate algorithms, contracts, adapters and orchestration. Prefer composable reusable mechanisms over special-case if/else branches added to make a single fixture pass. Implement feature-specific content in asset packs. Dependency direction, compatibility and ownership must be clear.

### 15.2 Meaningful documentation — critical

Write English TSDoc for classes, interfaces, fields, methods and functions (including internal helpers where meaningful), documenting **every parameter** and return contract, units, ranges, nullability, side effects, failures and ownership as applicable. Explain why a type or operation exists and what invariant it protects.

For complex algorithms, document the rationale, mathematics, coordinate conventions, edge cases and non-obvious branches. Explain the purpose of each meaningful if/else branch, particularly fallback, rejection, boundary, concurrency and recovery paths. Comments must answer WHY this is here, not merely restate WHAT the code says. Keep comments synchronized with behavior; avoid noise on self-evident syntax. Record consequential architectural choices in ADRs.

### 15.3 Definition of done

Each change must include appropriate tests, strict type-checking, consistent docs/comments, structured diagnostic instrumentation, input/error handling and resource cleanup. Changes to generation or rendering include reproducible visual evidence where applicable. Changes to schemas include compatibility/migration tests. Performance-sensitive changes include measurement. Do not claim tests were run when they were not. Document known limitations and failures. CI enforces type-check, lint, unit/integration and applicable browser tests; no permanent regressions hidden by updating baselines blindly.

## 16. Testing and visual validation

Design testing infrastructure from phase zero. Prefer fast unit tests for pure code, integration tests for real subsystem interactions and Playwright for browser end-to-end and visual regression. Select a TypeScript unit runner during setup; keep the public harness independent of specific runner details.

| Test layer | Examples |
| --- | --- |
| Unit | Constraint intersection, rule precedence, type inheritance, event reducers, seeded randomness, transforms, boundary keys. |
| Property-based | Random valid parameter assignments, malformed input rejection, invariants, stable IDs, no NaN, repeatability. |
| Integration | Asset registration and child resolution, cross-worker planning, transactions, duplicate RPC commands, persistence/migrations, action lifecycle. |
| Browser E2E | Generate a scene, navigate, interact, choose dialogue, save/reload, stream and inspect. |
| Visual | Seeded asset/model views, terrain seams, interiors, poses, animation keyframes, material and lighting regressions. |
| Performance / resilience | Worker cancellation/hangs, stale results, repeated unload/reload, resource leaks, quota failure, mobile frame-time and memory. |

### 16.1 Builder visual harness

Every provider should have deterministic fixtures, minimum/maximum parameter cases, representative styles, infeasible requirements and randomized samples. A preview harness generates models with fixed seed, camera, resolution, lighting and time; capture front/side/back/three-quarter views, optional wireframe/LOD/collider/part overlays and animation phase samples.

Use Playwright screenshot assertions for regression in a controlled browser/GPU environment. Pin rendering configuration and wait for an explicit scene-ready signal (assets, shaders, animations and frames settled). Use tolerances where justified; compare platform-specific baselines only when necessary. Headless software-rendered results may differ from real hardware; maintain separate hardware validation for performance and quality.

Publish screenshot contact sheets, configuration, geometry metrics and test reports as CI artifacts. Agents must inspect actual model screenshots, correct defects and rerun relevant tests. Visual snapshots alone do not prove beauty or semantic correctness: check geometry validity, normals, topology as appropriate, semantic parts, contact frames, colliders, bounds, intersections, budgets and actual interaction capabilities.

## 17. Observability

**OpenTelemetry is a mandatory foundational dependency.** Diagnostic visibility must be designed into the public SDK, runtime and every major subsystem, not added after bugs become difficult to reproduce.

Proposed pipeline: browser client and director server → controlled OTLP endpoint / OpenTelemetry Collector → Tempo (traces), Loki (logs), Prometheus/Mimir or equivalent (metrics) → Grafana. Validate browser SDK/exporter capabilities during setup; use a small typed telemetry facade to isolate SDK details. Provide a local development stack and documented startup/configuration.

Propagate trace context through RPC, asynchronous actions, task queues and worker messages. Connect fan-out tasks and retries with correct parent relationships or span links. Correlate logs with trace/span IDs, world/timeline, revision, request/command/action, chunk, entity, pack/version and seed where relevant. Avoid sensitive player data and unbounded metric-label cardinality.

Required instrumentation includes:

- Command acceptance, validation, dispatch, outcome, retries and rejection reasons.
- Semantic queries, applicable/suppressed rules, rule expansion, candidate filtering, score breakdown, solver iterations/summaries, conflicts, fallback and search budget exhaustion.
- Regional planning, chunk dependencies, job queue wait, worker execution, buffer sizes, stale revisions, cancellation, validation and commit.
- Asset download/cache/load, compatibility, geometry/material/LOD generation, resource upload and disposal.
- Action transitions, reservations, paths, IK/animation coordination, perception queries, camera sequences and interruption.
- Event append/replay, snapshot/checkpoint, save/load, migration, recovery and storage failures.
- Frame times, draw calls, resource counts, memory estimates, queue depths, cache hit rate, error rates and latency distributions.

Use meaningful spans around important operations and abundant structured DEBUG/TRACE logs, especially decisions and non-obvious branches. Include outcome and duration; close spans in success, failure and cancellation paths. Provide TRACE-rich Studio/development modes and configurable filtering, batching, sampling and rate limits for ordinary clients. Avoid per-vertex/per-frame span explosions and excessive string formatting when disabled. Instrumentation must not change simulation results or block the game on exporter failure.

Keep diagnostic logs separate from durable domain events. Build dashboards for generation latency, candidate/solver failures, chunk streaming, worker utilization, actions and rendering performance. Provide a reproducible workflow from a director request ID to its complete generation/action trace.

## 18. Implementation roadmap

The sequence is dependency-driven, not a calendar estimate. Each milestone must produce working behavior and tests, not only scaffolding. Build thin vertical slices early and refine interfaces with real consumers.

### M0 — Foundation and engineering infrastructure

- [ ] Initialize TypeScript workspace, strict compiler configuration, lint, formatter, CI, unit/integration and Playwright scaffolding.
- [ ] Establish AGENTS.md, architecture docs, ADR process and package boundary checks.
- [ ] Create a minimal browser client and Babylon adapter; confirm basic PBR rendering and automated screenshot capture.
- [ ] Establish OpenTelemetry facade, local Collector/Grafana stack, test traces and cross-worker propagation.
- [ ] Define stable IDs, validation approach, deterministic seed utilities and common result/error types.

**Exit:** CI passes; a minimal scene renders and is captured reproducibly; one request can be traced into a worker and back.

### M1 — World core, semantics and event pipeline

- [ ] Implement typed World state, entity IDs, component/relation store, revisions, atomic event append and pure reducers.
- [ ] Prototype RDF store, namespaced vocabulary, inheritance, shape validation and revision-consistent projection.
- [ ] Implement typed requirement AST, ranges/enums/capabilities, hard/soft policy and canonical JSON serialization.
- [ ] Implement TypeScript rule wrappers, scoped rule resolution, overrides, bounded expansion and provenance.
- [ ] Add queries for existing instances, relations and capabilities; tests for unknown versus absent.

**Exit:** a tavern rule derives seating obligations, a local orientation override changes only its scoped rule, conflicts return diagnostics, and event replay rebuilds the same semantic facts.

### M2 — Asset SDK and semantic generation

- [ ] Define package manifest, public SDK, provider metadata, parameter schemas, asset descriptors and mechanic extension contracts.
- [ ] Build independent asset-pack template, local/remote trusted package loading, version pinning and registry.
- [ ] Implement candidate resolution, parameter solving, seeded ranking, composition and validation.
- [ ] Build standalone preview harness and simple chair/table/door/tool providers; include at least two different providers satisfying one capability.
- [ ] Implement worker-safe descriptor transport and Babylon materialization.

**Exit:** adding a new compatible provider changes the candidate catalog without changing core or cave/layout code; hard constraint violations never become committed assets; previews and trace reports are available.

### M3 — Persistent spatial world and streaming

- [ ] Implement local reference frames, spatial indexes, chunk lifecycle, shared ownership and regional plan records.
- [ ] Implement semantic field schema, sparse layers, spatial graph and constraints; initial region planner as a pack.
- [ ] Implement bounded worker scheduling, revision validation, reservations and atomic generation commitment.
- [ ] Add a simple forest/clearing, terrain, road/river boundary continuity, building placement, cross-chunk entity and lazy interior generation.
- [ ] Implement IndexedDB journal/snapshots, package manifest retention, safe-point save slots and reload/export/import.

**Exit:** neighboring chunks generated in different orders preserve borders; new requirements can extend uncommitted regions; saved and reloaded worlds retain committed structures and IDs.

### M4 — Interactive simulation and semantic parts

- [ ] Implement action lifecycle, scheduler, reservations, cancellation, actor control and simulation clock.
- [ ] Implement semantic part queries, placement, door behavior, navigation and simple physics.
- [ ] Add GLB-based rigged characters, locomotion, gaze, sitting, gripping and pickup/drop.
- [ ] Implement inventory state and an extension-pack mechanic proving the public mechanics API.
- [ ] Add director-authorized ambient NPC actions and structured perception queries.

**Exit:** a hero walks to a tavern, opens a door, sits and picks up an object through general mechanics; interruption and save barriers behave correctly.

### M5 — Cinematic runtime, protocol and player choices

- [ ] Implement action groups, synchronized gestures, dialogue presentation, cameras and shot transitions.
- [ ] Establish bidirectional RPC, schema discovery, validation, idempotency, cancellation and reconnect.
- [ ] Add scene requests, structured feasibility feedback, director observation and narrative checkpoints.
- [ ] Add player choices and continuation with stale/duplicate validation.
- [ ] Integrate a scripted director fixture before connecting an actual LLM; then test live director orchestration.

**Exit:** complete the reference tavern scenario below through the same protocol, including a choice, a failed/adjusted request, event traces and safe save/reload.

### M6 — Studio, quality and content expansion

Studio starts as a small harness in M0/M2 and grows continuously; this milestone completes the integrated editor/diagnostic workflows.

- [ ] Add full Studio inspectors, requirement/rule editor, semantic field tools, free-flight, command console and exportable fixtures.
- [ ] Implement LOD/HLOD, resource budgets, instancing, adaptive quality and real-device benchmarks.
- [ ] Expand asset packs with varied biomes, caves/dungeons, towns/cities, fantasy and science-fiction content.
- [ ] Add modular ships, moving interior reference-frame tests, richer animation and procedural character experiments.
- [ ] Establish visual quality and performance gates for published packs.

**Exit:** content authors can independently develop, inspect, test and publish packs; agreed mobile performance targets are demonstrated on named devices.

### M7 — Future gameplay and platform evolution

- [ ] Inventory GUI, map, travel, bounded direct player control, combat, vehicles and broader interactions.
- [ ] Richer procedural characters, clothing, faces, retargeting and motion generation.
- [ ] Optional autonomous NPC policy, simulation LOD and offscreen progression.
- [ ] Destruction, damage and fracture providers.
- [ ] Hardened community code sandbox and package ecosystem.
- [ ] Headless server simulation, authority migration, replicated event/state protocols and multiplayer.

These are architectural commitments or future capabilities, not v1 release blockers. Revisit priorities after the first cinematic product is proven.

## 19. End-to-end reference scenario

Use a forest tavern and a distant city as the canonical acceptance fixture. It must exercise general mechanisms rather than special-purpose tavern code in the engine.

1. Director requests a forest region, a tavern beside a trail, a city west of it with a required destination building, a hero and a particular NPC with suitable clothing.
2. World queries existing compatible facts. Semantic rules derive building functions, staff, furniture and item requirements; a regional planner creates fields, paths and reservations. Unspecified details remain free.
3. Resolver chooses appropriate asset providers based on era, capabilities and constraints. A local chair style/orientation override proves context and rule scoping. Layout solver satisfies physical fit and relations.
4. Parallel workers generate only the necessary chunks and assets; World validates and commits accepted facts. The city may initially be a committed coarse plan with unresolved details; later generation must honor its location and connections.
5. Hero approaches the tavern along a path. The director receives semantic perception, then orders entry. The hero opens the door and navigates inside. NPCs perform authorized ambient actions.
6. Hero approaches bartender, sits, talks and receives player choices. Selection is sent to the director; the resulting order creates or transfers an existing drink through ordinary mechanics. Hero may take or use it.
7. Camera runtime frames the approach and conversation with synchronized animation, using semantic actor/part targets.
8. A deliberately impossible hard request is rejected with reasons, and a feasible revised request succeeds without violating previous facts.
9. At a safe barrier, create a save. Restart browser, reload the slot, verify stable IDs, inventory, seat/door state, generated geometry/recipes, director context and event cursor. No historical sound or animation is replayed during restore.
10. Continue toward the city. Generate new chunks under updated requirements while maintaining previously committed borders and route topology. Verify unload/reload does not reset the tavern.

Acceptance evidence: scripted reproducible request sequence, unit/integration/browser test results, screenshots and visual overlays, trace links, generation decision reports, event/state comparison across save restore, and mobile performance measurements when the corresponding gate is reached.

## 20. Risks, open decisions and deferred work

| Risk | Mitigation / required spike |
| --- | --- |
| Semantic model becomes a universal solver with uncontrolled complexity | Small typed AST; bounded rule phases; provenance; compare RDF libraries and inference subsets; separate parameter and geometric solvers. |
| Rule overrides and unknown facts become ambiguous | Explicit scope/precedence, completeness markers and conflict tests; no implicit hard-constraint relaxation. |
| Parallel generation breaks continuity or duplicates entities | Canonical boundary records, reservations, revision tokens, one commit coordinator, deterministic identities. |
| Save compatibility breaks when packs evolve | Version/hash pinning, historical availability, migrations and deterministic recipes or stored artifacts. |
| Action/animation composition becomes bespoke | General action scheduler, semantic contact frames, shared mechanics, interrupted-action tests. |
| Realistic procedural humans and complex motions are too costly | Standard rig and GLB first; isolated procedural character/motion research. |
| Mobile CPU/GPU/thermal limits | Real-device benchmarks, worker budgets, adaptive quality, LOD, bounded residency and resource disposal. |
| Arbitrary remote asset code compromises client | Trusted packs first; sandbox and permission design before community execution. |
| Telemetry overhead or data leakage | Configurable high-detail modes, sampling, batching, redaction, bounded metrics and exporter failure isolation. |
| LLM emits infeasible or duplicate commands | Strict schemas, capability discovery, revision checks, idempotency and structured feedback. |

### 20.1 Decisions to make before freezing the corresponding APIs

- Exact RDF storage/query implementation, supported entailment subset and SHACL strategy; measure against representative graph sizes.
- Canonical rule AST, variable binding and cardinality semantics, override precedence edge cases, constraint expressions and director-facing JSON Schema; determine whether a separate named template type ever becomes necessary.
- Asset SDK descriptors for geometry, advanced Babylon materials, animations, custom mechanic registration and compatibility; avoid freezing without multiple providers.
- Spatial field resolution/units, regional planning algorithm, terrain/cave representation, cross-frame navigation and boundary commitment protocol.
- Action scheduling time model, animation synchronization, physical state checkpoint policy and exact safe-save barriers.
- Persistence journal/snapshot storage, atomic recovery, historical package retention and director checkpoint protocol.
- Concrete browser/device support matrix, graphics fallbacks, resource/performance budgets and CI visual environment.
- RPC wire schema, transport, authentication, resume strategy and director command/action DSL.
- Trusted package distribution and eventual security model for untrusted extensions.

Use small ADRs to record alternatives, experiments, chosen policy and consequences. The owner-approved constraints in section 2 take precedence over a proposed implementation detail elsewhere. Keep this plan updated as decisions and vertical slices become real; it is not evidence that any implementation exists.

---

**First release principle:** prove that a believable, persistent and interactive world can be directed through generic semantic requirements and reusable mechanics. Expand content breadth only after the engine contracts work end to end.
