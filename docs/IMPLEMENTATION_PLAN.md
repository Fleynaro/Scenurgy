# Scenurgy — Engine Architecture & Implementation Plan

> **Version:** 0.7 — Stage 1 generation, publication and recovery contracts
>
> **Status:** Design with approved F03–F06, F10–F11 and N01–N08 corrections; not a specification of an existing implementation  
> **Technology:** TypeScript, Babylon.js, browser-first thick client  
> **Scope:** Single-player, director-driven interactive cinematics first; general gameplay later.

**Generation transparency.** [Rule explorer and generation report](../apps/client/player/inspector/README.md) expose the installed programs, request-local rules, admitted requirements, accepted effects and measured entity bindings for the current player hosts.

**Project-wide issue tracking:** [PROJECT_ISSUES.md](PROJECT_ISSUES.md) is the central register for all known problems, statuses, accepted/proposed fixes and verification evidence. Maintain it whenever a new problem is found or a resolution changes; detailed architecture and test specifications remain in their respective documents.

**First implementation deliverable.** Run the [pre-T05 contract checks](STAGE_1_WORLD_GENERATOR_PLAN.md#before-integrating-the-first-builders) before connecting the first builders. The [Stage 1 World Generator Plan](STAGE_1_WORLD_GENERATOR_PLAN.md) takes a director request from discovery and semantic resolution through real terrain, cities, authored objects, furnished interiors and underground levels to parallel chunk preparation, durable publication and a streamed Babylon view. Follow the [task dependencies](STAGE_1_WORLD_GENERATOR_PLAN.md#9-implementation-order) for M0–M3. The [joined window fixture](STAGE_1_WORLD_GENERATOR_PLAN.md#cross-system-window-fixture) checks that materials, optical observations, damage, collision and LOD agree across a save. The [pack-installation test](STAGE_1_WORLD_GENERATOR_PLAN.md#independent-pack-installation-test) exercises extensibility through the public SDK. [ADR 0002](adr/0002-setting-content-and-first-generator.md) records the content requirement and roadmap change.

**Player GUI and Scenurgy Studio.** The [Procedural GUI Plan](GUI_PLAN.md) defines the texture-free vector UI asset category, setting-aware player themes, separate neutral Studio, Babylon model/character previews, responsive UX and release gates UI01–UI10. Build the complete reusable GUI foundation and all real generator-facing screens in M0–M3 (UI01–UI07); integrate live character/inventory and cinematic/gameplay surfaces only when their domain mechanics exist.

**Automated testing and agent visual feedback.** The [Testing Plan](TESTING_PLAN.md) defines shared Vitest/Playwright infrastructure, independent geometry and semantic oracles, deterministic provider matrices, four-sided visual feedback, controlled baseline review, coverage and CI gates. Implement it from M0 and extend with each provider and subsystem; Stage 1 Q01–Q05 supplement G01–G24.

**Materials and appearance.** The [Materials and Surface Appearance Plan](MATERIALS_PLAN.md) defines reusable material/texture providers, per-part surface slots, physical substance versus finish, coordinated design sets and director exceptions, native Babylon PBR/node graphs, durable appearance edits and mobile budgets. Stage 1 implements MAT01–MAT08 through the existing G18/G24 and provider gates.

**Visual output reference gallery.** Review [docs/images](images/README.md) before implementing or accepting generated content. It collects annotated internet references for terrain, settlements, interiors, underground geometry, PBR materials, semantic parts, style variation and later-stage extensions. Use it to judge believable final 3D output, not debug geometry; Stage 1 executable and visual gates remain authoritative.

[Rule and specialist refactor](GOAL_DRIVEN_MIGRATION.md#rule-and-specialist-refactor--2026-12-12) maps the eleven implementation decisions to source, production paths, checks and remaining installation limits.

## 0. Fundamental architectural requirement — universality, flexibility and simplicity

**Fundamental director freedom requirement (MANDATORY): The director may specify any characteristics of the future world at any level of abstraction, from global distributions to precise details of individual objects. Everything left unspecified is chosen autonomously by the engine within the given context, rules and constraints.**

The director may combine coarse intent with sparse exact pins, named exceptions, bounded counts, ranges, densities, distributions, relationships, and scoped rules at any depth. No mandatory world hierarchy or pre-enumerated list of ordinary objects, coordinates, or connections may be imposed on the director. Unknown or omitted is not zero, prohibition, or a demand to fill every gap: exactly two isolated houses in a field must remain two, while a dense residential region may need the engine to choose many houses. Explicit hard constraints and committed facts are preserved; replaceable defaults and preferences guide only free choices. Accept open-ended intent through extensible vocabulary; report unsupported requirements, contradictions, and exhausted budgets honestly. This is a requirement on expressiveness and autonomous completion, not a promise of unlimited content or computation.

**Autonomous completion is a core release requirement, not a future convenience.** The engine must decide composition, multiplicity, parameters and placement when they are not authored, using reusable scoped rules and bounded joint solving. A city, room, forest or vehicle interior may be described from coarse context down to an exact part, with any intermediate level omitted. A generator that merely positions roles already enumerated by the director (or its translator) does not satisfy this requirement. Goals are outstanding constraints in the same provisional state; no new semantic entity or second rule engine is needed. See [Stage 1](STAGE_1_WORLD_GENERATOR_PLAN.md#1-release-contract) and [GD acceptance](GOAL_DRIVEN_GENERATION_PLAN.md#acceptance-gates).

**Scenurgy MUST strive for the simplest sufficiently universal, flexible and extensible architecture capable of directing films of arbitrary narrative and cinematic complexity.** This is a governing design requirement for the entire engine, particularly the semantic layer, and must guide every subsequent architectural decision and implementation phase.

- **Universality:** Prefer reusable algorithms, composable primitives and common contracts over hard-coded solutions for particular scenes, genres, entities or mechanics. The director must be able to combine existing building blocks in novel ways without requiring a dedicated engine feature for every scenario.
- **Flexibility:** The semantic layer must support extensible concepts, relationships, capabilities, rules and constraints without imposing a closed vocabulary or rigid domain-specific hierarchies. Contextual defaults and generation policies should be overridable through explicit, well-defined mechanisms, while preserving world consistency.
- **Simplicity:** Choose the least complicated mechanism that satisfies the required expressiveness. Avoid speculative abstractions, redundant subsystems, unnecessary layers and special-case logic. Introduce additional complexity only when a concrete requirement demonstrates that simpler mechanisms are insufficient.
- **Extensible behavior:** New objects, builders, mechanics, actions, interactions, animations, semantic rules and presentation capabilities must be straightforward to implement, register, discover and compose through stable extension contracts. Adding a new capability should normally require only a new or updated extension, not modifications throughout the engine, the semantic resolver or the director protocol.
- **Unlimited architectural ambition:** The engine must not impose an arbitrary ceiling on the complexity of stories it can represent and execute. A quiet conversation, a fight aboard a moving train, a space battle or a sequence spanning multiple worlds should use the same fundamental mechanisms wherever possible. Initial implementation coverage may be limited, but these limitations must not become permanent architectural restrictions.
- **Missing functionality is an extension problem:** If a requested scene requires a capability that does not exist, the system should identify the missing capability explicitly and provide a clear path to implementing and integrating it. It must neither pretend unsupported behavior is executable nor require a redesign of unrelated subsystems.

Scenurgy should behave like a highly flexible LEGO construction system: a small, coherent foundation supporting an open-ended collection of interoperable pieces. Complexity should emerge primarily from the composition of those pieces, not from an increasingly complicated core.

Universality does not mean bypassing physical feasibility, committed world facts, execution validation, package trust boundaries or resource budgets. These are necessary correctness constraints, not arbitrary restrictions on creative expression. A missing implementation must be distinguished from an invalid request or a genuine architectural limitation.

**Architecture review criterion:** For every proposed mechanism, ask whether it can be simplified, generalized or composed from existing mechanisms; whether it introduces an unnecessary restriction; and whether a future content or behavior extension can be integrated without changing the core. A design that unnecessarily prevents an otherwise valid cinematic scenario must be reconsidered rather than accepted as a permanent limitation.

### Mandatory goal-driven generation philosophy

**Scenurgy MUST generate by satisfying declarative goals, not by recognizing and executing predefined scene recipes. Generalize from capabilities, shared relations and reusable constraints before introducing a concrete case. This is a governing requirement, not an optional optimization.** The engine should achieve an open-ended range of expressible requests with a small composable kernel. A hundred combinations of existing capabilities must not require a hundred handlers, rules, entity classes or builders. The director may still explicitly demand any registered concrete type, individual, count, style or relationship; abstraction never authorizes weakening that request.

- Knowledge answers what is true, normally true, required or possible; a goal is an unsatisfied typed constraint/obligation; a provider offers a way to satisfy it under stated prerequisites; search chooses and verifies a combination. Prefer functional requirements over arbitrary implementation choices when the choice is unspecified. A request to connect banks does not prescribe a bridge; an explicit bridge request does.
- Rules derive reusable requirements, including bounded existential roles, from abstract interfaces and scoped context. Outputs become inputs of other rules. Use composition of traits/capabilities rather than a taxonomy or rule for every combination of era, venue, object and material. A staffed drink-service venue may need a service worker; a worker performing service may need a compatible workstation; seated work may need a reachable work surface. A tavern, canteen or ship lounge can reuse the same knowledge. Context, occupancy, operating state and creation authority determine applicability.
- The semantic solver, not a scene builder, owns the decision about what must exist, which existing entities may satisfy goals, whether new entities are authorized, alternatives, defaults, binding and backtracking. The same canonical IR, catalog and public generation pipeline must work for novel compositions. No second goal DSL, planner service, authoritative graph or LLM replacing deterministic feasibility checks: goals refine the existing Entity/Constraint/Rule model.
- Geometry/spatial specialists own *how* to realize a bounded goal (shape, layout, topology, materials, contacts, support, etc.) and report actual evidence, alternative candidates, prerequisites or sound rejection. They must not parse a director's full request or infer unrelated scene contents. A genuinely different geometric algorithm is legitimate specialization; a wrapper selecting a whole scene by role count, preset name or hardcoded composition is not a general generation mechanism.
- Prefer existing compatible providers/objects, then authorized creation and alternative configurations. Feed specialist results back into the same provisional search, preserving exact authored constraints. Keep scope, work, recursion, candidate enumeration, memory, provenance and deterministic scheduling bounded. No promise of satisfying inconsistent, unsupported or computationally intractable requests.
- Follow the normative [goal-driven resolution contract](GOAL_DRIVEN_GENERATION_PLAN.md) and its GD01–GD06 production acceptance gates. Existing F03–F06/F10–F11, security, physical verification and mobile gates remain mandatory.

### Mandatory anti-specialization review — how to detect architectural drift

Use the neural-network overfitting analogy during design review. A generator can memorize stories through content tables and fixed layouts even when it has no learned weights. For each capability identify an invariant, record [independent recombinations](tests/GENERATION_GENERALIZATION.md), and measure the outcome after changing identities, location, scale, style and adjacent requirements. Keep the challenge corpus outside production dependencies.

**Before writing code and before declaring a task done, every implementing agent MUST perform this review. A failed review blocks completion, even if the original preset and all existing tests pass.** Apply it to semantic rules, catalog entries, providers, orchestration, runtime mechanics and integration wiring.

| Ask yourself | Warning sign / required response |
| --- | --- |
| What if the number, order, nesting, era, scope or names of objects change? | Exact scene-wide role counts, names, bounds, enum combinations or required fixed topologies in common generation code: replace with typed matches, cardinality, scopes and composable requests. Intrinsic local algorithm bounds are allowed and must be documented. |
| What if another object provides the same capability? | Exact concrete-type checks or a switch on furniture/venue names: match the minimal semantic interface and actual provider contract unless the director explicitly pinned a type. |
| What if a new pack implements the same capability tomorrow? | Editing core switches, request parsers, per-scene coordinators or existing rules to register a compatible provider: use the stable registry and data declarations. Trusted installation/pinning is allowed. |
| What if only a goal is specified, not its implementation? | Forcing the caller or LLM to enumerate all children, coordinates, provider IDs or implementation steps: derive missing obligations and discover alternatives in the solver. |
| What if a specialist fails or returns new constraints? | Checking semantics only after building a single predetermined scene: return feedback to search; never turn unknown into false or silently ignore a clause. |
| Could one rule cover these ten cases? Could two existing rules compose instead of a new one? | Duplicate predicates, rules, classes, handlers or cartesian products differing only in names/style/context: extract the smallest reusable mechanism, not a new umbrella abstraction without a demonstrated contract. |
| Are the tests proving generality or only memorizing examples? | Fixture-specific branches, mocked end-to-end planners, golden screenshots without semantic evidence: add substitution, cardinality, composition and independent extension tests on production paths. |
| Is the proposed abstraction actually simpler? | Generic mega-builder, empty interface hierarchy, unbounded reasoning, or speculative framework: choose the smallest adequate reusable contract and measure work. |

For every relevant change, record in the review/PR or reproducible test report: the general problem, reused abstractions, at least two materially different applications and a counterexample, what changes when a compatible provider is added, new core branches/rules and why unavoidable, remaining limitations and actual test evidence. Include a short **"What if?"** self-review even when no new abstraction was needed. Reviewers must reject unsupported claims of generality and require fixes to the common path rather than one-off fixture patches. See [GD01–GD06](GOAL_DRIVEN_GENERATION_PLAN.md#acceptance-gates) for executable discriminators. Bounded vertical slices and explicit compatibility adapters are valid during migration only when isolated, labeled with unsupported scope and a removal/integration gate; they do not count as universal release support. Do not blanket-ban legitimate domain knowledge or mathematical specialization.

### Fundamental requirement — performance and responsiveness on weak devices

**Scenurgy MUST be performant and responsive, including on modest smartphones. Smooth gameplay is a release requirement, not a polish milestone.** JavaScript/TypeScript, garbage collection, browser main-thread contention, GPU/driver limits, memory pressure and thermal throttling are first-class design constraints. A scene that looks excellent but repeatedly freezes during ordinary traversal, generation, perception or destruction is not acceptable.

Protect input, camera, simulation and presentation deadlines. Keep work proportional to the active scope rather than total World size, bound memory and work in flight, and perform expensive computation asynchronously outside the render thread. Budget unavoidable main-thread and GPU work, not just worker execution. Prefer simple algorithms, spatial indexes, batching, shared immutable resources, compact data and measured optimization over speculative thread architectures. Start mobile profiling in M0 and enforce the [Stage 1 performance gate G24](STAGE_1_WORLD_GENERATOR_PLAN.md#mobile-performance-contract-mandatory) at M3; every later milestone must preserve it.

Quality may adapt within explicitly allowed visual/fidelity limits. Never improve FPS by violating physical support, optical coverage, committed facts, required behavior or a director's hard constraints. If a requested scope cannot fit the actual device budget, provide a bounded, responsive readiness/failure path rather than freezing or inventing success. No absolute FPS guarantee for arbitrary scenes/devices is possible; define and publish supported device tiers, workload and measured acceptance thresholds (§13).

### Fundamental requirement — comprehensive English documentation and explainable code

**Documentation is a fundamental engineering requirement and a release gate, equal to correctness, extensibility and performance.** The project must remain understandable to a new human or coding agent without reverse-engineering its own implementation.

- Every maintained repository directory and subdirectory, including workspace roots, modules, asset packs, individual builder folders, shared helpers, tests, tools and documentation folders, must contain a substantive English `README.md`. Create it with the directory, not in a later cleanup. Generated output, dependency/vendor caches, VCS internals and other non-maintained directories are excluded; document their purpose and regeneration in the owning README. The repository root README is the entry point; each parent README links to its relevant child READMEs, and each child links back to its parent and governing contracts.
- A module README explains purpose and non-goals, responsibility/ownership, entry points and public contracts, dependencies and callers, data/control flow, algorithms and rationale, invariants and assumptions, inputs/outputs and failure cases, resource/thread/worker lifecycle where applicable, examples, tests/reproduction and known limitations. Use relative links to source, schemas, tests, neighboring modules, relevant plans and ADRs. Mark planned versus implemented behavior honestly. Avoid duplicated stale specifications; link to authoritative contracts.
- Every concrete builder implementation is a focused, named TypeScript class in its own documented folder, implementing the applicable SDK interface(s), exposed by the existing registry/manifest. A provider may expose several cohesive operations; alternative algorithms may have different classes, not one class per style or tiny helper. Prefer composition and pure math helpers; do not invent a mandatory base-class hierarchy or store mutable World/job state in singleton instances. Instantiate through trusted pack exports on the appropriate side of the worker boundary; wire descriptors are data, not serialized class instances. Document constructor dependencies and lifecycle.
- Each builder README additionally describes supported semantic types/capabilities and parameter schema (meaning, units, ranges, defaults, combinations and constraints), styles and variation/seed policy, mathematical construction and coordinate frames, stages and pseudocode/diagrams where useful, solver/placement constraints, numerical tolerances and degeneracies, complexity and budgets, composition/dependency ports, actual geometry/semantic parts, material slots, collision/optical/support/fracture/LOD contracts where applicable, failure behavior, fixtures/canonical views, visual evidence links and exact commands to reproduce. Describe unsupported features explicitly.
- Write abundant, meaningful English TSDoc and inline comments throughout the codebase, particularly geometric and mathematical solvers. Document every parameter, return contract, class, field and method; explain why each non-obvious computation, branch, tolerance, equation, coordinate conversion, workaround, fallback or ordering constraint exists, what invariant it protects, and why alternatives are unsuitable when relevant. Use derivations or references for complex math. Comment density follows algorithm complexity, not a numeric quota: never pad with syntax restatements or misleading boilerplate. Keep explanations next to the code and update them with behavior.
- In every change, review affected README files, cross-links, comments and examples. CI must check maintained-directory README presence and local documentation links (including code/README references where statically resolvable), and review must assess actual substance and accuracy; a blank/template README or comment count is not compliance. Missing or misleading documentation blocks completion. Document exceptions narrowly in the owning README and require review.

See [§15.2](#152-meaningful-documentation--critical), [AGENTS.md](../AGENTS.md) and [Stage 1 documentation gate](STAGE_1_WORLD_GENERATOR_PLAN.md#mandatory-builder-classes-and-documentation).

## Table of contents

0. [Fundamental architectural requirement — universality, flexibility and simplicity](#0-fundamental-architectural-requirement--universality-flexibility-and-simplicity)
1. [Vision and scope](#1-vision-and-scope)
2. [Architectural decisions and invariants](#2-architectural-decisions-and-invariants)
3. [System architecture and repository layout](#3-system-architecture-and-repository-layout)
4. [World model and spatial identity](#4-world-model-and-spatial-identity) — [detailed entity/ECS plan](WORLD_ENTITY_ECS_PLAN.md)
5. [Semantic layer: rules and constraint resolution](#5-semantic-layer-rules-and-constraint-resolution) — [baseline semantic vocabulary, rules and builder parameters](SEMANTIC_CATALOG_PLAN.md)
6. [Generation orchestration and solvers](#6-generation-orchestration-and-solvers)
7. [Asset SDK, packages and delivery](#7-asset-sdk-packages-and-delivery) — [detailed builder architecture](BUILDER_ARCHITECTURE_PLAN.md), [damage and destruction design](DESTRUCTION_PLAN.md)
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
| A setting can require recognizable authored content | A pack can declare an exact design, allowed editions/variants and a named subject. Resolve these requirements and any authorized neutral content through the existing catalog and solver. Preserve committed identities across visits. |
| Infeasible intentions receive structured feedback | Do not violate world constraints to please the director; report conflicts and possible alternatives. |
| No fixed normalized profile vectors | Builder parameters have explicit names and types, including normalized floats, integers and enums. Spatial fields are a separate spatial representation. |

**Invariants:** one authoritative writer for each World timeline; all durable mutations are committed through the event pipeline; no builder directly mutates World; no core dependency on a concrete asset pack; no renderer handle in durable domain state; no silent relaxation of hard requirements; no retroactive rewrite of committed facts. Derived indexes, cached meshes, diagnostic logs and transient per-frame state are not separate sources of truth.

The [adversarial stress-test review](SEMANTIC_LAYER_STRESS_TESTS.md) identified six critical gaps. The owner approved the following design corrections; they are mandatory implementation gates, not additional speculative subsystems.

| Finding | Adopted architectural decision |
| --- | --- |
| F03 — Entity binding | Resolve typed reference variables jointly with parameters; shared semantic roles unify, independent roles obey identity/capacity constraints. Ensure is existential, not an unconditional creation command. |
| F04 — Rule retraction | Use immutable request/catalog roots, guarded derivations, support provenance and reversible decisions. V1 rebuilds bounded provisional state on backtrack or invalidated defaults. |
| F05 — Coupled specialists | GenerationCoordinator manages shared variables and iterative dependencies between builders/layout solvers, distinguishes proven cuts from heuristic failure and verifies the joint output. |
| F06 — Deferred guarantees | Separate committed facts, provisional choices and durable obligations/reservations. Only promise future detail when evidence is sufficient at the declared guarantee level; render lazily independently of solving. |
| F10 — Temporal behavior | Static generation may choose only owned provisional variables and authorized initial state. Runtime observations are read-only; future outcomes are director-controlled actions with barriers, not static assignments. |
| F11 — Transaction safety | Parallel preparation, serialized authoritative commit, exact whole-World revision check, writer/job fencing and durable atomic command deduplication in V1. Fine-grained concurrent commits are deferred. |

The detailed semantics are specified in [Semantic Layer Plan](SEMANTIC_LAYER_PLAN.md); the stress-test fixtures remain required regression tests. The six gaps are addressed at the design level only until their acceptance gates are executed.

The owner also adopts all eight findings from [Narrative Director Stress Tests](NARRATIVE_DIRECTOR_STRESS_TESTS.md). These are normative contracts; their scenario gates must pass before the corresponding feature is considered complete. [ADR — narrative execution and continuity](adr/0001-narrative-execution-and-continuity.md) records the alternatives and scope.

| Finding | Adopted contract | Detailed section |
| --- | --- | --- |
| N01 — Scene activation | Static commitment is not runtime readiness. Bounded dependency closure, actual entry barriers and ordinary World-clock preroll; failure never rewrites committed facts. | §11.2 |
| N02 — Generation progress | Keep F11; prioritize reachable frontier, reuse only revalidated artifacts, bounded retries and authorized safe planning windows; safe traversal fallback. | §8.5 |
| N03 — Causal history and knowledge | Time-scoped genesis/refinement authority, completeness, separate truth/belief/disclosure and director-authorized offscreen effects. | §4.1 / 10.3 / 9.3 |
| N04 — Control and ordering | Exclusive channel leases, effect-time fencing, safe handoff, deterministic World tick ordering and disconnect policy; choice epochs in V1. | §9.2 |
| N05 — Director recovery | Durable decision/outbox and input cursor; reconcile client outcomes and match save checkpoints; fence obsolete continuations. | §12.1 |
| N06 — Spatial transitions | Typed graph edges with frames, mechanics, evidence, readiness, motion and atomic crossing; no implicit Euclidean connectivity. | §4.2 |
| N07 — Residency and activity | Multi-source bounded demand/lease arbitration; simulation activity independent of visual residency; explicit degradation or failure. | §13.4 |
| N08 — Narrative negotiation | Bounded capability discovery and repair loop; separate dramatic goals and hard requests; explicit blocked outcome. | §11.3 |

The director owns plans, not authoritative reality. Scene, control lease, residency demand, decision record and temporal provenance are runtime/protocol records or existing entity/constraint metadata, not new fundamental semantic entities. No mandatory planet, fixed scene hierarchy, autonomous plot engine, universal temporal solver or hardcoded story generator is introduced.

The choices below regarding exact libraries, package names, rule evaluation strategies, schemas and performance targets are proposals for validation rather than frozen APIs.

## 3. System architecture and repository layout

```mermaid
flowchart TD
    D[Director server / LLM] <-->|Commands, queries, results, events| G[Client command gateway]
    P[Player input and choices] --> G
    S[Studio] --> G
    G --> W[World runtime / transaction coordinator]
    W --> A[Action and simulation runtime]
    W --> GEN[GenerationCoordinator / joint planning]
    GEN --> SEM[Semantic planner / rule resolver]
    SEM <--> SG[Native semantic graph and indexes]
    GEN --> R[Asset registry and resolver]
    GEN <-->|Shared variables, witnesses, cuts| SP[Spatial and numeric specialists]
    GEN --> VERIFY[Joint plan verification]
    VERIFY --> W
    R --> WP[Bounded worker pool]
    WP --> GEN
    W --> ES[Event store and snapshots]
    ES --> SG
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
    STAGE_1_WORLD_GENERATOR_PLAN.md
    SEMANTIC_LAYER_PLAN.md
    SEMANTIC_CATALOG_PLAN.md
    BUILDER_ARCHITECTURE_PLAN.md
    SPATIAL_LAYOUT_PLAN.md
    WORLD_ENTITY_ECS_PLAN.md
    SEMANTIC_LAYER_STRESS_TESTS.md
    NARRATIVE_DIRECTOR_STRESS_TESTS.md
    PROJECT_ISSUES.md
    adr/
  packages/
    contracts/           # IDs, schemas, wire and domain types
    core/                # World, transactions, entity state
    semantic/            # Native graph, vocabulary, rules, constraint solver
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

**Detailed companion:** [World Entity, ECS and Mechanics Plan](WORLD_ENTITY_ECS_PLAN.md) describes the open semantic type hierarchy, identity, component composition, capabilities, relations, frames, semantic parts, simulation, persistence and pack extension. Its concrete API and storage choices remain proposals to validate; the existing semantic, event and narrative invariants remain binding.

Use stable identifiers for universes, spaces, entities, semantic parts, actions, events and generation requests. A record may exist without an active mesh. An entity has typed component/state data and semantic facts; use data-oriented storage or ECS where hot simulation paths justify it, not an inheritance hierarchy for every possible object.

Separate three kinds of structure:

- **Containment / local coordinate frames:** Universe → star system → planet → region → building → room, or Universe → space region → moving starship → deck → compartment. A cave or dungeon can be nested in a terrain region.
- **Semantic relations:** ownership, membership, part-of, located-in, attached-to, connected-to, facing, near, inside, supports, occupied-by. Relations need not form a tree.
- **Streaming partitions:** spatial chunks/cells are resource management units, not entity ownership or the semantic type hierarchy.

Use hierarchical reference frames with explicit units and transform conventions. Keep global coordinates at suitable precision and convert to local render/physics coordinates near the active origin. Reparenting a character entering a moving vehicle must preserve the correct world pose and then follow the vehicle's frame. Support interiors of moving ships, not only static terrain.

A large entity crossing several chunks is created once with one durable ID and one owner record. Maintain overlapping spatial references and shared residency; unload only when no loaded partition or active action requires it. A region, building or container may contain undefined child content. Distinguish unknown, explicitly absent, planned, committed, loaded and unloaded.

Authoritative state includes meaningful entity/component values, relationships and committed generation recipes. Spatial and semantic indexes are derived projections. Large geometry buffers are derived artifacts or versioned binary resources, not semantic facts or domain events.

### 4.1 Time-scoped facts, genesis and refinement (N03)

Keep recorded-at event sequence/time distinct from the valid time or interval of the fact. A genesis or refinement event may establish a previously undefined fact with explicit provenance and authorized scope; it does not fabricate a historical occurrence. Initial state for new objects requires schema permission and an authorized initialization request. Existing state changes require actual World commands/events. Read-only Query never creates content; Ensure may create or refine only within explicit authority and must distinguish current facts, historical facts and future goals.

V1 supports a bounded historical refinement contract: validate typed role/fact identity, authorized valid-time interval, committed facts, causal dependencies, reservations and applicable completeness/absence evidence. Preserve earlier accepted facts and event ordering. A complete authoritative search of a drawer at tick 10 closes its recorded membership at tick 10; a later letter cannot be asserted present then. A subjective observation or false statement does not establish objective completeness. Where relevant history is incomplete, unsupported or cannot be validated within budget, return a structured conflict/unresolved result; never backdate an ordinary insertion or infer permission from unloading. Do not attempt unrestricted historical theorem proving. A new object's unspecified antecedents may remain unknown.

Durable facts use existing World entities, typed relations, event records and provenance metadata. The director may hold alternative plans outside World, but cannot revise already committed facts retroactively. Historical facts are not mutable defaults. See [semantic companion](SEMANTIC_LAYER_PLAN.md#115-causal-refinement-and-scene-prerequisites-n01n03n08) and §10.3 for epistemic separation.

### 4.2 Executable cross-frame transitions (N06)

Extend registered spatial graph edges and semantic parts with typed transition descriptors: origin and destination frames/parts, traversal mode, executable mechanic/version, agent capabilities, clearance and occupancy, time/motion assumptions, entry/exit transform, required residency and evidence. The graph can compose walk, door, boarding, vehicle, docking, portal and landing edges. Nonmetric portal edges must not be pruned by an invalid Euclidean heuristic. A coarse connectedPath witness is not proof of executable traversal; distinguish spatial topology, bounded route preflight and actual action success.

At action time, acquire endpoint/route readiness and reservations, validate actual state and authority again, then commit the crossing atomically via World. Retain source support/residency until transfer outcome is known and required destination resources are pinned. Failure before transfer leaves source authoritative; after commit, renderer failure is repaired from committed destination, never by undoing history. Release reservations and contacts appropriately on cancellation.

For physical frame changes, transform world pose, velocity and angular motion consistently (including parent translation and rotation, with the angular cross-position term); update support/contact and physics ownership without duplicate bodies. Teleportation mechanics may explicitly declare different velocity/pose semantics; no universal physical continuity assumption for nonphysical transitions. Test nonrotating and rotating nested frame oracles, interrupted boarding, missing endpoint, and retry/restore. No new transport subsystem per genre.

## 5. Semantic layer: rules and constraint resolution

The semantic layer is the foundation of director-driven generation. The director describes **what must be true**, and the engine narrows the space of possible world configurations until it can select a coherent, feasible assignment for the builders.

**Detailed design and implementation plan:** [Semantic Layer and Constraint Resolution](SEMANTIC_LAYER_PLAN.md). That document defines the canonical representation, rule semantics, solver algorithm, authoring APIs, context propagation, builder integration, demanding generation scenarios, and phased acceptance tests. It is the normative companion for this subsystem.

**Baseline content catalog:** [Semantic Vocabulary, Rules and Builder Parameters](SEMANTIC_CATALOG_PLAN.md) enumerates 449 initial typed property/parameter entries with their domains, ownership, meanings and rationale; reusable predicates, 102 rule/invariant entries, provider input/output contracts, style blending, scoped defaults, director examples and V01–V18 acceptance gates. Use it to populate the existing semantic registry and asset packs incrementally, without introducing a closed ontology, fixed vector, duplicate runtime state or another rule engine. Proposed names and ranges are subject to implementation/fixture validation; catalog entries are not claims of implemented capabilities.

### 5.1 Core model

Use a native typed entity/relationship graph and derived indexes over committed World facts, with a separate provisional generation overlay. The logical core has three concepts:

| Concept | Responsibility |
| --- | --- |
| Entity | A typed node with stable identity, properties, reference relationships and unresolved value domains. |
| Constraint | A restriction on allowable assignments, including arithmetic, alternatives, references, cardinality, quantification and spatial relations. |
| Rule | A scoped pattern that derives constraints and bounded existential obligations, including defaults and preferences. |

A functioning tavern family can require a hall and service area. A separate guarded population rule binds staff only when the selected operating policy and genesis authority permit it. A concrete chair family likewise activates constraints on correlated properties. Ordinary rules and family choices express both examples. Each choice narrows a joint domain while retaining the variation permitted within that family.

A goal-driven rule engine derives obligations; a constraint solver treats unmet obligations as goals, propagates domains, discovers satisfiers and their prerequisites, explores alternatives, backtracks and selects concrete compatible assignments. Use a native TypeScript implementation with cooperating geometry and numeric specialists rather than a universal world-wide solver.

### 5.2 Authoring, context and precedence

The director submits versioned, validated JSON requirements and scoped declarative rule overrides. Trusted developers use concise TypeScript combinators and pure hooks that construct the same canonical typed expression AST. No custom textual language parser or execution of arbitrary director code is required. Supported vocabulary, operations, rule/effect IDs and capabilities are discoverable. Packs may register types, properties, inheritance policies, rules and provider bindings.

Context is arbitrary typed semantic information, not just a vector: era, style intensities, wealth, climate, civilization references, ownership and other relations. Property-specific policies propagate context through declared relationships. Continuous styles such as gothic 0.8 and futuristic 0.6 may coexist; reusable capability-based rules map them to named low-level controls. Explicit local defaults and scoped effect overrides allow an anomalous high-tech chair in a medieval tavern. Hard requirements and committed facts remain mandatory; incompatible hard constraints produce a conflict. Soft preferences rank feasible alternatives. Distinguish unknown, absent and complete collections.

Use [ADR 0003](adr/0003-demand-led-composition.md) to locate rules, role solving, specialist algorithms and World publication. An edition lock selects eligible definitions, never a preselected topology for arbitrary requests. A new composition of existing capabilities must not require a new application handler.

### 5.3 Resolution and generation

Read a revision-consistent World snapshot and pinned catalog. Bind existing or provisional entities, expand applicable rules, propagate typed domains, select coherent alternatives and search jointly with deterministic seeded variation. Treat named entity roles as reference variables with stable shared binding keys, explicit reuse/new policies and capacity/distinctness constraints. Re-run propagation after branch decisions; rebuild the bounded provisional graph from immutable roots and surviving decisions on backtrack or default invalidation. Track independent supports and do not mutate the catalog. Bound all creation, quantification and search. Report unsupported vocabulary, unavailable providers, proven contradictions and exhausted budgets separately.

The result is a generation plan with concrete builder-owned parameters, stable bindings and specialist-owned spatial obligations. Prepare child objects with dimensions, footprints and anchors for parent layout; the city layout provider receives resolved/prepared buildings for its bounded sub-layout, not every mesh in the city. Parent/child choices can be coupled and may require iterative resolution. Spatial feedback can narrow remaining choices or reject an assignment. Only a validated result may commit through World.

The detailed companion includes a complex tavern with shared seating, mixed styles, hidden cellar and conditional fireplace; a city and forest with two plot-critical buildings, road and river continuity; equipment chosen by capability; scoped orientation overrides; reverse host discovery; moving-vehicle scenes; and contradictory or post-commit requests. These scenarios drive the implementation rather than special-case code in core.

## 6. Generation orchestration and solvers

Separate the semantic planner, parameter solver and spatial solver. A builder is a specialist black box for producing geometry, materials and semantic parts from a typed domain, not a global rule engine. A layout builder or regional planner may compose other providers through declarative child requests. GenerationCoordinator owns the bounded joint solve; it schedules independent jobs and iterates coupled components using shared typed variable IDs, units, reference frames and declared owners. It does not make builders depend directly on one another or become a second World writer.

### 6.1 Pipeline

1. Validate vocabulary and normalize requirements into the canonical semantic IR using the [versioned unit policy](SPATIAL_LAYOUT_PLAN.md#canonical-input-units). Apply exact decimal SI scaling before bounds checks and hashing. Bind each attempt to an exact World revision and pinned catalog.
2. Query existing committed entities; create typed role variables with eligible existing/new candidates and explicit identity, capacity, scope and creation constraints. Share branch-local fresh candidates across compatible roles. Unify equal references and the same named subject in a continuity before allocating identities. Keep alternatives and roll back aliases on backtracking.
3. Expand guarded rules and scoped defaults from immutable inputs; record supports, derive typed constraints, bounded existential goals, coherent family/provider alternatives and inter-entity dependencies. Run the shared goal worklist to closure within budgets, including goals derived from provider prerequisites; see [goal-driven generation](GOAL_DRIVEN_GENERATION_PLAN.md).
4. Discover providers by output type, scoped setting/edition eligibility, required design, capabilities, parameter domains and pack availability. Apply the same eligibility to rules deriving child roles. Propagate hard constraints before ranking compatible candidates.
5. Search over unresolved entity, provider, family, count and parameter choices, repeating rule expansion and propagation as needed. Use soft scores and seeded diversity to order feasible choices, not as a replacement for compatibility.
6. Produce concrete builder-owned parameter assignments and prepare child assets (bounds, footprints, parts, anchors, clearances). Preserve geometry-owned variables and delegated specialist constraints.
7. Resolve layout and placement with regional commitments and prepared children. Iterate coupled specialists through shared variables; return witnesses, proven cuts with assumptions, exact rejected assignments, or unknown. A heuristic failure never excludes an entire family without proof.
8. Materialize required plans in workers into serializable asset descriptors. Independently verify all joint constraints and promised capabilities for the commitment scope; retain evidence and reserve resources for any promised deferred detail.
9. At the serialized World commit boundary, require exact base revision, writer/timeline and job tokens and pinned dependencies. Revalidate reservations, coexisting guarantees and the joint post-state. Atomically append facts, IDs, recipes, obligations, reservations, events and command outcome. Retry a stale attempt only within budget and while the original client preconditions permit a fresh snapshot.
10. Stream presentation resources as needed; report actual results, unmet soft preferences and precise failures to the director.

Planning is provisional until commitment. Meshes can be prepared before commit but must not become authoritative facts. A failed scene request must not leave half-committed dependent entities. Use [commitment groups](STAGE_1_WORLD_GENERATOR_PLAN.md#commitment-groups) to separate what must hold now, what needs a protected feasibility witness and what may remain pending. Only named optional groups with request and host permission can remain pending. Verify the retained dependency closure together. Return `Partial` when optional groups remain pending and identify the outstanding goals. Release reservations and temporary buffers on cancel/failure. A renderer failure after a successful commit is a materialization problem, not permission to delete history.

### 6.2 Builder and resolver contracts

A provider advertises output types, capability signatures, property domains, typed parameter schemas, semantic bindings, feasibility/estimation hooks, resource costs and supported quality levels. It may contribute ordinary rules and specialized constraint handlers. The generation orchestrator supplies a jointly resolved concrete assignment for provider-owned parameters; a prepare phase exposes bounds, footprints and semantic parts for parent layout; a build phase materializes the validated plan. A layout provider receives prepared children and registered specialist constraints (ordinary GenerationProps data), not an unresolved high-level semantic request. Providers must not silently alter hard requirements.

A specialist receives immutable inputs and declared shared variable domains, branch/session tokens, revision and dependencies. It returns either a validated witness, a proven necessary cut under named assumptions, an exact invalid joint assignment, or unknown (heuristic/budget/unsupported). Only sound evidence can prune choices; a timeout cannot prove impossibility. GenerationCoordinator owns scheduling, rollback, invalidation and final cross-provider verification. Prepared outputs expose canonical semantic part IDs, transforms, footprints and clearance contracts. Cycles (interior portal ↔ tunnel routing ↔ envelope) are solved as bounded coupled subproblems, not recursive worker waits. See [the specialist contract](SEMANTIC_LAYER_PLAN.md#82-coordinator-and-bidirectional-specialist-protocol-f05).

Geometry specialists may use arbitrary appropriate algorithms behind this contract. Do not require every provider to use the same solver algorithm. Composition is orchestrated through SDK interfaces, not unrestricted mutual imports. Avoid worker deadlocks caused by a worker blocking while recursively waiting on its own saturated pool: schedule dependency graphs centrally or use non-blocking child jobs.

Result categories distinguish Satisfied for the declared scope and authorized Partial/Deferred with pending obligations. Failure categories include InvalidRequirement, UnknownVocabulary, UnsupportedOperation, NoProvider, Unsatisfiable, BudgetExceeded, StaleRevision, Cancelled, InvalidAsset and PackageUnavailable. Include conflicting constraint IDs, rejected providers and feasible alternatives when known; distinguish exhausted search budgets from proven unsatisfiability. See [the semantic layer plan](SEMANTIC_LAYER_PLAN.md#8-builders-and-spatial-solvers) for the detailed interfaces and feedback semantics.

## 7. Asset SDK, packages and delivery

The builder companion defines object, feature, layout and placement roles, typed interfaces, bounded scheduling, terrain and interior composition, authored designs, chunk preparation, batch/cache safety and gates B01–B15. These roles share the public SDK and GenerationCoordinator. Validate concrete signatures and algorithms with independently authored packs. [Composable Builder and Asset Architecture](BUILDER_ARCHITECTURE_PLAN.md)

### 7.1 Asset types

Procedural builders (objects, terrain, materials, textures, layouts, characters), procedural animations and motion providers, conventional GLB/glTF models and animations, audio files, effects, environment resources, semantic vocabulary/rule contributions, and behavior/mechanic extensions are all supported asset categories.

Core must not contain the concrete implementation of a chair, tavern, planet, cave, car, or weapon. The geometry complexity belongs to separately authored, testable black boxes. A specialist author or AI agent should receive only the SDK, its package, documentation and harness to work independently.

Use multiple focused builders where fundamentally different structures are involved (e.g. four-legged chairs versus wheeled office chairs). A builder can span diverse styles, but must not become an unmaintainable universal mega-builder. The registry, not the core, handles diversity.

Procedural presentation assets (theme providers, vector icon/ornament recipes and validated screen variants) use the same registry and package delivery model, with no authored raster UI textures or arbitrary community code. See the [GUI asset SDK contract](GUI_PLAN.md#4-procedural-gui-asset-sdk). Presentation descriptors do not become World entities or mutations.

### 7.2 Package format and discovery

Each independently built package exposes a manifest containing package ID, version, content hash, SDK compatibility, dependencies, entry points, resource URLs/hashes, vocabulary and provider metadata, exported actions/components/events, and declared execution permissions. Metadata should be discoverable without executing every builder or downloading every geometry file.

Compile TypeScript to compact versioned JavaScript modules; use immutable, content-addressed delivery and HTTP compression. Deliver modules, GLB, textures and audio on demand. Support local developer packs and a curated remote catalog first. Later allow registered external repositories to publish validated packages rather than executing arbitrary Git checkout contents.

Pin package and dependency versions in World/save manifests. Cache by content hash; verify integrity and compatibility. Missing historical versions must produce a recoverable load error or an explicit migration, not silent replacement. Track licenses, resources, and package attribution.

#### Recognizable objects and fictional or real settings

A director can request a generic freighter, a particular class of ship or the Millennium Falcon itself. A Star Wars pack can register stormtroopers, Venator-class ships and the Falcon with authored models or tightly constrained builders. The first two admit distinct instances. A request for the Falcon binds its persistent subject in the selected continuity. A similarly shaped ship cannot fulfill that requirement. A real vehicle model, the Eiffel Tower and content from Harry Potter, Middle-earth or Marvel use the same contracts. An original setting can consist entirely of procedural content.

The author selects a setting and, where relevant, continuity, edition and era as scoped design context. Its pinned catalog declares eligible exports, ordinary rules and compatible neutral dependencies such as terrain. Only explicitly authorized mixing expands that scope. An artist can fix a silhouette, proportions, markings and ports while allowing placement, pose or specific liveries. Store the resolved subject, design and recipe with actual bindings. The [semantic selection contract](SEMANTIC_LAYER_PLAN.md#521-resolving-a-setting-design-and-named-subject) and [pack realization contract](BUILDER_ARCHITECTURE_PLAN.md#43-authored-designs-and-permitted-variation) specify how discovery, hard constraints and verification work.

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

Use the [material/appearance contract](MATERIALS_PLAN.md#2-assets-and-data-contract) for stable surface-slot bindings, shared material recipes, explicit construction versus treatment and declared node graph variants. Geometry builders consume resolved assignments; material providers do not own World mutation or renderer handles.

### 7.4 Extensible mechanics

See [the entity/ECS companion plan](WORLD_ENTITY_ECS_PLAN.md#6-capabilities-and-mechanics) for capability contracts, mechanic selection and [dynamic composition](WORLD_ENTITY_ECS_PLAN.md#7-dynamic-composition).

A package may register namespaced actions, capability implementations, components, validators, pure event reducers, behavior providers and presentation bindings. The SDK must expose read-only queries and a checked transaction/effect interface. Example: a teleportation asset registers an action with a validated destination, costs, effects and event schemas without gaining arbitrary access to mutate World.

Version mechanic state and events. Validate registry collisions, dependencies and serialization. Support migration or retain historical reducers needed for replay. A semantic capability must point to an available compatible mechanic implementation before being advertised as executable.

### 7.5 Trust boundary

Remote JavaScript is executable code. Start with trusted curated packages. Worker isolation is for responsiveness, not a sufficient security sandbox. Hashes/signatures verify integrity/provenance, not behavior.

Before unrestricted community content, design a separate-origin restricted execution environment, narrow message-based APIs, network/storage restrictions, resource budgets and watchdogs. Review extensions that run on the simulation or render thread. No direct access to saves, director credentials or arbitrary network by default. Validate all outputs, bound sizes, reject non-finite geometry and malformed descriptors. An invalid or hanging package must fail its job without corrupting World.

## 8. Spatial planning, semantic fields and streaming

### 8.1 Spatial representations

**Detailed V1 companion:** [Basic Declarative Spatial Layout](SPATIAL_LAYOUT_PLAN.md). It defines the shared spatial value types, sketch semantics, provider contract, incremental planning, canonical boundary/ownership contracts, parallel chunk jobs and regression gates SL01–SL10.

Use **vector shapes + semantic fields + spatial graphs + spatial constraints** rather than a single universal grid. The director may submit purely semantic requirements, optional point/path/region/volume sketches, or both. Geometry is typed data in the existing semantic IR; rules determine its meaning, while registered providers solve the layout. Hard/soft predicates distinguish exact geometry, placement envelopes, approximate guides and exclusions. Do not require detailed placement of houses, rooms or furniture unless requested. The same representation works in exterior, interior, underground and moving local frames; specialized algorithms may rasterize or voxelize locally.

| Representation | Purpose |
| --- | --- |
| Vector shapes | Points, polylines, planar regions and simple 3D volumes for sparse spatial requirements and envelopes. |
| Semantic field | Continuous or categorical spatial intent: forest density, moisture, water coverage, temperature, elevation preference, civilization, danger. |
| Spatial graph | Connected roads, rivers, tunnels, corridor networks, room adjacency, entrances and travel routes. |
| Spatial constraints | Named objects, distances, direction, areas, containment, avoidance, accessibility and required connections. |

A field is a sparse, bounded sampled grid or registered deterministic sampler with explicit coordinate frame, channels, units, interpolation and revision; grids declare cell size and may be tiled/multi-resolution. It is not necessarily a render chunk. For categorical values, define valid blending/transition rules. An unspecified cell is not zero; preserve unknown versus explicit requirements. A director or Studio user can paint regions or submit sparse shapes/brush operations. Fields can be 2D for terrain, floor-local for interiors, or volumetric for special cases.

The director normally states high-level intentions (forest with a tavern, city to the west, road between them). A regional planner constructs the coarse field and connected graph. A detailed grid is optional for precise authorial control. Use graph topology for river flow, route continuity and dungeon accessibility; a wetness bitmap alone cannot define a plausible river. For a starship, prefer modular sections and connection constraints initially; field-based shape guidance is optional research.

### 8.2 Terrain and world content

Plan for all major biome families: forests, meadows, jungle, deserts, mountains, snowy terrain, wetlands, oceans, coastlines and transitions. Support elevation, climate and hydrology constraints, coherent water bodies and river slopes, roads/trails, settlements and building sites.

Caves and dungeons need natural entrances, valid underground volume, connected passages, room layouts, accessibility and appropriate loot or objects. A cave entrance must align with terrain rather than simply cut an arbitrary hole in a heightmap. Evaluate separate cave volume/mesh and terrain stitching techniques. Cities require non-overlapping parcels, connected transport, suitable zoning and coherent object placement.

Regional, terrain, cave and settlement planners/builders are asset-pack providers, not hardcoded core content. The engine supplies spatial contracts and coordination utilities. Start with limited biomes and one settlement type; grow coverage through packs.

### 8.3 Incremental generation and commitments

Maintain spatial planning reservations separately from committed facts and loaded resources. Undefined content can receive new requirements at any time. Planned content may be revised before commitment, subject to existing obligations. Committed content is stable; legitimate events may change it. Materialized/resident is an independent runtime property.

Generate chunks as needed around cameras, active actors, route destinations and director requests; prefetch along anticipated motion. Unload distant geometry, physics and animation instances using hysteresis and reference counts. Retain durable world state and IDs. A house facade may be committed while its unseen interior remains undefined. Later requests can fill rooms or unopened containers while respecting their envelope, entrances, existing facts and previously established obligations. Never use lack of observation as permission to overwrite committed facts.

**Evidence-backed deferred generation (F06).** Distinguish a verified fact, a reserved obligation with a feasible witness at a declared abstraction, and a pending/contingent goal. A deferred obligation stores stable bindings, canonical constraints/scope, evidence and assumptions, required guarantee level, pinned recipe/provider versions, reservation footprint, dependencies and lifecycle. It is committed with its reservations. Before promising three rooms behind a facade, verify their room envelopes, windows, area and connectivity sufficiently to guarantee the requested result; if detailed layout must be solved now, defer only mesh materialization. A coarse necessary bound alone is not proof of a future detailed layout. Preserve reservations on later generation and save/restore, or explicitly replan with authority and equivalent evidence. If feasibility is unknown, report a pending result only when authorized, or reject/exhaust the request. Do not silently make promises impossible by committing unrelated content. [Detailed commitment policy](SEMANTIC_LAYER_PLAN.md#111-commitment-scope-and-deferred-obligations-f06).

Scope route and access evidence to its checked revision, assumptions and geometry. A query for current passage after a gate closes requires a fresh check and can return unknown. Movement also checks transient readiness at use. Independently protected parcels and exits remain obligations across that change. Stage 1 uses this conservative read policy. Continuous live guarantees and director notification have a separate decision and crash gate. [P11 and E2E-001-H/O](PROJECT_ISSUES.md#p11)

### 8.4 Seamless parallel generation

Regional planning creates low-cost shared commitments for long-range features: river/road centerlines, boundary elevations and samples, tunnel portals, water levels, terrain seed functions, feature IDs and building footprints. Planning scopes are independent of streaming chunks. Chunk jobs query intersecting plan features plus finite provider-declared halos and explicit nonlocal dependencies. Canonical boundary keys distinguish multiple crossings and use shared feature identity, one owner and versioned provider-specific continuity data; open frontiers carry extension obligations while explicit endpoints remain closed. See [spatial layout §6](SPATIAL_LAYOUT_PLAN.md#6-seamless-parallel-chunk-generation).

Use a canonical boundary key independent of which neighbor generates first. Jobs receive immutable plans, neighbor commitments, coordinate frames, explicit seeds and revision tokens. Use global-coordinate sampling or agreed border samples for terrain. Use overlap/halo data and deterministic ownership for border vegetation and features. Handle LOD seams independently with compatible edge geometry or stitching.

Workers prepare detail concurrently against a shared plan. GenerationCoordinator fences obsolete jobs, reconciles proposed reservations and submits the jointly verified proposal to World. The World writer alone publishes it. V1 requires exact whole-World base revision equality even for disjoint write sets. A stale proposal requires a fresh snapshot and solve. A new neighbor must satisfy the committed border. A proved incompatibility can return a conflict, an untried transition remains a proposal, and exhausted search reports its limit. Large structures spanning chunks have one owner and a stable identity.

Tests must cover different generation orders, concurrent overlapping requests, context revision changes, canceled jobs, save/reload, unload/reload, cross-chunk buildings, road and river continuity, and lazy interiors.

### 8.5 Bounded forward progress and traversal safety (N02)

F11 exact revision validation remains mandatory. Continuous authoritative commits can starve generation even when every attempt is individually safe. Keep only genuinely transient presentation/interpolation samples outside durable revision; meaningful changes and physical preconditions remain authoritative or validated at execution. Prioritize imminent required generation over speculative work; prepare reusable immutable resources outside the commit window, and reuse them only after validating their dependencies and final joint plan at the current revision.

V1 uses a bounded retry budget and an explicitly authorized safe planning window at a simulation/action barrier when retry starvation threatens required readiness. The coordinator stops advancing the relevant World clock and admits no other authoritative mutation for the bounded solve/commit window (whole-World revision in V1), after finishing or safely suspending incompatible in-flight work. Incoming mutations wait in a bounded queue or return busy; urgent cancellation, revocation or safety work aborts the window, fences the job and proceeds. Acquire a fresh snapshot after the barrier. No database transaction or writer lock is held across worker computation; commit still uses the ordinary F11 exact revision check, token checks and atomic transaction. A window expires by monotonic wall time; discard stale output, resume clock and queued work, report StaleRevision/BudgetExceeded as appropriate. Bound cumulative pause, retry count and queue size; do not chain windows indefinitely. Use a fair priority queue with explicit starvation limits for admitted work.

Prefetch required coverage based on reachable travel alternatives, speed, stopping distance, end-to-end preparation/activation latency and safety margin. At constant speed v and latency bound T, v*T alone is a lower bound before braking/margins. If the engine cannot establish required collision/navigation readiness before entry, do not cross the frontier. V1 uses a declared safe pause/transition or bounded movement at the last ready support, with user-visible loading/failure status; do not silently teleport, fabricate a wall or drop actors into missing terrain. Unbounded latency cannot guarantee seamless travel. A director may request an alternate scene but does not manage worker scheduling.

Gate: virtual schedule with 300 ms preparation and authoritative commits every 50 ms; either finish in an authorized bounded window or return a finite safe outcome. Test cancellation, urgent commands, fairness, repeated retries, clock pause/resume and frontier integrity. Record time-to-ready, retry count, pause duration, backlog and coverage distance. Fine-grained predicate/range/topology validation is deferred until serializability is proved; never weaken F11 to solve liveness.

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

### Static generation versus temporal goals (F10)

Generation may solve new structure and explicitly authorized initial state. Existing World facts, observed weather, current occupancy, runtime transforms and player state are read-only at the snapshot revision, even when their values are unknown. Do not let the generator select a convenient observation or assert future action outcomes as current facts.

The director owns future scene intentions. V1 expresses them as validated commands and action graphs with after-start, after-success/completion, running-state/condition and synchronization barriers, resource reservations, cancellation, failure/timeout and cleanup policies. Example: board the vehicle successfully -> actual VehicleMoving event -> begin conversation while driving -> conversation completes -> stop -> exit after actual stop. Stop must coordinate with the running drive action. A camera preflight establishes feasibility only under stated motion assumptions; interruptions/occlusion are reported, not concealed.

When rain begins, the director observes the event and commands the bartender to close the window. Generation only ensures operable window, accessible handle and suitable initial prerequisites. The action commits WindowClosed when it actually succeeds. A future conditional goal remains contingent if its external input is unknown. Optional later client triggers must be explicitly authorized, scoped, persisted and replay-safe; do not embed automatic runtime mutation in generation rules. See [semantic ownership and temporal execution](SEMANTIC_LAYER_PLAN.md#112-static-generation-versus-temporal-execution-f10).

### 9.1 Live versus restore

In live execution, committed events and action-phase signals drive presentation (animation, particles, sounds, UI). During save restore, pure reducers reconstruct state without repeating historical side effects. Reconcile the renderer to restored state. A future cinematic playback/replay mode may intentionally schedule recorded cues; it is not equivalent to state recovery.

Events carry type/version, stable event ID, sequence, world/timeline ID, simulation time, causation/command/action IDs and payload. Reducers validate versions, are deterministic over their inputs and never make network requests or run physics. Avoid depending on cross-platform deterministic floating-point physics replay.

### 9.2 Director-controlled policy

Initially the director authorizes all narrative activity. Ambient NPC behaviors (tending a bar, idle motions, walking designated routes) may be launched by director-approved scene plans and constrained to their assigned roles. Do not let NPC planners independently kill characters, relocate story objects or advance the plot. Low-level pathfinding, collision, locomotion, IK and animations remain engine responsibilities.

Use an extensible command-source and actor-control policy: director, player, Studio and future autonomous AI. Director retains control by default. Player input in later gameplay can be delegated for a bounded actor/region/time; high-frequency input stays local and shares mechanics with cinematic actions. Remote commands do not bypass physical or permission checks.

**Control channels, handoff and temporal ordering (N04).** Each exclusive control channel (e.g. locomotion, vehicle control, interaction, camera) has one scoped owner and epoch; compatible channels can run concurrently. V1 choice sets have stable context IDs/epochs and guards. Later direct input leases declare actor, channel, scope, allowed operations, lifetime and revocation policy. Validate source/epoch at acceptance and again before an authoritative effect commits. Handoff at a safe tick barrier cancels or suspends incompatible actions, performs resource/contact cleanup, preserves actual physical state, and atomically fences the old lease and grants the new one. Old callbacks cannot publish effects. Authority changes and accepted choices are durable where they affect World. Physical constraints and emergency stop logic remain local, not autonomous storytelling.

Use an ordered World clock boundary: actions/commands admitted for a tick are ordered by explicit priority and a stable admission sequence; revocation/cancellation at that boundary precedes not-yet-committed effects from the revoked epoch. Already committed effects remain facts. Due conditions are checked against actual state in this order, not remote timestamps or response arrival. Record relevant ordering and causation; reject stale/duplicate choices. At director disconnect finish or safely stop already authorized actions under their declared policy, accept no new director plot decisions, and pause narrative progression/clock at a defined safe barrier when continuation needs the director. No elapsed wall time silently advances story on reconnect. Later gameplay may have an explicitly different authorized policy. Test all small interleavings of stop, handoff, choice and late callbacks.

### 9.3 Director-authorized offscreen outcomes (N03, N04, N07)

The director may request a registered bounded abstract mechanic for a distant inactive scope if its provider declares authority, participants, preconditions, effect schema, time, resources and evidence granularity. Evaluate against the actual World at the due tick; commit actual abstract effects through the ordinary event pipeline, not through static generation. Abstract resolution need not create meshes, but cannot claim that detailed combat, animation or dialogue was simulated or perceived. Preserve recorded facts and compatibility with later materialization. Revalidate if the player enters the scope or changes assumptions; do not concurrently run incompatible abstract and detailed mechanics. If no compatible abstraction exists, defer or use ordinary authorized actions. V1 may supply only minimal fixture mechanics; no autonomous background narrative agents or automatic rule effects.

## 10. Interactions, perception and cinematic presentation

### 10.1 Semantic parts are anchors

A generated object must expose meaningful labeled parts, such as a seat, backrest, handle, hinge, door, wheel, window, roof, facade or trigger. A part has a stable key, type, local coordinate system, geometry/region descriptor, relevant state and capabilities. It may expose a point, direction, surface, volume or contact frame. Do not introduce a separate parallel anchor entity for each part: anchoring is a use of the semantic part.

A chair seat supports sitting, its backrest may support grasping, a tabletop supports placement, a door handle supports gripping, and a river surface supports floating objects. Semantic parts can be nested and survive LOD changes, even if visually simplified. Do not require labels for every triangle or meaningless decorative scratch.

Provide placement/contact queries, occupancy, reachability, collision and compatible affordances. Design general interactions for grasping, moving, carrying, placing, sitting, leaning, looking, entering, opening, operating, driving and combat. Use appropriate interaction quality levels for decorative versus fully simulated objects while preserving gameplay intent.

### 10.2 Behaviors and physical state

A door is not just a method on a mesh. It has durable open fraction, lock state and semantic parts; opening is an action subject to collision, permissions and interruption. A vehicle has moving components and local frames; a weapon action can invoke animation, particles and audio, with actual effects represented by mechanics and events. Asset-specific behaviors attach through the SDK.

Integrate Babylon-supported physics and collision rather than writing a new general physics engine. The [Physics Plan](PHYSICS_PLAN.md) defines mandatory Stage 1 builder-owned collider/body recipes, shared Physics V2/Havok adapter, collision filtering, physical ray/sweep queries, independent readiness, material contact properties, resource budgets and PHY01–PHY05. Implement its foundation at T05p; advanced actor/vehicle physics remains later. Validate the pinned backend and physical mobile profile; no native handles in World or builders. Provide navigation, path planning across portals, dynamic obstacle handling, IK/contact alignment and interaction transitions. Test a baseline navigation solution against chunk streaming and moving frames. Favor simple colliders and navigation representations over full render meshes.

### 10.3 Perception

**Detailed companion:** [Semantic Vision and Character Perception](SEMANTIC_VISION_PLAN.md) proposes a shared sensor/gaze and optical ray-query pipeline using actual semantic surface bindings, bounded recognition and observer-specific disclosure, tick-coherent snapshots, streaming and worker scheduling. Physics collision alone is insufficient for optical visibility. V01–V13 cover the proposed verification gates; deliver builder optical metadata and working synthetic-observer baseline in Stage 1, extend to actual character vision in M4 and dialogue/director integration in M5. See [P14](PROJECT_ISSUES.md#p14).

Implement observer-relative semantic perception: field of view, range, direction, line-of-sight occlusion, relevant lighting/visibility policy, visible parts and interaction candidates. Use spatial indexes and bounded ray tests rather than inspecting all triangles. Return stable IDs, descriptions and relevant properties in a token-efficient structured result for the director.

Distinguish what the director knows from what a character can perceive. Do not report the hidden contents of a closed chest as visible. Screenshots can supplement text when necessary but should not be mandatory for every query.

**Knowledge and disclosure (N03).** Separate authoritative World truth, mutable director intention, attributed character belief/knowledge (possibly false), and information disclosed to the player (including cutaways). Store meaningful knowledge/disclosure transitions with observer/recipient identity, proposition or fact reference, provenance and valid/recorded time. A dialogue statement is not automatically a true World fact; seeing an event does not imply every character knows it. Query context for character dialogue is filtered to that character's authorized information; director-private plans and hidden truth are not injected into character-facing context by default. Use existing typed facts/components/events and derived projections; no second general semantic graph or pixel-level memory. Preserve disclosure/knowledge across saves and separate continuations; read-only flashbacks cannot change current World or leak future-branch knowledge.

### 10.4 Characters, animation and cameras

The first [procedural motion provider](../asset-packs/animations/README.md) runs against the [rig and timed track contracts](../packages/asset-sdk/motion.ts) in the [Asset Browser](../apps/client/gallery/motion/README.md). It accepts low-level data and sampled part transforms and returns seekable presentation frames. A future action host can use [contact synchronization, checkpoints and adaptive scheduling](../packages/asset-runtime/motion.ts). A displayed contact cannot authorize a World mutation. See [P02](PROJECT_ISSUES.md#p02) for performance evidence and [P06](PROJECT_ISSUES.md#p06) for composition limits.

Define a common skeleton/rig and retargeting contract, character body proportions, clothing attachment points, facial channels, locomotion, hand/foot IK, root motion, gaze, gesture and action synchronization. Support conventional GLB characters and animations immediately; procedural realistic characters and motions are major long-term assets, not a blocker for initial action infrastructure.

Use Babylon animation groups, skinning, morph targets and supported animation features as appropriate. Define clip/procedural motion providers, blend layers, masks, transition rules and semantic contact targets. Support dialogue gestures, facial expressions, two actors conversing in a moving car, and camera shots synchronized with actions. Camera orchestration should support cuts, tracking, framing, targets, transitions, occlusion avoidance and director-specified cinematic intent.

Basic destruction execution is mandatory in Stage 1; full action-integrated structural destruction remains at M7. The [Damage, Fracture and Structural Destruction Plan](DESTRUCTION_PLAN.md) proposes prepared seams/pieces, a breakable connection graph, local or whole-object normalized damage, support-aware rigid islands and durable outcomes through the existing action/event pipeline. Require stable semantic parts, attachment/support ports, pinned fracture policies/recipes and separable colliders now. Fine pieces can be lazy; do not eagerly pre-fracture every instance or claim unsupported mechanics. Implement a basic transaction-backed local/whole damage mechanic and actual rigid-body fragments on representative assets in Stage 1. Actual holes, support, navigation, capabilities and cold restoration must agree with committed fracture state. See [P13](PROJECT_ISSUES.md#p13).

## 11. Director protocol and player interaction

Use a versioned bidirectional RPC protocol over WebSocket initially (or an equivalent transport after a spike). Director server supplies commands and can issue queries; client returns accepted/rejected responses, asynchronous action/generation outcomes, relevant world events, available choices and perception results. Large generated meshes remain client-side; asset delivery is separate from RPC.

Specify command IDs, correlation/causation IDs, world/timeline identity, expected revision where needed, schema versions, idempotency keys, cancellation, progress and structured failures. Handle disconnect, reconnect, duplicate delivery, stale commands, ordering and bounded queues. Do not assume exactly-once delivery: deduplicate mutations by command identity and resume event subscriptions by sequence. Use authentication and per-command authority checks. Keep LLM API secrets on the server.

[F11](SEMANTIC_LAYER_PLAN.md#113-serial-commit-fencing-and-retry-f11) gives one command session to each (World, timeline, command ID). Authenticate and check scope even for redelivery. Compare canonical intent under the original schema and catalog pins. A conflicting payload fails immediately. Matching deliveries share live progress or receive the original durable outcome. A client may omit `expectedRevision` to permit bounded replanning. An explicit precondition, including zero, is part of intent. An attempt always checks its exact base revision. Changed intent requires a new ID.

Separate consumer release and attempt cancellation from terminal command cancellation. The writer serializes the latter against publication. Only acknowledge the durable winner. Keep historical bindings, verified scope, reservations and pending goals distinct from current readiness. Long-running actions record their stable action ID and acceptance atomically with scheduling. Subsequent transactions record lifecycle and effects. Redelivery never starts another action.

Expose discovery endpoints for semantic vocabulary, supported query/command schemas, rules, affordances and loaded or persistent entities. Treat LLM output as untrusted data. Validate schema, references, scope, permissions and resource budgets before executing. Return concise structured errors and alternatives so the director can adjust the story.

Illustrative operations (not finalized): World.Query, World.EnsureScene, World.Generate, World.GetEntity, World.GetPerception, Action.Start, Action.Cancel, Action.Wait, Camera.Execute, Player.OfferChoices, Save.Create, Save.Restore. A scene request references existing or desired entities and a narrative context, not a reset operation. Separate presentation commands from authoritative domain commands.

Implement discovery, read-only query and static generation through a transport-independent JSON handler in Stage 1. The browser and scripted director call that handler. The later network and LLM adapters use the same schema, validation, authority and result semantics. The [Stage 1 request fixture](STAGE_1_WORLD_GENERATOR_PLAN.md#3-director-contract) is the first round-trip contract.

Use declarative JSON for director semantic requests/rules and typed TypeScript helpers for authored asset rules. The final command DSL, action graph syntax and JSON Schema generation strategy are open; avoid an unnecessary custom text parser now.

### 11.1 Player-facing evolution

The [GUI Plan](GUI_PLAN.md#2-ux-model-and-information-architecture) specifies the launch/menu/loading/save/settings/viewer shell already required in Stage 1; the cinematic product then adds real choices and action-integrated screens. Theme selection is cosmetic and independent of World truth.

V1 supports director-authored choice sets with stable choice IDs, validation against current state, submission and narrative continuation. Reject stale/duplicate choices and present an explicit waiting state. The director decides how the story proceeds, with actual effects executed via World commands.

Integrate the basic functional inventory GUI with M4 inventory/equipment mechanics using the same entity IDs and commands for pickup, use, transfer, equip and drop as supported; show the actual independently rendered character/equipment. Expand inventory, map/travel and temporary player control in combat or exploration in M7. Future keyboard/mouse/controller movement, attacks, evasions and vehicles use the local action/simulation interfaces, not ad hoc mutations. Director can grant and revoke control and receive the resulting events. Multiplayer later may relocate authority to a headless server using the same validated domain interfaces, but current clients are not trusted multiplayer authorities.

### 11.2 Scene bootstrap and activation (N01)

A scene is a generic execution context in an existing or newly initialized World. Begin from director Opening Intent and a bounded dependency closure over requested roles, registered rules/providers, frames, routes, semantic commitments and activation needs. Resolve only necessary ancestors and connected regions. Ground openings may need a coarse planet/region; a deep-space capsule does not need any planet. No mandatory root-to-leaf geometry generation order. Query existing World first, authorize new roles/initial state explicitly and preserve F06 witnesses for promised deferred detail. Player exploration may request ordinary bounded content under an authorized generation policy; it does not advance plot independently.

Each request carries scene/attempt identity, timeline/authority, entry focus, static requirements and commitment extent, activation scope, runtime dependencies and quality, setup action graph, actual entry barriers, timeout/failure/cancellation policy and budgets. Example lifecycle:

```text
Requested -> Resolving -> StaticCommitted -> PreparingRuntime
          -> SetupRunning -> ReadyToEnter -> Active -> Ending -> Ended
          (any applicable phase can fail, cancel or be interrupted)
```

Logical commitment, CPU preparation, GPU upload, navigation/collision, physics activation, available mechanics, actor control and camera readiness are separate. Static Satisfied is never SceneReady. The runtime pins required resources, runs ordinary authorized setup actions in preroll under the World clock (hidden presentation does not hide durable effects), and checks actual entry conditions again at activation against current scene/authority token. Setup may be unnecessary for a valid stationary opening. In-medias-res openings require real running action/controller/physical state (e.g. train moving, actors supported, fight running, camera and forward corridor ready). No synthesized action success. Expose scene/choice/control only after the declared barrier; transition from old scene only when safe.

Before commitment, failed or canceled work releases provisional resources. After commitment, failure leaves committed facts intact; return exact failed phase, reuse stable committed IDs and retry runtime preparation or negotiate a different beat. Existing scene may continue where valid; otherwise present a controlled loading/blocked state. Persist durable scene intent/action identities/outcomes as needed, but reconstruct transient readiness on restore. Retry setup via existing command IDs/outcomes; recheck conditions instead of duplicating actions. Do not hold open database transactions while waiting on generation, preroll, rendering or director responses. Gate NS02/NS03/NS04: inject failure/cancel at each phase; no false readiness or duplicate entities/actions.

### 11.3 Bounded adaptive narrative negotiation (N08)

Director state distinguishes dramatic goals, candidate beats, approved static requirements, planned actions, actual outcomes and unresolved obligations. It queries a bounded relevant projection of World and discovers supported vocabulary, providers, capabilities, mechanic signatures and evidence/operation semantics. A dramatic goal (reveal the past) can have several director-selected realizations (recording, witness, memory, time travel if implemented). The semantic solver must not silently substitute one for another or relax hard constraints.

For each beat use a finite policy: discover/query -> propose -> resolve/prepare -> classify outcome -> revise with explicit director authorization or stop. Budgets cover requests, solver attempts, time and resources. Fingerprint normalized failed intent together with relevant revision/catalog/assumptions and failure type; repeated identical failures consume the budget and must not trigger endless re-prompts. Return structured role/constraint paths, evidence/proof scope, actual committed IDs/scope, pending obligations and runtime readiness separately. Unknown vocabulary, NoProvider, Unsatisfiable, BudgetExceeded, StaleRevision and runtime failure are distinct. Alternatives are proposals only. If attempts expire, emit a blocked beat, preserve current valid World/scene and present retry/alternative choices; never claim success or force a player decision. No guarantee of universal narrative quality or arbitrary unsupported mechanics. Gate NS14 includes distinct errors, bounded repair and cleanup.

## 12. Persistence and save games

The Event Store is the durable source of truth for each timeline. Use append-only, versioned event batches with monotonic sequence numbers and atomic snapshot/checkpoint metadata. Store meaningful generation facts, entity creation, relationships, inventory transfers, action outcomes and physical state changes. Do not use diagnostic logs as events.

Use local browser storage initially: evaluate IndexedDB for transactional metadata/events and OPFS for larger immutable binary resources. Cross-store commits need an explicit recovery protocol (for example, write immutable blobs first, then atomically publish references in IndexedDB; garbage-collect unreferenced blobs). Handle quota errors, interrupted writes, unavailable historical packs, version migrations and corrupt saves. Provide export/import and request persistent storage where available; browser storage is not a guaranteed backup.

### Authoritative commit and recovery (F11)

V1 uses one serialized commit path and conservative exact revision comparison. A generation session captures timeline, authoritative revision, writer epoch and pinned catalog/dependency versions; every worker output also carries its session/branch token. At the commit boundary, validate all tokens, reservations, obligations and the final joint plan against the current state, then atomically publish any domain delta with its event batch, new revision, durable reservation/obligation records and command hash/outcome. Check and write must be indivisible relative to other authoritative writers. A stale result retries from a fresh snapshot (bounded retries/barriers during simulation) or returns StaleRevision. Presentation-only updates need not change the authoritative revision. Canceled jobs and old writer epochs cannot publish; enforce writer fencing durably, including across tabs. Fine-grained merge is deferred: two requests can both read zero taverns and create different IDs, so write-set disjointness alone misses predicate conflicts.

A verified success that changes no domain state and a winning command cancellation write a receipt only through the [same writer](STAGE_1_WORLD_GENERATOR_PLAN.md#7-authoritative-commitment-save-and-recovery). Every finalized command advances the command cursor once. Receipt-only writes leave World revision, event sequence and unrelated proposals intact. A new durable obligation or reservation always counts as a domain change.

For blob-backed assets, write immutable verified blobs before the atomic metadata/event transaction; do not expose dangling references. Recover unreferenced blobs and incomplete attempts safely. A crash after commit but before response is resolved by the durable command outcome. Loading an older save creates a new continuation and cannot revive a stale writer token. [Detailed transaction contract](SEMANTIC_LAYER_PLAN.md#113-serial-commit-fencing-and-retry-f11).

Each save slot contains or references:

- World/timeline ID, schema version, committed revision, event sequence and command cursor captured together.
- A consistent domain snapshot plus required event tail.
- Committed generation records: seed, resolved parameters and role bindings, selected provider/version/hash, relevant plan/boundaries, generated semantic facts and stable IDs.
- Durable deferred obligation constraints, evidence levels, witness/recipe, assumptions and reservation footprints, pinned dependencies and lifecycle; command idempotency records/outcomes required for safe retries.
- Asset/vocabulary/rule/mechanic dependency manifest and any non-reproducible artifacts required for restoration.
- World clock, actor state, director narrative checkpoint and active scene/choice context.
- Integrity metadata and recovery information.

Never depend on the latest builder regenerating old geometry identically. Use pinned versions, deterministic generation contracts and stored artifacts when exact regeneration cannot be guaranteed. Record significant layout/physics results instead of relying on physics replay.

V1 saves at safe barriers: no unresolved domain transaction, in-flight non-restorable action or outstanding required physical transition. Coordinate director checkpoint with the committed client revision; reject or defer saves that cannot obtain a consistent checkpoint. Loading restores snapshot, replays reducers without live effects, rebuilds indexes and durable obligations/reservations/dedup state, reloads compatible assets, reconstructs presentation and resumes the director from the matching checkpoint. Reconnect must not replay stale commands against the wrong timeline.

Crash recovery from the live journal must also handle [fracture between split and settlement](DESTRUCTION_PLAN.md#71-recovery-between-split-and-settlement). Resume from the last coherent committed state with post-impulse motion. Keep dependent use gated during recovery. Safe manual saves still wait for settlement or a supported checkpoint.

Loading an older slot creates a separate continuation rather than destroying the original history. Retain parent history through both saved cursors, including receipts without events. Rebuild deduplication before accepting commands. Test browser restart and actual load, not just an in-memory round trip.

### 12.1 Durable director decisions and matched checkpoints (N05)

F11 deduplicates a client command, not a new LLM decision after a server crash. Director storage must persist a timeline-scoped decision record and outbox **before** command dispatch. Record consumed input event cursor/range, decision identity, plan version, relevant revision/guards, outgoing stable command IDs and canonical payload hashes, dispatch/outcome state. Advance the processed cursor atomically with a decision/inbox record that accounts for the processed events (including an explicit no-command decision); do not skip unprocessed events. Persist pending decisions/commands and reconcile actual World results on reconnect. Retry the same command identity/payload, querying the client's durable outcome/action state if needed; do not regenerate a nondeterministic LLM plan as a retry. New intentional decisions receive new IDs; stale pending intents are explicitly abandoned/replanned with fresh guards. This guarantees idempotent authoritative effects per persisted decision, not exactly-once model calls or a distributed transaction.

For a safe V1 save, capture the client timeline, revision and both cursors at a safe barrier, quiesce director dispatch and reconcile outstanding effects (or defer save), persist director narrative state and processed cursor with decision/outbox records, validate the matching checkpoint ID/hash before publishing the save. Keep prior valid slot on interruption. Restore a separate continuation with new timeline authority; clone only the saved narrative state and valid resolved history, fence old outbox/command delivery, issue future commands under the new timeline. Do not replay abandoned future decisions. No replay of live side effects. Test crash before decision persistence, after outbox persistence, after dispatch, after client commit, after response and before cursor/checkpoint update, as well as old-save restore and wrong-timeline reconnect.

## 13. Rendering, concurrency and performance

### 13.1 Babylon.js and realistic presentation

Use Babylon.js as the rendering and animation foundation, including PBR and Node Material capabilities, glTF loading, shadows, environment lighting, instancing, supported physics, culling, LOD and profiling tools. Reuse built-in functionality wherever it meets requirements. Evaluate WebGL2 as a broad baseline and WebGPU where supported; define capability-based fallbacks. Establish a consistent art pipeline: units, color spaces, material channels, texture formats, exposure, lighting and scale. No promise that all mobile devices can render desktop-quality graphics.

### 13.2 Worker pool and scheduling

Use a bounded adaptive worker pool; each chunk or specialist task is a scheduled job, not a permanently dedicated thread. Jobs can depend on shared plans and other jobs; they are independent only when their dependency inputs permit it. A priority queue favors visible/nearby chunks, required scene assets and active interactions, then prefetch and distant LOD. Support cancellation, deadlines, backpressure, memory limits, stale revision rejection and worker restart.

Move CPU-intensive geometry, texture preparation, terrain, semantic rule propagation/backtracking, specialist planning, expensive independent geometry verification, navigation preprocessing, optical acceleration/ray batches and fracture graph/mesh preparation to a bounded worker pool. The Stage 1 production path for nontrivial work must use workers (see its execution split); small reference tests may run synchronously. Workers consume immutable input with revision, session/branch and authority tokens and return serializable proposals/evidence. The coordinator discards late or invalidated outputs and releases their temporary resources. They never directly commit World or share unsynchronized mutable state. Transfer ownership of large ArrayBuffers rather than copying; use SharedArrayBuffer only if deployment and isolation requirements are justified. Keep GPU materialization and input/render work on the appropriate owning thread; budget main-thread uploads per frame. Do not rely on OffscreenCanvas or a specific thread count being available on every target.

Start with one shared persistent compute pool, not one worker per subsystem, entity or chunk. Begin with one worker on a constrained device and increase only if profiling shows benefit without harming frame latency, memory or thermals. Keep a bounded foreground queue, reserve service for active-scene work, dispatch small/cooperatively cancellable batches and defer speculation. A solver session keeps its provisional data worker-local and yields its continuation while specialists run; the coordinator dispatches dependencies without occupying a worker slot waiting on that same pool. Test one-worker progress as well as concurrent scheduling.

Use compact scoped projections, typed arrays for bulk geometry/query data and transfer ownership when no longer needed. Do not clone the World, entire asset catalog, all geometry or per-frame pose graph for each request. Cache worker-local immutable inputs/acceleration structures by full pinned dependency keys; send bounded changed ranges with a base/version check and resynchronize on gaps. Never reuse unverified stale data. Avoid per-triangle objects, per-instance material clones, and high-frequency temporary allocation/log serialization in hot loops. The World writer still validates exact revision and fences; workers cannot publish. Heavy proof construction, hashing and checks may run off-thread; the serialized commit performs bounded indexed checks and atomic writes on the exact immutable proposal, without synchronous geometry scans or worker waits.

Use seeded random streams derived from stable world/feature/builder identities, not global Math.random or job execution order. Ensure results do not change merely because worker scheduling changes. Test numeric reproducibility and persist any authoritative output that cannot be reproduced reliably.

### 13.3 Runtime resource budgets

- Geometry LODs generated alongside or asynchronously from the same accepted recipe; semantic parts and physical identity remain stable. LOD quality is a rendering parameter, not permission to change object identity.
- HLOD or merged distant geometry, thin instances for repeated static meshes, batching, material/texture reuse and bounded caches.
- Frustum/spatial culling, limited dynamic shadows, adaptive resolution and quality tiers, compressed textures and efficient mesh formats when justified.
- Simplified colliders and navigation; activate detailed physics, animations and perception only within relevant simulation scopes.
- Explicit disposal of meshes, textures, materials, physics bodies, observers, event subscriptions and worker buffers. Enforce shared-resource reference counting.
- Separate visibility, generation, residency and simulation distances; hysteresis and prefetch to reduce thrashing.

Budget scene work on the owning thread: mesh/body creation and disposal, GPU uploads, texture decode/transcode where supported, shader warm-up, scene registration, message ingestion and snapshot extraction. Process a bounded amount per frame by elapsed CPU time and resource counts/bytes; split oversized units upstream and keep old usable resources until replacements are ready. GPU/driver stalls are measured, not assumed away by asynchronous APIs. Coalesce obsolete camera/demand updates; use LOD hysteresis, shared material variants, instancing/merged static geometry, and bounded visibility queries. Do not attach an independently updated Babylon node, physics body or ECS system tick to every semantic part, plant or fracture candidate.

Render at display cadence, simulate active physics/actions at a bounded fixed tick with interpolated presentation, and schedule expensive vision/AI queries at lower configurable rates or on significant changes. Cap physics substeps and body counts, sleep inactive bodies, use appropriate simple static/convex colliders; if the simulation falls behind, report overload and use an authorized safe pause/slowdown rather than unbounded catch-up or silently dropping authoritative effects. Keep rigid-body stepping on the owning Babylon/physics thread initially; move to a worker only after measurements justify the synchronization/latency cost. Keep optical/physics/render representations independent where needed. Coalesce obsolete observations, cap candidate/ray work, preserve coverage and verify freshness at use.

Benchmark real mobile devices starting in M0; a named modest physical smartphone and a desktop reference, documented browser/resolution/quality, representative scene and a sustained streaming workload are mandatory for Stage 1. The initial target is sustained at least 30 FPS on the supported mobile tier (33.3 ms/frame nominal), with tail frame latency and hitch limits as specified in G24, not just an average FPS screenshot. Use measured caps for draw calls, triangles, texture/memory bytes, body counts, queue depth and ready latency. Start with a small quality profile; adjust thresholds from actual measurements with owner review, never silently weaken a failing gate. Track CPU/GPU time where available, main-thread long tasks, input/camera response, allocation/GC indicators, retained/peak memory, worker/transfer cost and thermal degradation. Desktop/emulated throttling is supplemental, not proof of mobile performance. Later milestones repeat G24 with actual actors, animations, dialogue/perception and more demanding scenes. Asset authors receive explicit quality budgets and a profiling harness.

Measure [entry and traversal timing](STAGE_1_WORLD_GENERATOR_PLAN.md#entry-and-traversal-timing) on the same physical G24 profile. Require a usable initial view within budget and a completed route at the prescribed speed, with limits on single and cumulative readiness holds. Frame timing alone cannot establish streaming progress.

### 13.4 Multi-focus residency and simulation activity (N07)

Use bounded demand/lease records from each camera, controlled actor, running action, transition, required upcoming scene and optional prefetch; declare scope/frame, dependency closure, required resource classes, priority, quality, lifetime, budget and owner token. Deduplicate overlapping demands by stable entity/resource identity, retain shared references until all required leases release, and cancel obsolete jobs with fencing. Visibility, physics/navigation readiness, interaction readiness, active simulation and speculative CPU/GPU residency are distinct; camera movement alone does not move an actor or suspend its actions.

Arbitrate hard current interaction and safe traversal first, then required opening/transition readiness, then optional shot quality/prefetch within measured device budgets. Do not evict a required action dependency; choose explicitly permitted quality degradation or suspension/abstract execution with validated semantics, otherwise report resource failure and negotiate. Offscreen action policy is explicit per authorized action: remain active, safely suspend with clock semantics, use a compatible abstract mechanic, or reject unsupported execution. Unloading meshes cannot implicitly advance, stop or complete a plot action. Do not simulate the entire universe.

Gate NS10/NS11: two hard demands of 60 units each under cap 100 must fail or negotiate permitted reduction; a 40-unit alternative may fit. Test camera cutaways, simultaneous separated actors, independent camera motion, canceled prefetch, repeated unload/reload, no lost events and bounded resource growth. Measure resident memory, upload work, queue delay and active simulation cost.

## 14. Scenurgy Studio

Follow the [Studio UX and workspaces](GUI_PLAN.md#8-scenurgy-studio--developercreator-interface) and [milestone scope](GUI_PLAN.md#12-implementation-sequence-and-stage-1-scope). Stage 1 delivers the actual generator-facing Studio, Builder Lab, Theme Lab, public JSON console, inspection and shared visual test workflow; M6 completes advanced authoring rather than starting Studio from scratch.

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

The project-wide directory README, class-based builder and documentation CI requirements in [§0](#fundamental-requirement--comprehensive-english-documentation-and-explainable-code) are normative. Review meaningful documentation alongside code and tests; a generated skeleton or comment count is not sufficient.

### 15.3 Definition of done

Each change must include appropriate tests, strict type-checking, consistent docs/comments, structured diagnostic instrumentation, input/error handling and resource cleanup. Changes to generation or rendering include reproducible visual evidence where applicable. Changes to schemas include compatibility/migration tests. Performance-sensitive changes include measurement. Do not claim tests were run when they were not. Document known limitations and failures. CI enforces type-check, lint, unit/integration and applicable browser tests; no permanent regressions hidden by updating baselines blindly.

## 16. Testing and visual validation

Use Vitest for unit and integration tests from M0. Keep the independent oracles usable by the Playwright browser and visual suites. The [Testing Plan](TESTING_PLAN.md) is the governing executable testing specification: distinguish hard contractual correctness, controlled image regression and reviewed visual plausibility. Its fixture, reporting, coverage and baseline-review rules apply to all implemented subsystems and maintained asset packs.

| Test layer | Examples |
| --- | --- |
| Unit | Constraint intersection, rule precedence, type inheritance, event reducers, seeded randomness, transforms, boundary keys. |
| Property-based | Random valid parameter assignments, malformed input rejection, invariants, stable IDs, no NaN, repeatability. |
| Integration | Asset registration and child resolution, cross-worker planning, transactions, duplicate RPC commands, persistence/migrations, action lifecycle. |
| Browser E2E | Generate a scene, navigate, interact, choose dialogue, save/reload, stream and inspect. |
| Visual | Seeded asset/model views, terrain seams, interiors, poses, animation keyframes, material and lighting regressions. |
| Performance / resilience | Worker cancellation/hangs, stale results, repeated unload/reload, resource leaks, quota failure, mobile frame-time and memory. |

The [narrative stress suite](NARRATIVE_DIRECTOR_STRESS_TESTS.md) is mandatory for the corresponding N01–N08 contracts. Use deterministic scripted director, virtual clock and pinned finite providers first; test actual World commits, runtime barriers, action/authority interleavings, history/knowledge and crash recovery. Then run browser/visual and real device gates where relevant. No model answer or generated screenshot alone proves a scene executed correctly. Track gate evidence in PROJECT_ISSUES.md.

**Cross-subsystem E2E thought experiments:** [docs/tests/](tests/) contains numbered, end-to-end architectural test specifications tracing director requests, semantic resolution, providers, spatial generation, authoritative commitment, runtime actions, feedback and recovery, including counterexamples and proposed repairs. Start with [E2E-001 — The sealed dispatch across the river city](tests/E2E_001_RIVER_CITY_COURIER.md). These are design-level experiments and future executable acceptance fixtures, not evidence of implemented or passing runtime tests. Preserve the focused semantic/narrative stress suites and record issue status in [PROJECT_ISSUES.md](PROJECT_ISSUES.md).

### 16.1 Builder visual harness

Every provider should have deterministic fixtures, minimum/maximum parameter cases, representative styles, infeasible requirements and randomized samples. A preview harness generates models with fixed seed, camera, resolution, lighting and time; capture front/right/back/left orthographic views and a three-quarter perspective view, optional wireframe/LOD/collider/part overlays and animation phase samples.

Use Playwright screenshot assertions for regression in a controlled browser/GPU environment. Pin rendering configuration and wait for an explicit scene-ready signal (assets, shaders, animations and frames settled). Use calibrated per-view tolerances where justified; compare platform-specific baselines only when necessary. Unchanged-output changes must preserve the declared canonical result and reference images within measured noise. Intentional geometry/style changes require independent hard probes and explicit reviewed baseline candidates, not automatic snapshot replacement. Headless software-rendered results may differ from real hardware; maintain separate hardware validation for performance and quality.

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

**Stage 1 spans M0–M3.** Its release includes complex relief and water, settlement streets and plots, houses with usable rooms, furnished interiors, dungeons, natural caves, setting-bound authored assets and parallel streaming. M2's chair and M3's first pair of chunks are internal checkpoints. The generation gateway, static access checks and local browser viewer therefore arrive ahead of the cinematic director in M5. Stage 1 also delivers mandatory builder-owned semantic/optical mapping, attachment/support ports, fracture policy/recipes, LOD and working baseline vision and destruction (G20–G23). M4–M7 still own full action execution, cinematic activation/recovery and further content and quality work. Follow the [Stage 1 work packages and release gate](STAGE_1_WORLD_GENERATOR_PLAN.md#9-implementation-order).

### M0 — Foundation and engineering infrastructure

- [ ] Initialize TypeScript workspace, strict compiler configuration, lint, formatter, CI, unit/integration and Playwright scaffolding.
- [ ] Establish AGENTS.md, architecture docs, ADR process and package boundary checks.
- [ ] Implement GUI Plan U1/UI01: procedural neutral boot/menu shell, shared DOM/vector design primitives, focus/input/accessibility, separate Studio entry, mobile baseline and Babylon preview composition spike.
- [ ] Create a minimal browser client and Babylon adapter; confirm basic PBR rendering and automated screenshot capture. Implement Testing Plan Q01: shared fixture/reproduction/report infrastructure, fast-check, coverage gates, pinned capture profile, explicit readiness and a negative-control failure artifact.
- [ ] Establish OpenTelemetry facade, local Collector/Grafana stack, test traces and cross-worker propagation.
- [ ] Define stable IDs, validation approach, deterministic seed utilities and common result/error types.
- [ ] Establish frame/long-task, worker/transfer and resource counters, a reproducible physical mobile test profile, and the first responsive rendering/worker benchmark (G24).

**Exit:** CI passes; a minimal scene renders and is captured reproducibly; one request can be traced into a worker and back.

M0 additionally establishes the README/link check, the module and builder README templates, and English documentation review policy in §0; include them in CI from the first source directory.

### M1 — World core, semantics and event pipeline

- [ ] Add N03 time-scoped fact/provenance/completeness and authorized genesis/refinement validation; finite history oracle (NS07).
- [ ] Implement typed World state, entity IDs, component/relation store, single serialized commit path, whole-revision validation, writer fencing, atomic event/outcome append and pure reducers (F11; durable storage integrated in M3).
- [ ] Implement native typed entity/relation graph, namespaced vocabulary, type inheritance, property schemas, indexes and revision-consistent projection.
- [ ] Implement typed requirement AST, ranges/enums/capabilities, hard/soft policy, variable ownership/time scope and canonical JSON serialization (F10).
- [ ] Implement TypeScript rule wrappers, JSON parity, scoped rule resolution, existential reference-variable bindings, identity/capacity/cardinality, immutable scoped overlays, guarded supports, bounded expansion and provisional rebuild on retraction/backtrack (F03/F04). Follow S0–S2 in the [semantic layer plan](SEMANTIC_LAYER_PLAN.md#13-implementation-sequence-and-acceptance-tests).
- [ ] Add queries for existing instances, relations and capabilities; tests for unknown versus absent.

**Exit:** shared seat-role and distinctness fixtures match a finite reference enumerator; branch/default rollback matches a fresh solve; local override remains local; event replay rebuilds the same facts; stale snapshot rejected. Stress cases 2–4 are mandatory gates.

### M2 — Asset SDK and semantic generation

- [ ] Validate advertised executable mechanics and bounded unsupported capability handling for N08/NS14; retain F01 and F13 as separate open broader findings.
- [ ] Define package manifest, public SDK, provider metadata, parameter schemas, asset descriptors and mechanic extension contracts. Populate the first exercised vocabulary, guarded rules and provider parameter mappings from the [Semantic Catalog Plan](SEMANTIC_CATALOG_PLAN.md#12-implementation-priorities-and-acceptance-gates); extend coverage with validated providers and mechanics across later milestones. Implement the focused provider roles, optional declarative planning and versioned interface fixtures from the [Builder Architecture Plan](BUILDER_ARCHITECTURE_PLAN.md#13-implementation-sequence-and-deferred-choices).
- [ ] Build independent asset-pack template, local/remote trusted package loading, version pinning and registry.
- [ ] Implement GUI Plan U2–U3/UI02–UI04 first slice: presentation asset schema, trusted neutral/medieval/sci-fi themes and safe fallback, schema-driven Builder/Theme Labs, actual isolated Babylon asset preview, shared capture and reproduction. Fixture-only inventory/character sample stays in Studio.
- [ ] Implement coherent family/provider disjunctions, domain propagation, bounded backtracking, seeded joint sampling, composition and validation. Implement GenerationCoordinator, shared typed variables, iterative prepare/layout/build, specialist feedback evidence and joint verification (F05; S3–S4 in the semantic layer plan).
- [ ] Build standalone preview harness and simple chair/table/door/tool providers; include at least two different providers satisfying one capability. Complete Testing Plan Q02–Q03 with independent geometry/contact/clearance probes, style/seed matrices, four orthographic sides plus perspective, contact sheets, actual agent inspection and explicit baseline approval.
- [ ] Implement worker-safe descriptor transport and Babylon materialization.

**Exit:** adding a compatible provider changes the candidate catalog without core changes; coupled interior/tunnel resolves a shared portal; heuristic failure is not unsatisfiability; invalid assets cannot commit; previews and traces available. Stress case 5 is mandatory.

M2 implements the first documented class-based providers and registry-driven parameter forms, and begins the [Stage 1 starter catalog](STAGE_1_WORLD_GENERATOR_PLAN.md#starter-builder-catalog-mandatory).

### M3 — Persistent spatial world and streaming

- [ ] Implement N02 bounded retry/window and traversal frontier, N06 typed transition edges/frame contracts, N07 multi-focus residency demands; empty-space scope and synthetic budget/motion tests (NS02/NS03/NS10/NS11).
- [ ] Implement local reference frames, spatial indexes, chunk lifecycle, shared ownership and regional plan records.
- [ ] Implement basic declarative spatial layout (point/path/region/simple volume, sparse fields, graph references and typed predicates), spatial queries and shared boundary contracts per [Spatial Layout Plan](SPATIAL_LAYOUT_PLAN.md). Implement scoped context/dependency projections, typed terrain modification ownership, batch equivalence and cache invalidation per [Builder Architecture Plan](BUILDER_ARCHITECTURE_PLAN.md). Implement initial exterior and interior layout providers as packs. Integrate scoped semantic solving, commitment/evidence levels and durable deferred witnesses/reservations (F06; S5 in the semantic layer plan).
- [ ] Implement bounded worker scheduling, stale-branch cancellation, exact whole-revision validation, durable reservation/obligation commitment, writer fencing and atomic idempotency/recovery (F11).
- [ ] Add a simple forest/clearing, terrain, road/river boundary continuity, building placement, cross-chunk entity and lazy interior generation.
- [ ] Complete the Stage 1 release fixtures with composed terrain relief, an actual city street/parcel network, accessible multi-floor houses, cave and dungeon geometry, and scoped authored content. Drive them from director JSON through the same public gateway as the browser.
- [ ] Implement mandatory builder construction/optics, attachment/support, fracture and provider LOD contracts plus working baseline synthetic-eye perception and transaction-backed damage/rigid-body fixtures (Stage 1 G20–G23). Start the SDK contract in M2; finish the runtime and verification in M3.
- [ ] Implement IndexedDB journal/snapshots, package manifest retention, safe-point save slots and reload/export/import.
- [ ] Complete GUI Plan U4–U5/UI01–UI07: polished player generator shell, genuine readiness/loading, settings, save/restore, separate functional World/Builder/Theme Labs and real diagnostics, GUI-inclusive G24 and verify:stage1. No general gameplay or live player-character dependency.
- [ ] Complete Testing Plan Q04–Q05 for Stage 1: executable gate manifest, property/recovery and composition suites, inspected visual artifacts and coverage; preserve later-stage scope distinctions.
- [ ] Pass Stage 1 G24 on the selected physical mobile tier, including concurrent generation, vision, fracture, LOD switching and repeated streaming/restore with bounded memory and responsive input; preserve G01–G23 correctness.

**Exit:** neighboring chunk orders preserve boundaries; impossible future room guarantees are rejected before facade commitment; reserved parcels survive save/load; concurrent count queries, stale workers and crash/retry cannot duplicate facts. Stress cases 6, 7 and 14 and the applicable [SL01–SL10 regression gates](SPATIAL_LAYOUT_PLAN.md#7-implementation-scope-and-regression-gates) are mandatory; use a vertical/cross-frame fixture as well as an exterior layout.

M3 also ships all ten [generation presets and three input modes](STAGE_1_WORLD_GENERATOR_PLAN.md#generation-entry-and-ten-release-presets), including bounded text-to-requirements translation, full structured spatial editing, offline preset/form paths and the starter builder catalog. The [Stage 1 release command](STAGE_1_WORLD_GENERATOR_PLAN.md#9-implementation-order) checks G01–G24, Q01–Q05, GP01–GP05, UI01–UI07, MAT01–MAT08 and each required companion assertion. It requires the matching physical-device report and reviewed visual evidence. Baseline promotion is a separate maintenance command.

### M4 — Interactive simulation and semantic parts

- [ ] Implement N04 choice/control epochs and deterministic effect ordering, N06 physical transition mechanics and N03 minimal knowledge/disclosure and authorized abstract-effect fixture; interruption tests (NS03/NS04/NS07/NS08/NS15).
- [ ] Implement action lifecycle, scheduler with start/running/success/condition barriers, reservations, cancellation, actor control and simulation clock (F10).
- [ ] Implement semantic part queries, placement, door behavior, navigation and simple physics.
- [ ] Add GLB-based rigged characters, locomotion, gaze, sitting, gripping and pickup/drop.
- [ ] Implement inventory state and an extension-pack mechanic proving the public mechanics API. Integrate basic functional inventory/equipment GUI, actual animated avatar and authorized commands per GUI Plan UI08; no preview mutation of World.
- [ ] Add director-authorized ambient NPC actions and structured perception queries. Extend the Stage 1 baseline to animated character perception using the [semantic vision plan](SEMANTIC_VISION_PLAN.md#10-implementation-order-and-regression-gates): actual eye pose, optical surface hits, partial occlusion, filtered recognition, tick/coverage validity and bounded scheduling; validate worker/reference parity if using a worker.

**Exit:** a hero walks to a tavern, opens a door, sits and picks up an object through general mechanics; interruption and save barriers behave correctly.

### M5 — Cinematic runtime, protocol and player choices

- [ ] Implement N01 bootstrap/activation/preroll barriers, N05 durable director decisions/outbox and matching save checkpoint, N08 bounded negotiation; scripted NS01/NS09/NS13/NS14 before actual LLM.
- [ ] Implement action groups, synchronized gestures, dialogue presentation, cameras and shot transitions.
- [ ] Establish bidirectional RPC, schema discovery, validation, idempotency, cancellation and reconnect.
- [ ] Add scene requests with explicit commitment scope/evidence, structured feasibility feedback, director observation, action graphs and narrative checkpoints (F06/F10).
- [ ] Add player choices and continuation with stale/duplicate validation; integrate subtitle/dialogue, choice, waiting/recovery and input lease UX per GUI Plan UI09.
- [ ] Integrate filtered character perception and attributed knowledge into director/dialogue context; exercise the scripted gaze → observation → authorized reaction fixture (V11/V13) before live LLM.
- [ ] Integrate a scripted director fixture before connecting an actual LLM; then test live director orchestration.

**Exit:** complete the reference tavern scenario below through the same protocol, including a choice, a failed/adjusted request, event traces and safe save/reload. Stress cases 12–13 must distinguish static prerequisites from actual temporal outcomes.

### M6 — Studio, quality and content expansion

- [ ] Exercise expanded narrative cases with real packs and measured multi-focus/readiness budgets as supported (NS02–NS06/NS10).
Studio starts as a small harness in M0/M2 and grows continuously; this milestone completes the integrated editor/diagnostic workflows.

- [ ] Add full Studio inspectors, requirement/rule editor, semantic field tools, free-flight, command console and exportable fixtures.
- [ ] Extend Stage 1 provider-owned LOD, baseline instancing, adaptive quality and real-device performance gates with HLOD, richer adaptive thresholds and more demanding measured workloads.
- [ ] Expand asset packs with varied biomes, caves/dungeons, towns/cities, fantasy and science-fiction content.
- [ ] Add modular ships, moving interior reference-frame tests, richer animation and procedural character experiments.
- [ ] Establish visual quality and performance gates for published packs.

**Exit:** content authors can independently develop, inspect, test and publish packs; agreed mobile performance targets are demonstrated on named devices.

### M7 — Future gameplay and platform evolution

- [ ] Full direct-control lease handoff, free exploration, vehicle/portal traversal and offscreen abstraction gates before exposing those features (NS03–NS06/NS08/NS11/NS15).
- [ ] Expand the M4 basic inventory GUI into full inventory/character/journal/map, travel, bounded direct player control, combat, vehicles and broader interactions; GUI Plan UI10 and community customization trust gates.
- [ ] Richer procedural characters, clothing, faces, retargeting and motion generation.
- [ ] Optional autonomous NPC policy, simulation LOD and offscreen progression.
- [ ] Destruction, damage and fracture providers: extend the Stage 1 prepared-fracture graph and validate full action-integrated behavior, local damage, partial/complete structural failure, rigid-body adapter, persistence and cross-chunk gates in the [Destruction Plan](DESTRUCTION_PLAN.md#10-implementation-sequence-and-verification-gates). Reuse the verified Stage 1 glass, furniture and wall fixtures; expand only after the shared mechanic is proven.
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

See the [central project issue register](PROJECT_ISSUES.md) for current status, resolutions, cross-subsystem references and verification gates. The following table summarizes architectural risks and does not maintain independent issue statuses.

| Risk | Mitigation / required spike |
| --- | --- |
| Semantic model becomes a universal solver with uncontrolled complexity | Small typed AST; indexed rule worklist; bounded expansion and search; provenance; native graph and cooperating parameter/geometric solvers. |
| Rule overrides and unknown facts become ambiguous | Explicit scope/precedence, completeness markers, guarded supports, deterministic rebuild and conflict tests; no implicit hard-constraint relaxation. |
| Deferred generation makes a promised scene impossible | Sufficient feasibility evidence at declared commitment scope; durable reservations and explicit pending statuses. |
| Coupled builders disagree or deadlock | Coordinator-owned shared variables, bounded iterations, typed evidence and joint verification. |
| Parallel generation breaks continuity or duplicates entities | Canonical boundary records, durable reservations, whole-World revision CAS, writer/job fencing and atomic command outcomes. |
| Save compatibility breaks when packs evolve | Version/hash pinning, historical availability, migrations and deterministic recipes or stored artifacts. |
| Action/animation composition becomes bespoke | General action scheduler, semantic contact frames, shared mechanics, interrupted-action tests. |
| Realistic procedural humans and complex motions are too costly | Standard rig and GLB first; isolated procedural character/motion research. |
| Mobile CPU/GPU/thermal limits | Real-device benchmarks, worker budgets, adaptive quality, LOD, bounded residency and resource disposal. |
| Arbitrary remote asset code compromises client | Trusted packs first; sandbox and permission design before community execution. |
| Telemetry overhead or data leakage | Configurable high-detail modes, sampling, batching, redaction, bounded metrics and exporter failure isolation. |
| LLM emits infeasible or duplicate commands | Strict schemas, capability discovery, revision checks, idempotency and structured feedback. |

### 20.1 Decisions to make before freezing the corresponding APIs

- Native graph/index representation, supported constraint operators and solver backends; measure against representative graph sizes and bounded fixtures.
- Canonical rule AST and concrete representations for the adopted reference binding, cardinality and guarded-rebuild semantics, override precedence tables, constraint expressions and director-facing JSON Schema; use ordinary rules and selectable type alternatives for coherent families, as specified in the semantic layer plan.
- Asset SDK descriptors for geometry, advanced Babylon materials, animations, custom mechanic registration and compatibility; avoid freezing without multiple providers.
- Spatial field resolution/units, regional planning algorithm, terrain/cave representation, cross-frame navigation and boundary commitment protocol.
- Concrete action tick rates, scheduling/schema details, animation synchronization and physical checkpoint implementation within the adopted F10/N01/N04 lifecycle and ordering contracts.
- Persistence journal/snapshot storage, atomic recovery, historical package retention and implementation of the adopted N05 director outbox/checkpoint handshake.
- Concrete browser/device support matrix, graphics fallbacks, resource/performance budgets and CI visual environment.
- RPC wire schema, transport, authentication, resume strategy and director command/action DSL.
- Trusted package distribution and eventual security model for untrusted extensions.

The six semantic repairs and all eight narrative repairs in section 2 are no longer open architectural choices. The seven remaining F findings and unrelated project risks retain their own statuses; consult [the central issue register](PROJECT_ISSUES.md) before extending the relevant APIs. Implementation, benchmark and runtime validation remain outstanding.

Use small ADRs to record alternatives, experiments, chosen policy and consequences. The owner-approved constraints in section 2 take precedence over a proposed implementation detail elsewhere. Keep this plan updated as decisions and vertical slices become real; it is not evidence that any implementation exists.

---

**First release principle:** prove that a believable, persistent and interactive world can be directed through generic semantic requirements and reusable mechanics. Expand content breadth only after the engine contracts work end to end.
