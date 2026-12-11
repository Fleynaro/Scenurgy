# Scenurgy — Goal-driven generation and compositional resolution

**Status:** Owner-approved architectural direction, 2026-12-11. The [Stage 1 migration](GOAL_DRIVEN_MIGRATION.md) is in progress. Full GD01–GD06 verification is pending. This contract refines the [Engine Plan](IMPLEMENTATION_PLAN.md), [Semantic Layer](SEMANTIC_LAYER_PLAN.md), [Catalog](SEMANTIC_CATALOG_PLAN.md), [Builder Architecture](BUILDER_ARCHITECTURE_PLAN.md), [Spatial Layout](SPATIAL_LAYOUT_PLAN.md) and [Stage 1](STAGE_1_WORLD_GENERATOR_PLAN.md). Track P20 in [Project Issues](PROJECT_ISSUES.md). Existing authority, evidence, deterministic streaming, performance and temporal invariants remain normative.

[Rule and specialist refactor](GOAL_DRIVEN_MIGRATION.md#rule-and-specialist-refactor--2026-12-12) maps the eleven implementation decisions to source, production paths, checks and remaining installation limits.

## Purpose and minimal model

[Inspecting the accepted plan](../apps/client/player/inspector/README.md) follows the original goals through the selected expansion and predicate checks to the committed owners. A locally satisfied slot can explain an activation even when it adds no new role.

**Fundamental director freedom requirement (MANDATORY): The director may specify any characteristics of the future world at any level of abstraction, from global distributions to precise details of individual objects. Everything left unspecified is chosen autonomously by the engine within the given context, rules and constraints.**

The director may combine coarse intent with sparse exact pins, named exceptions, bounded counts, ranges, densities, distributions, relationships, and scoped rules at any depth. No mandatory world hierarchy or pre-enumerated list of ordinary objects, coordinates, or connections may be imposed on the director. Unknown or omitted is not zero, prohibition, or a demand to fill every gap: exactly two isolated houses in a field must remain two, while a dense residential region may need the engine to choose many houses. Explicit hard constraints and committed facts are preserved; replaceable defaults and preferences guide only free choices. Accept open-ended intent through extensible vocabulary; report unsupported requirements, contradictions, and exhausted budgets honestly. This is a requirement on expressiveness and autonomous completion, not a promise of unlimited content or computation.

A goal can constrain an aggregate, a distribution, an absence, or an entire bounded collection, not merely the existence of one role. Derive missing multiplicity and structure from the active requirements and context; combine inferred and authored roles under the same identity and capacity policies. The solver must keep the unchosen count, role binding, provider and layout decisions open as needed, and consume specialist prerequisites and evidence before final commitment. Closure over a fixed pre-expanded role list is insufficient. The requirement applies inside a single generation attempt now; broader runtime extension retains the existing World authority and milestone contracts.

Apply the [generalization protocol](tests/GENERATION_GENERALIZATION.md) to prevent neural-network-style overfitting. Keep examples and held-out requests independent from installed policy. Demand evidence for a new combination and its impossible neighbour. A failed prediction should identify a missing primitive, capability or feasibility condition, with the next challenge chosen independently of its repair.

The director specifies what should be true; the engine discovers ways to make it true. A goal is an unsatisfied instance of an existing typed constraint or existential obligation in the provisional generation session. It is not a fourth fundamental semantic entity, a new public DSL, an imperative command, an LLM prompt or an authoritative World fact. Keep Entity, Constraint and Rule, the existing catalog, solver, coordinator and SDK. Existing public requests normalize to the same IR; extend its versioned schema only where bounded existential effects or typed capability/prerequisite declarations are not already expressible.

| Item | Meaning |
| --- | --- |
| Root | Explicit request constraint or pinned committed fact; cannot be weakened by search. |
| Goal | Grounded or symbolic typed requirement, including existence, relation, cardinality or spatial predicate; carries scope, strength, evidence tier and supports. |
| Rule | Guarded typed pattern deriving facts/requirements/defaults with independent support and lexical bindings. |
| Satisfier | Existing eligible entity/relationship/evidence, authorized fresh candidate, or registered implementation offer that can realize a goal under prerequisites. |
| Alternative | Candidate decision with parameter domains, identity/reuse policy and AND prerequisite goals; multiple alternatives form an OR choice. |
| Witness | Actual evidence for the selected joint realization at the required scope and revision. |

Distinguish a semantic capability declaration (eligible for consideration) from its realization (independently checked). Do not invert an arbitrary implication; declare a satisfier's effect signature and applicability explicitly. Prefer minimal meaningful capability interfaces to a class per combination; concrete types remain useful for hard requests and genuine construction knowledge.

## Responsibility and dependency boundaries

- Semantic knowledge: pack-owned, versioned types, properties, relationships, guarded rules and satisfier metadata, using the existing catalog. Can run without Babylon, meshes or a particular scene parser.
- Semantic solver: scoped goal agenda, role discovery/creation authority, shared bindings, constraint propagation, branch-local alternatives, precedence, search, independent support tracking and diagnostics.
- GenerationCoordinator: owns the attempt; derives specialist jobs from active goals and their declared dependencies; schedules bounded worker jobs and coupled components, integrates results, requests joint verification and commits through World. One trusted installation can serve many compositions, not one coordinator implementation per preset.
- Geometry/spatial/material specialists: solve reusable scoped mathematical subproblems and return transferable offers, local descriptors, typed prerequisite requests, variable restrictions and evidence. No arbitrary World mutation or full director IR recognition. A provider may contribute declarative semantic knowledge separately; do not conflate this with mesh construction.
- World: authoritative facts, commitments, identity, revisions, reservations and events. Only checked atomic publication changes truth. Rendering, physics activation and streaming are projections with their own readiness.

A provider's registered effect can be implemented by a local composite algorithm if it genuinely solves that reusable domain. A stair solver, watershed solver or junction solver is appropriate; a solver for exactly the five entities in one demo is not general support. Keep the existing capability offer registry, specialist graph and evaluator ports where they fit; extend rather than duplicate them.

## Satisfier discovery and composition

Index registered effects by operation/capability, argument type/interface, scope, setting/edition and version. Match type variance and typed argument domains according to the existing schema, not string labels. A trusted pack may offer a constructive implementation with an explicit bounded prerequisite template, fresh role slots, typed variables and evidence contract. Use ordinary rule/constraint expressions for prerequisites, parameter domains and applicability; no arbitrary recursive provider invocation. Existing compatible entities are candidates with actual scope and capacity checks. A provider can offer multiple candidates, and multiple providers may compete. Eligibility is not proof; a closed finite enumeration can support a refutation, an open or sampled domain cannot.

Illustrative, non-API syntax:

```text
FunctioningDrinkVenue(v) AND staffedPolicy(v)
  => normally ensure worker:DrinkServiceWorker in v
AssignedWork(worker, job)
  => requires WorkInterface(worker, job)
DrinkServiceJob(job)
  => requires ServingCapability(job)
SeatedWork(worker, station)
  => requires SeatFor(worker, station)
SeatFor(worker, station)
  => requires compatible support, reachable interface, usable clearance
```

A bartender or an eligible service robot can satisfy a service-worker goal; a counter, table or purpose-built dispenser may supply a compatible interface when the service policy permits. A bench can satisfy multiple seat goals if its measured capacity and contact slots permit. Empty/abandoned venues need not create staff, and Stage 1 only requires static supported roles and facilities, not execution of future character actions. Explicit bartender, named individual or particular chair constraints cannot be replaced by a functional approximation. Scope/relationship joins prevent using a seat from an unrelated room. The same rules apply to other venues or work settings where their guards actually hold; do not assume every chair belongs beside a table.

For accessible inter-level connection, offer stairs, ramp or lift only when the explicit movement profile, era, geometry and static/temporal evidence contracts permit. A stair that does not fit rejects that arrangement, not the goal; search a compatible alternative or adjusted plan. An explicitly required stair cannot be replaced by a lift. A lift requiring runtime action cannot falsely prove a continuous static walk route.

## Bounded joint resolution

1. Admit input via the existing gateway; pin World revision, catalog, authority, scope, seed, evidence tier and budgets. Seed the provisional agenda with root requirements; retain authored constraints unchanged.
2. Run guarded rule expansion and propagation. Normalize each existential role into F03 typed slot/reuse/identity/capacity/distinctness constraints; authorize fresh candidates only within the granted genesis envelope. Deduplicate canonical goal keys (normalized predicate, bound or canonical symbolic arguments, scope/frame, applicable evidence tier and identity slots). Keep distinct supports, strengths and provenance; do not merge merely similar goals or separate requirements that share an entity.
3. Match rules against scoped existing and provisional bindings, including derived roles. A new supported relation requirement can enable a subsequent positive match without becoming World evidence or satisfying a geometry check. Three-valued guards and scoped defaults obey F04; do not activate unproven guards except under an explicit branch assumption.
4. For an unresolved goal, propagate and select a small promising frontier (e.g. constrained variables first). Discover eligible satisfiers lazily. Rank compatible existing candidates and authorized fresh offers using authored reuse policy, preferences, cost and deterministic keyed tie-breaks. Branch over OR choices; add each choice's AND prerequisites as ordinary obligations. The same entity can satisfy several goals only if all identity, sharing, capacity and joint constraints permit.
5. Compile active specialist demands into the shared dependency graph. Each job has a stable operation/scope/operand key, shared variable IDs, pinned evidence and resource budget. Run ready independent jobs; use bounded iteration for coupled components. A local specialist may emit alternative proposals, prerequisites or constraints via typed data. Validate those against allowed capability/authority and reinsert into the same agenda; no hidden builder-to-builder semantic control flow.
6. On feedback, narrow domains or reject an exact branch under the stated assumptions; accept a proven cut only at its justified scope. Rebuild the bounded provisional graph on backtracking, default defeat or invalidated evidence, dropping unsupported derived roles, goals and jobs. Retain independent supports. Unknown results, unsupported provider and exhausted work are not proofs of infeasibility.
7. Terminate when all required goals have verified witnesses at the requested commitment scope or return classified conflict/unsupported/unresolved. Check all hard requirements against the combined proposed post-state and actual geometry. Respect F06 only for explicitly permitted deferred groups, and F10 for temporal actions. Commit atomically through F11; canceled or failed attempts publish nothing.

Keep the closure bounded by canonical deduplication, explicit scope, positive strata or monotone worklist where sound, and counters shared across all branches and retries (generated roles, rule firings, agenda items, candidate visits, depth, specialist iterations, geometry samples, memory, elapsed time). Detect repeated obligation signatures under unchanged assumptions and no progress; do not invent facts to break cycles. Reject unsupported recursion through negation/defaults; recursive generative rules require a measurable decreasing bound or explicit bounded cardinality/depth. Acyclic first implementations are legitimate but report unsupported cycles rather than silently dropping them. Use worker-local sessions, indexes, lazy matching, batch feedback and existing deterministic seeds; no global recomputation per frame, no unbounded theorem prover or whole-world grounding. F04 bounded rebuild is sufficient until profiling proves incremental maintenance necessary.

Trace root -> derived goal -> supports -> candidate -> prerequisites -> specialist witness/rejection -> outcome using stable IDs and existing OpenTelemetry spans/counters. Aggregate telemetry without sensitive prompt or per-entity cardinality blowups; detailed reproducible diagnostic reports may retain authorized provenance. Report unsupported operations and the first unmet goals, alternatives considered, why rejected, remaining unknown and the actual work budget. Never report success based solely on a provider assertion.

## Stage 1 migration

The stage-1 branch review found a promising existing typed solver, relation composition, provider-offer registry and specialist graph, but finite recognizers for hall, crossing, river-site and furnishing. Reuse these algorithms and independent geometry checks; extract reusable operation-level ports. Replace exact scenario-wide request parsing with common goal expansion and dependency planning. Move knowledge into pack rules/typed satisfier metadata; derive required roles with authority instead of requiring a pre-expanded list. Keep bounded reference adapters clearly marked and isolated only until migrated; they cannot satisfy GD or general release gates. First integrate furniture/access on the public coordinator (T04/T05g), then routes, settlement and underground; no new scene-specific production coordinator to reach a preset count. Presets remain input data.

## Acceptance gates

**Mandatory cross-cutting discriminator for GD01–GD06: autonomous completion at mixed abstraction levels.**

Use the same production pipeline and installed rules/providers for all of these acceptance cases, without a scene recognizer, prompt expansion into a hand-authored list of ordinary objects, or new core case per combination:

- An isolated field with exactly two houses, no coordinates for either, and no additional buildings allowed. Preserve the exact count and demonstrate automatic placement and terrain completion without inventing a settlement.
- The same scope with a bounded high housing density or a count range, not a list of houses. Derive the required multiplicity and feasible placement from the registered metric and context. A density value must have defined units/denominator; do not substitute a fixed count for every scope.
- A settlement with an authored river and a few pinned landmarks, a regional style/default, and a deliberately different named building or part. Infer ordinary buildings, parcels, appropriate infrastructure and demanded contents from applicable rules and aggregate requirements, preserve pins and scoped exceptions, and check the final counts, density, containment, and connectivity as applicable. Include a smaller room-scale case using the same semantic mechanisms.
- A negative control with incompatible hard marks or impossible capacity, and a missing-provider control. Neither may silently weaken requirements, create forbidden content, or report a completed witness. Vary seeds, scope sizes, role names and order; independently inspect the generated state and actual geometry, not just the expanded input.

All gates below are mandatory for Stage 1 within its static supported capabilities. Execute actual public production entry points with real registered packs, same eligible lock for composition variations, independent geometry/semantic witnesses and deterministic bounded work. Unit fixtures supplement, never replace, these cases.

| Gate | Required discriminator |
| --- | --- |
| GD01 — Goal closure | Request only a bounded high-level static facility/functional goal (e.g. equipped dining/work area) without enumerating its derived seating, compatible surfaces or access constraints. At least two distinct rule stages derive new roles/requirements and consume earlier results; satisfy joint geometry and record complete provenance. Changing a guard removes its obligations; independent support survives. A non-authorized fresh role is refused. |
| GD02 — Substitution and extension | The same rule works for table/chair and work surface/bench or other meaningful compatible substitutes. Register an independent new provider via the normal manifest/SDK in a newly pinned catalog; no edits to core, unrelated rules or peer providers. Actual capacity, scope and geometry decide success; an explicitly pinned chair cannot be silently replaced. |
| GD03 — Novel composition | One production gateway, coordinator and applicable lock handle multiple stations, shared/independent seats, multiple connected spatial features, renamed/reordered roles and a novel nested context. Do not require exact preset-wide bounds/counts/topology or duplicate scene handlers. A scoped negative case cannot borrow evidence from a neighboring context. |
| GD04 — Feedback and alternatives | Force one eligible realization to fail geometrically (e.g. unusable clearance), then find a different valid offer/arrangement under the same original goal. Also test explicit hard implementation, all candidates soundly refuted, missing provider and finite budget exhaustion; distinguish their outcomes. Rejected branches leave no facts, jobs or reservations. |
| GD05 — Bounded compositional work | Run growing but bounded chains, duplicate independent supports, cyclic/unproductive requirements, open evidence and repeated schedules. Assert deterministic outcome, cumulative resource limits, cancellation/one-worker progress, independent support rebuild and no fake proof from requirements. Compare small closed domains to exhaustive enumeration. |
| GD06 — Architecture review | Each relevant PR/task report passes the [main plan's mandatory anti-specialization review](IMPLEMENTATION_PLAN.md#mandatory-anti-specialization-review--how-to-detect-architectural-drift). Show at least two distinct uses and a negative case, actual independent extension evidence where applicable, no unexplained core edits or scene-specific production dispatch. Release audit maps GD01–GD05 to reproducible reports and checks that every required preset uses the common path. |

A test-only mock satisfier, fixed screenshot or a manually authored complete role list is not evidence that goal expansion and general orchestration work. Do not claim universal support beyond installed, verified capabilities. These gates add to, not replace, all existing release checks.
