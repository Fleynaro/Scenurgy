# AGENTS.md — Scenurgy

These instructions apply to the entire repository, including maintained asset packs. Read [the engine architecture and implementation plan](docs/IMPLEMENTATION_PLAN.md) before architectural changes. It is a draft roadmap, not a claim that its proposed interfaces already exist. Preserve owner-approved invariants; record significant deviations in an ADR and explain them to the owner.

## Required project documents

- [IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md): governing architecture, owner-approved invariants and milestones.
- [TESTING_PLAN.md](docs/TESTING_PLAN.md): executable testing, independent geometry/semantic probes, provider fixture matrices, agent visual review, baseline policy, coverage, reproducibility and Q01–Q05; mandatory from Stage 1.
- [Visual reference gallery](docs/images/README.md): expected visual qualities and inspection targets; review before implementing or accepting generation providers. External references are not runtime assets or test evidence.
- [MATERIALS_PLAN.md](docs/MATERIALS_PLAN.md): reusable PBR/material providers, stable part/slot bindings, substance versus appearance, design sets and exceptions, Babylon graph validation, resource budgets and MAT01–MAT08.
- [SEMANTIC_LAYER_PLAN.md](docs/SEMANTIC_LAYER_PLAN.md): normative semantic and generation contracts.
- [WORLD_ENTITY_ECS_PLAN.md](docs/WORLD_ENTITY_ECS_PLAN.md): companion design for entity identity, semantic types, component composition, capability/mechanic contracts and ECS; validate proposed API and storage choices before freezing.
- [BUILDER_ARCHITECTURE_PLAN.md](docs/BUILDER_ARCHITECTURE_PLAN.md): focused provider roles, composition, versioned interfaces, bounded context/dependencies, batching, caching, and B01–B14 verification gates.
- [SPATIAL_LAYOUT_PLAN.md](docs/SPATIAL_LAYOUT_PLAN.md): basic declarative spatial requirements, frame-aware shape/field/graph contracts, chunk boundaries and spatial regression gates.
- [PROJECT_ISSUES.md](docs/PROJECT_ISSUES.md): central issue register, current statuses, fixes and verification evidence. Consult before changing an affected subsystem; update whenever discovering a problem or changing its resolution status.
- [SEMANTIC_LAYER_STRESS_TESTS.md](docs/SEMANTIC_LAYER_STRESS_TESTS.md) and [NARRATIVE_DIRECTOR_STRESS_TESTS.md](docs/NARRATIVE_DIRECTOR_STRESS_TESTS.md): counterexamples and regression specifications. Proposed repairs that are not approved in the normative plans must not be treated as adopted decisions.

- [SEMANTIC_VISION_PLAN.md](docs/SEMANTIC_VISION_PLAN.md): proposed observer-relative vision, optical surface queries, recognition, tick snapshots, bounded workers and V01–V13 gates; never equate collision or hidden truth with recognized visibility.

## Architecture

- Scenurgy is a general-purpose high-level game and cinematic engine. Universality, flexibility and simplicity are governing requirements: prefer reusable composable primitives, algorithms and extension contracts over hardcoded story-, genre- or asset-specific behavior. Do not impose permanent architectural limits merely because initial implementation coverage is narrow. Identify missing capabilities explicitly; preserve physical feasibility, authority, committed facts and resource budgets.
- The single-player client owns World state and simulation. The director supplies intentions and controls narrative progression; it does not override physical constraints or committed facts.
- Keep logical World separate from Babylon.js runtime objects. Reuse Babylon.js capabilities rather than reimplementing rendering, physics or animation unnecessarily.
- Distinguish commands, running actions, immutable domain events and presentation. All durable state mutations go through the authoritative event/transaction pipeline. Restore must not replay historical side effects.
- Use a native typed TypeScript entity/relationship graph. Entity, Constraint and Rule are the three fundamental semantic concepts. Do not introduce an external semantic graph standard, a separate template engine or a fixed universal profile vector. Coherent families are ordinary guarded rule alternatives; context is extensible typed properties and relationships.
- Director JSON and trusted TypeScript authoring combinators must normalize to one validated semantic IR. Rules derive obligations; the solver propagates domains and jointly searches compatible bindings, families and parameter assignments. Never execute arbitrary director-generated code, silently weaken hard constraints or confuse search exhaustion with proven infeasibility.
- Resolve shared semantic roles as typed reference variables with explicit reuse/new, identity, capacity and scope constraints (F03). Rule supports do not define entity identity. Use immutable roots and scoped overlays, guarded derivations, provenance and reversible search; V1 rebuilds bounded provisional state when assumptions are invalidated (F04).
- GenerationCoordinator owns bounded joint planning, shared variables and iterative specialist feedback (F05). Distinguish validated witnesses, proven cuts under assumptions, exact rejected assignments and unknown results. Validate the joint plan before commitment; heuristic failure is not proof.
- Distinguish committed facts, provisional choices, durable deferred obligations/reservations and independent asset residency. Future promises need sufficient feasibility evidence at their declared scope; pending goals are not satisfied facts. Defer materialization independently of solving (F06).
- Static generation may assign only authorized provisional decisions and initial state. Existing facts and runtime observations are read-only to generation; future state changes require director-authorized actions with actual lifecycle/condition barriers and events (F10).
- Concrete builders and content belong to independently deliverable asset packs. Core may depend on SDK contracts, not concrete providers. Packs may extend semantics and mechanics only through public, versioned interfaces.
- Follow the builder companion: split providers by cohesive algorithms, not style variants or tiny helpers; use declarative dependencies and the existing coordinator, never synchronous nested worker waits. Verify typed cross-pack ports, shared variable ownership and composed spatial operations. Use bounded immutable context with complete query/dependency fingerprints; batches and caches must preserve per-key identity and semantics, and cache hits never bypass F11 or actual verification.
- Use the shared spatial value types and semantic predicates for exterior and interior layouts; no separate sketch rule engine or fixed spatial hierarchy. Keep planning scopes independent of streaming chunks, assign canonical shared boundaries and stable feature owners, and validate SL01–SL10 as applicable. Use specialized providers and local grids/voxels where helpful.
- Workers return proposals and evidence; they do not directly mutate World. Bound concurrency, preserve chunk continuity, reject stale results, and use deterministic seeds and stable IDs. Respect committed generation decisions and versioned asset dependencies.
- V1 uses parallel preparation and serialized authoritative commitment with exact whole-World revision validation, timeline/writer/session/job fencing and atomic durable command identity/outcome records (F11). Reject stale or canceled proposals and retry from fresh inputs within budget. Do not implement fine-grained concurrent merges as a silent replacement for this contract.

- N01–N08 are adopted architecture requirements; see [engine plan](docs/IMPLEMENTATION_PLAN.md), [ADR](docs/adr/0001-narrative-execution-and-continuity.md) and [narrative gates](docs/NARRATIVE_DIRECTOR_STRESS_TESTS.md). Do not require a planet or generate an entire universe for scene entry. Separate static commitment, runtime readiness and actual setup/action barriers; preserve committed facts on activation failure (N01).
- Keep exact-revision F11; bound retry and authorized safe planning windows, prioritize reachable frontier, enforce traversal readiness and resume/fail safely on expiry (N02). Use typed transition mechanics across frames with pose/velocity/contact semantics and actual crossing events (N06). Combine residency demands from actors, cameras, actions and destinations within budgets; unloading is not an implicit simulation policy (N07).
- Separate truth, director intentions, attributed knowledge/belief and player disclosure. Time-scoped genesis/refinement must respect complete history and causal provenance. Offscreen outcomes require authorized checked mechanics, never automatic generation rule effects (N03).
- Fence exclusive control-channel handoffs and choice contexts by epoch, check authority at effect time and use deterministic tick ordering and explicit disconnect policy (N04). Persist director decisions/outbox before dispatch, reconcile command outcomes and match checkpoints with client timeline/cursor; never regenerate a committed decision as a retry (N05).
- Bound narrative repair and distinguish capability gaps, contradictions, exhaustion, stale results and runtime failure. Only the director may authorize revised hard requirements; no infinite re-prompt loop or fake readiness (N08).

## TypeScript and code quality

- Use strict TypeScript. Prefer precise domain types, discriminated unions, readonly boundaries, exhaustive handling and runtime validation for external data. Avoid unjustified any, casts, non-null assertions and compiler suppressions.
- Keep modules small and cohesive. Separate algorithms, orchestration, contracts and adapters. Do not create monolithic files or accumulate one-off conditionals to fix narrow examples.
- Prefer general mechanisms and meaningful abstractions, but avoid adding layers or entities without demonstrated responsibilities.
- Preserve existing user changes and established conventions. Do not silently change public contracts or save formats; document compatibility and migrations.

## Meaningful comments — mandatory

- Write English TSDoc for classes, interfaces, fields, methods and functions, including internal helpers where meaningful. Document **every parameter** and return contract. Explain units, ranges, ownership, nullability, side effects, invariants and failure conditions where relevant.
- Explain WHY an operation, type, algorithm, or non-obvious decision exists. Document mathematical reasoning and coordinate conventions.
- For complex algorithms, explain each meaningful branch, including if/else, fallback, validation, boundary handling, cancellation, concurrency and recovery paths. Explain what case the branch protects against and why the chosen behavior is correct.
- Do not merely restate obvious syntax or write filler comments. Keep comments synchronized with implementation.

## Tests and visual validation — mandatory

- Add or update unit and integration tests for every meaningful behavior change. Cover success, failure, boundary cases and relevant regressions. Prefer property-based and deterministic tests for procedural algorithms.
- Use Playwright for browser end-to-end and visual regression tests. For builders and rendering changes, capture reproducible screenshots with fixed seeds, cameras, lighting and readiness conditions; inspect the actual visual output and correct defects. Preserve useful visual evidence.
- Check semantic parts, geometry validity, colliders, interactions, resource budgets, determinism, disposal and LOD consistency where applicable. Screenshots do not replace these assertions.
- Test event replay, save/load, rule conflicts and overrides, concurrent generation, stale revisions, cancellation and cross-chunk continuity when changing those systems.
- Execute the narrative regression gates corresponding to N01–N08 before claiming the affected feature works; use scripted director, virtual-clock race/crash schedules and actual runtime readiness checks before LLM integration.
- For every changed visual provider, run its targeted fixture matrix, render four canonical orthographic sides plus perspective (or appropriate location views), OPEN the actual PNG/contact sheets with an image-capable tool, inspect and fix defects, then rerun and inspect. Use independent hard probes for support, forbidden collisions, clearances, actual semantic bindings and applicable budgets. A path or passing pixel diff alone is not visual review. If images cannot be inspected, report review pending.
- Use the shared fixture runner and report/repro protocol, preserve minimized failing inputs/seeds/schedules, enforce coverage and applicable gate mappings. Keep baseline comparisons strict for unchanged-output changes; intentional visual changes require scoped candidate review and documented acceptance with hard checks passing.
- Do not blindly update snapshot baselines or weaken assertions to make tests pass. Report commands run, results and untested areas accurately.

## Observability — mandatory

- Integrate OpenTelemetry through the project telemetry facade. Instrument all important operations with meaningful spans, durations, outcomes and structured logs.
- Provide abundant DEBUG/TRACE logging of decisions, constraints, candidate selection/rejections, solver branches, fallbacks, worker scheduling, action transitions, commits and recovery when enabled for diagnosis. Check log level/sampling before constructing expensive payloads; aggregate hot-loop counters and bound buffers/export work so disabled or overloaded telemetry does not stall frames. Use INFO/WARN/ERROR for their respective operational meanings.
- Propagate trace context through RPC, asynchronous operations and workers. Include appropriate command/request/action IDs, world revision, chunk/entity IDs, provider/package versions and seeds in diagnostic context.
- Close spans on success, failure and cancellation. Keep diagnostic logs separate from domain events. Never log secrets or unnecessary private data.
- Preserve a high-detail development/Studio mode while using configurable filtering, batching and sampling in production. Avoid unbounded cardinality and per-vertex/per-frame span floods. Telemetry failures must not break simulation.

## Performance and resource ownership

- Mobile responsiveness is a governing requirement and release blocker, not later polish. Follow [main plan §0/§13](docs/IMPLEMENTATION_PLAN.md#fundamental-requirement--performance-and-responsiveness-on-weak-devices) and [Stage 1 G24](docs/STAGE_1_WORLD_GENERATOR_PLAN.md#mobile-performance-contract-mandatory). Profile on physical modest smartphones early and repeat after performance-sensitive changes. No unsupported claim of smoothness from desktop-only or emulated runs.
- Use one bounded persistent compute pool with a one-worker progress path; move nontrivial semantic search, planning/geometry/LOD, expensive validation, optical ray batches and fracture preparation off the render thread. Keep snapshots scoped and transferable buffers owned; no full-World copies, per-branch messages, unbounded catch-up or nested worker waits. Measure cloning, GC, scheduling, main-thread upload/activation/disposal and GPU cost as well as worker speed. Enforce per-frame and resident/peak resource budgets. Never relax hard correctness constraints to meet FPS.
- From the first Stage 1 builder, require construction-derived semantic/optical surface bindings, typed attachment/support ports, explicit fracture policy and pinned recipes for applicable breakable objects, and provider-owned LOD recipes. Validate G20–G23 including working baseline optical queries and damage; use shared helpers, preserve identities and avoid eager fine fracture geometry. See [Stage 1](docs/STAGE_1_WORLD_GENERATOR_PLAN.md#builder-owned-construction-optics-fracture-and-lod-mandatory), [Destruction](docs/DESTRUCTION_PLAN.md) and [Vision](docs/SEMANTIC_VISION_PLAN.md).
- Use stable LOD semantics, instancing, culling, appropriate colliders and explicit cleanup. Avoid blocking main-thread generation or unbounded GPU uploads.
- Measure performance-sensitive changes; do not claim optimization without evidence.

## Project issue tracking — mandatory

- Maintain [PROJECT_ISSUES.md](docs/PROJECT_ISSUES.md) as the single project-wide status register. Register discovered bugs, architectural gaps and concrete risks with stable IDs, affected subsystems, severity, status, description, proposed/accepted fix, relevant references and verification gate. Use existing IDs for known problems; never renumber or delete historical entries.
- Distinguish OPEN, DESIGN_ACCEPTED, IN_PROGRESS, IMPLEMENTED and VERIFIED; use DEFERRED, REOPENED and DUPLICATE according to the register. A documentation decision does not prove a runtime fix. Only mark VERIFIED when the relevant verification gate has actually been satisfied; documentation-only issues may be verified by inspecting the documents and checking their links/invariants.
- Record status transitions, actual evidence and fix commits/PRs when available. Keep the summary counts, index and dated history consistent. Link overlapping issues rather than duplicate them; preserve resolved history.
- Update affected normative plans when an architectural repair is approved. Preserve original stress-test counterexamples as regression specifications. Do not adopt pending design proposals or mark them solved without the owner's approval. Report unresolved issues and verification limitations.

## Definition of done

A change is complete when its behavior, strict typing, meaningful documentation, diagnostic instrumentation, tests, visual evidence where applicable, resource cleanup and compatibility consequences are addressed. Update the central issue register and related documentation as applicable. Run relevant checks available in the environment. Report failures, limitations, unverified assumptions and decisions that require owner review. Do not claim an implementation or test run that did not occur.
