# AGENTS.md — Scenurgy

These instructions apply to the entire repository, including maintained asset packs. Read [the engine architecture and implementation plan](docs/IMPLEMENTATION_PLAN.md) before architectural changes. It is a draft roadmap, not a claim that its proposed interfaces already exist. Preserve owner-approved invariants; record significant deviations in an ADR and explain them to the owner.

## Architecture

- Scenurgy is a general-purpose high-level game and cinematic engine. Do not hardcode story-specific or asset-specific behavior into the engine.
- The single-player client owns World state and simulation. The director supplies intentions and controls narrative progression; it does not override physical constraints or committed facts.
- Keep logical World separate from Babylon.js runtime objects. Reuse Babylon.js capabilities rather than reimplementing rendering, physics or animation unnecessarily.
- Distinguish commands, running actions, immutable domain events and presentation. All durable state mutations go through the authoritative event/transaction pipeline. Restore must not replay historical side effects.
- Keep semantic RDF facts, typed requirements, scoped rules, parameter solving and spatial solving distinct. The director uses declarative JSON; TypeScript rule authors use typed SDK wrappers over the same representation. Never silently weaken hard requirements.
- Concrete builders and content belong to independently deliverable asset packs. Core may depend on SDK contracts, not concrete providers. Packs may extend semantics and mechanics only through public, versioned interfaces.
- Workers return validated proposals; they do not directly mutate World. Bound concurrency, preserve chunk continuity, reject stale results, and use deterministic seeds and stable IDs. Respect committed generation decisions and versioned asset dependencies.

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
- Do not blindly update snapshot baselines or weaken assertions to make tests pass. Report commands run, results and untested areas accurately.

## Observability — mandatory

- Integrate OpenTelemetry through the project telemetry facade. Instrument all important operations with meaningful spans, durations, outcomes and structured logs.
- Provide abundant DEBUG/TRACE logging of decisions, constraints, candidate selection/rejections, solver branches, fallbacks, worker scheduling, action transitions, commits and recovery. Use INFO/WARN/ERROR for their respective operational meanings.
- Propagate trace context through RPC, asynchronous operations and workers. Include appropriate command/request/action IDs, world revision, chunk/entity IDs, provider/package versions and seeds in diagnostic context.
- Close spans on success, failure and cancellation. Keep diagnostic logs separate from domain events. Never log secrets or unnecessary private data.
- Preserve a high-detail development/Studio mode while using configurable filtering, batching and sampling in production. Avoid unbounded cardinality and per-vertex/per-frame span floods. Telemetry failures must not break simulation.

## Performance and resource ownership

- Design for mobile devices from the outset. Bound workers, jobs, caches and resource residency; transfer large buffers where appropriate.
- Use stable LOD semantics, instancing, culling, appropriate colliders and explicit cleanup. Avoid blocking main-thread generation or unbounded GPU uploads.
- Measure performance-sensitive changes; do not claim optimization without evidence.

## Definition of done

A change is complete when its behavior, strict typing, meaningful documentation, diagnostic instrumentation, tests, visual evidence where applicable, resource cleanup and compatibility consequences are addressed. Run relevant checks available in the environment. Report failures, limitations, unverified assumptions and decisions that require owner review. Do not claim an implementation or test run that did not occur.
