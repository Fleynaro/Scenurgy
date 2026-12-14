# AGENTS.md — Scenurgy

These instructions apply to the entire repository, including maintained asset packs. Read [the vector generation architecture](docs/VECTOR_WORLD_GENERATION_PLAN.md) before architectural changes. It is a draft roadmap, not a claim that its proposed interfaces already exist. Preserve owner-approved invariants; record significant deviations in an ADR and explain them to the owner.

## Incremental commits and immediate remote publication — mandatory

Cloud agent sessions and local workspaces are disposable: context limits, cancellation or infrastructure failure can interrupt work without warning. The remote branch must be the durable recovery point.

- Before starting a substantial task, divide it into small, logically cohesive, independently reviewable subtasks. Each completed subtask must produce its own commit. Do not accumulate an entire feature, migration or refactor into one large final commit. Conversely, do not create meaningless micro-commits for individual lines or files when they belong to one coherent change. There is no fixed line-count quota.
- Implement one bounded increment, run its relevant local checks, commit it with a descriptive message, and **immediately push that commit to the authorized remote working branch before starting the next increment**. Never batch several local commits for a later push or postpone publication until the end of the task, the conversation, a final report or remote CI completion.
- Treat commit and push as one checkpoint operation. Verify successful remote publication (the commit is reachable from the intended remote branch); a local commit alone is not a completed checkpoint. When using the GitHub API directly, a successful commit on the intended remote branch satisfies this requirement.
- Keep checkpoints coherent and preferably buildable; use targeted checks rather than waiting for an entire expensive test suite at every increment. If a larger migration needs intermediate steps, preserve compatibility or isolate unfinished behavior and document remaining work. Never claim unrun checks passed.
- If a push fails, resolve the failure promptly and safely before beginning another subtask. Fetch and reconcile concurrent changes without overwriting other agents' work; never force-push or rewrite published history without explicit owner authorization. If publication remains blocked, report the blocker and unpublished commit SHA explicitly; do not silently continue accumulating local-only work.
- Apply this workflow to all agents and delegated subagents, including documentation, refactoring, asset packs and tests. Coordinate branch ownership and integration to avoid concurrent overwrites. Before reporting completion or pausing, publish any remaining coherent changes and report the remote commit SHA(s). Do not rely on a final cleanup opportunity or advance warning of session limits.

## Asset variation is an architectural requirement

- The director may specify any supported characteristic at any level, from a distribution to one component of an individual object. The engine resolves unspecified details autonomously within the stated spatial context, physical constraints and budgets.
- See [asset pack builder gates](asset-packs/AGENTS.md#4-maximum-composable-variation-and-reproducible-examples). Parameterize parts and combine their controls; an era or style label is an editable preset, not an object-wide enum or an alternate implementation. Design for combinations not seen in examples, like validating a model on held-out data rather than memorizing its training set. Keep each builder's parameter reference and actual render screenshots in its README.

## World generation architecture

- `asset-packs/generation` owns canonical vector admission, world-space planning,
  deterministic completion and provider resolution. New World opens the editor
  in `apps/client/generation`. Preview generation uses the dedicated Worker
  pool. Read the [generation plan](docs/VECTOR_WORLD_GENERATION_PLAN.md), the
  [public contract](asset-packs/generation/contracts.ts) and the
  [editor guide](apps/client/generation/README.md).
- Author points, lines and polygons in metres. Inherit individual axes with
  explicit precedence and override them at a narrower scope. Zero is a value,
  not an unset field. Resolve unspecified detail deterministically from the
  seed, geography and available providers. Do not add general-purpose
  inference or a parallel world-generation route.
- Keep spatial planning, local asset construction and render presentation
  separate. Select independent builders via the class resolver; a new
  compatible builder requires a registration, not a new central branch.
  Never hardcode behavior based on preset names, seeds or exact test inputs.
- Reject invalid, conflicting, unsupported or over-budget requests explicitly.
  Keep terrain and street joins stable across signed pages and job ordering.
  Keep true geometry, material, named-part, collision and LOD evidence separate
  from placeholders or metadata assertions.
- Before a change, ask how it behaves when scale, seed, topology, context,
  provider, order or chunk boundaries vary. Check two materially different
  production-path outcomes and a negative when pertinent. Measure covered
  geometry, determinism, work and resource use, not merely output counts.
- Consult the relevant [documentation](docs/README.md), including
  [testing](docs/TESTING_PLAN.md), [materials](docs/MATERIALS_PLAN.md),
  [semantic vision](docs/SEMANTIC_VISION_PLAN.md) and
  [destruction](docs/DESTRUCTION_PLAN.md) for independent features. A preview
  does not imply gameplay integration, persistent saves or mobile readiness.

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

## Semantic file and folder tree — mandatory

- Keep the repository a clear, intentional tree organized by responsibility. At a glance, a maintainer should be able to find the entry point, the placement algorithms, their geometry or runtime implementation, and the relevant tests. Do not leave unrelated modules in a flat application root or add more prefixed siblings to an existing pile.
- Reserve application and package roots for public entry points, manifests, configuration, and the root README. Group feature-specific files under a descriptive feature folder; group genuinely shared code under the layer that owns it. Do not name a reusable verifier, solver, or renderer after the first example that used it.
- Use descriptive folder and file names that explain ownership. Introduce meaningful subfolders when a feature or layer begins to span distinct responsibilities; do not replace a flat pile with a `misc` bucket, placeholder folders, unnecessary one-file wrappers, or a maze of barrel re-exports.
- Preserve intended dependency direction and public package entry points. When moving code, update all imports, worker/entry URLs, test paths, coverage rules, and documentation links together. A structure-only change must not silently change behavior, save data, catalog pins, or public contracts.
- Every new or moved maintained folder must have a substantive linked `README.md`. The parent README should show the relevant child branches, and each child should identify its purpose, boundaries, entry points and validation. Update the tree and README in the same change as the files, never as an optional follow-up.

## Comprehensive directory and builder documentation — fundamental requirement

**Documentation is a fundamental engineering requirement and a release gate, equal to correctness, extensibility and performance.** The project must remain understandable to a new human or coding agent without reverse-engineering its own implementation.

- Every maintained repository directory and subdirectory, including workspace roots, modules, asset packs, individual builder folders, shared helpers, tests, tools and documentation folders, must contain a substantive English `README.md`. Create it with the directory, not in a later cleanup. Generated output, dependency/vendor caches, VCS internals and other non-maintained directories are excluded; document their purpose and regeneration in the owning README. The repository root README is the entry point; each parent README links to its relevant child READMEs, and each child links back to its parent and governing contracts.
- A module README explains purpose and non-goals, responsibility/ownership, entry points and public contracts, dependencies and callers, data/control flow, algorithms and rationale, invariants and assumptions, inputs/outputs and failure cases, resource/thread/worker lifecycle where applicable, examples, tests/reproduction and known limitations. Use relative links to source, schemas, tests, neighboring modules, relevant plans and ADRs. Mark planned versus implemented behavior honestly. Avoid duplicated stale specifications; link to authoritative contracts.
- Every concrete builder implementation is a focused, named TypeScript class in its own documented folder, implementing the applicable SDK interface(s), exposed by the existing registry/manifest. A provider may expose several cohesive operations; alternative algorithms may have different classes, not one class per style or tiny helper. Prefer composition and pure math helpers; do not invent a mandatory base-class hierarchy or store mutable World/job state in singleton instances. Instantiate through trusted pack exports on the appropriate side of the worker boundary; wire descriptors are data, not serialized class instances. Document constructor dependencies and lifecycle.
- Each builder README additionally describes supported semantic types/capabilities and parameter schema (meaning, units, ranges, defaults, combinations and constraints), styles and variation/seed policy, mathematical construction and coordinate frames, stages and pseudocode/diagrams where useful, solver/placement constraints, numerical tolerances and degeneracies, complexity and budgets, composition/dependency ports, actual geometry/semantic parts, material slots, collision/optical/support/fracture/LOD contracts where applicable, failure behavior, fixtures/canonical views, visual evidence links and exact commands to reproduce. Describe unsupported features explicitly.
- Write abundant, meaningful English TSDoc and inline comments throughout the codebase, particularly geometric and mathematical solvers. Document every parameter, return contract, class, field and method; explain why each non-obvious computation, branch, tolerance, equation, coordinate conversion, workaround, fallback or ordering constraint exists, what invariant it protects, and why alternatives are unsuitable when relevant. Use derivations or references for complex math. Comment density follows algorithm complexity, not a numeric quota: never pad with syntax restatements or misleading boilerplate. Keep explanations next to the code and update them with behavior.
- In every change, review affected README files, cross-links, comments and examples. CI must check maintained-directory README presence and local documentation links (including code/README references where statically resolvable), and review must assess actual substance and accuracy; a blank/template README or comment count is not compliance. Missing or misleading documentation blocks completion. Document exceptions narrowly in the owning README and require review.

Generation examples are editable vector documents. Use the same admission and engine path as new input.

## Tests and visual validation — mandatory

- Add or update unit and integration tests for every meaningful behavior change. Cover success, failure, boundary cases and relevant regressions. Prefer property-based and deterministic tests for procedural algorithms.
- Use Playwright for browser end-to-end and visual regression tests. For builders and rendering changes, capture reproducible screenshots with fixed seeds, cameras, lighting and readiness conditions; inspect the actual visual output and correct defects. Preserve useful visual evidence.
- Generated assets must look materially believable in the production renderer under a deliberately lit scene, not merely pass an unlit preview. Apply and verify the [asset-pack realism and PBR gate](asset-packs/AGENTS.md#6-visual-realism-and-efficient-pbr); measure the cost of the finished asset at each LOD. **Do not bake scene lighting into any asset texture or vertex channel.**
- Use the [shared contextual presentation and HD rules](asset-packs/AGENTS.md#7-reusable-context-scenes-and-material-quality) in Models and in README captures. Compose one generic stage from reusable environments across pack boundaries; never add per-object scene code. Expose Eco, Standard, HD and Ultra HD independently of mesh LOD and physical evidence; keep renderer selection composable and budgeted.
- Apply the [device budget and geometry-quality standard](asset-packs/AGENTS.md#10-device-budgets-and-geometry-quality). Keep distance LOD, geometry budget and material settings independent; make close-ups and constrained devices intentional build targets.
- Apply the [runtime interaction and simulation-control standard](asset-packs/AGENTS.md#9-runtime-interactions-and-simulation-controls): actor-visible controls belong to real semantic component instances and remain independent of build recipes, damage and effect quality. See also the [game-facing inventory and linked-motion requirements](asset-packs/AGENTS.md#91-game-facing-inventory-and-linked-motion).
- Check semantic parts, geometry validity, colliders, interactions, resource budgets, determinism, disposal and LOD consistency where applicable. Screenshots do not replace these assertions.
- Test event replay, save/load, context conflicts and overrides, concurrent generation, stale revisions, cancellation and cross-chunk continuity when changing those systems.
- Execute the narrative regression gates corresponding to N01–N08 before claiming the affected feature works; use scripted director, virtual-clock race/crash schedules and actual runtime readiness checks before LLM integration.
- For every changed visual provider, run its targeted fixture matrix, render four canonical orthographic sides plus perspective (or appropriate location views), OPEN the actual PNG/contact sheets with an image-capable tool, inspect and fix defects, then rerun and inspect. Use independent hard probes for support, forbidden collisions, clearances, actual semantic bindings and applicable budgets. A path or passing pixel diff alone is not visual review. If images cannot be inspected, report review pending.
- Use the shared fixture runner and report/repro protocol, preserve minimized failing inputs/seeds/schedules, enforce coverage and applicable gate mappings. Keep baseline comparisons strict for unchanged-output changes; intentional visual changes require scoped candidate review and documented acceptance with hard checks passing.
- Do not blindly update snapshot baselines or weaken assertions to make tests pass. Report commands run, results and untested areas accurately.

## Observability — mandatory

- Integrate OpenTelemetry through the project telemetry facade. Instrument all important operations with meaningful spans, durations, outcomes and structured logs.
- Provide abundant DEBUG/TRACE logging of decisions, constraints, candidate selection/rejections, planner decisions, fallbacks, worker scheduling, action transitions, commits and recovery when enabled for diagnosis. Check log level/sampling before constructing expensive payloads; aggregate hot-loop counters and bound buffers/export work so disabled or overloaded telemetry does not stall frames. Use INFO/WARN/ERROR for their respective operational meanings.
- Propagate trace context through RPC, asynchronous operations and workers. Include appropriate command/request/action IDs, world revision, chunk/entity IDs, provider/package versions and seeds in diagnostic context.
- Close spans on success, failure and cancellation. Keep diagnostic logs separate from domain events. Never log secrets or unnecessary private data.
- Preserve a high-detail development/Studio mode while using configurable filtering, batching and sampling in production. Avoid unbounded cardinality and per-vertex/per-frame span floods. Telemetry failures must not break simulation.

## Performance and resource ownership

- Mobile responsiveness is a governing requirement, not later polish. Profile on physical modest smartphones early and repeat after performance-sensitive changes. No unsupported claim of smoothness from desktop-only or emulated runs.
- Use one bounded persistent compute pool with a one-worker progress path; move nontrivial planning/geometry/LOD, expensive validation, optical ray batches and fracture preparation off the render thread. Keep snapshots scoped and transferable buffers owned; no full-World copies, per-branch messages, unbounded catch-up or nested worker waits. Measure cloning, GC, scheduling, main-thread upload/activation/disposal and GPU cost as well as worker speed. Enforce per-frame and resident/peak resource budgets. Never relax hard correctness constraints to meet FPS.
- Require construction-derived semantic/optical surface bindings, typed attachment/support ports, explicit applicable fracture policy and provider-owned LOD. Apply the [asset fracture standards](asset-packs/AGENTS.md#8-continuous-solid-fracture-and-object-specific-section-materials) for solid stock, real cavities, glazing, partitions, protected boundaries and ground support. Use shared helpers and avoid eager fine fracture geometry. See [Destruction](docs/DESTRUCTION_PLAN.md) and [Vision](docs/SEMANTIC_VISION_PLAN.md).
- Use stable LOD semantics, instancing, culling, appropriate colliders and explicit cleanup. Avoid blocking main-thread generation or unbounded GPU uploads.
- Measure performance-sensitive changes; do not claim optimization without evidence.

## Project issue tracking — mandatory

- Maintain [PROJECT_ISSUES.md](docs/PROJECT_ISSUES.md) as the single project-wide status register. Register discovered bugs, architectural gaps and concrete risks with stable IDs, affected subsystems, severity, status, description, proposed/accepted fix, relevant references and verification gate. Use existing IDs for known problems; never renumber or delete historical entries.
- Distinguish OPEN, DESIGN_ACCEPTED, IN_PROGRESS, IMPLEMENTED and VERIFIED; use DEFERRED, REOPENED and DUPLICATE according to the register. A documentation decision does not prove a runtime fix. Only mark VERIFIED when the relevant verification gate has actually been satisfied; documentation-only issues may be verified by inspecting the documents and checking their links/invariants.
- Record status transitions, actual evidence and fix commits/PRs when available. Keep the summary counts, index and dated history consistent. Link overlapping issues rather than duplicate them; preserve resolved history.
- Update affected normative plans when an architectural repair is approved. Preserve original stress-test counterexamples as regression specifications. Do not adopt pending design proposals or mark them solved without the owner's approval. Report unresolved issues and verification limitations.

## Definition of done

A change is complete only after the applicable anti-specialization review and evidence above pass, and its behavior, strict typing, meaningful documentation, diagnostic instrumentation, tests, visual evidence where applicable, resource cleanup and compatibility consequences are addressed. Update the central issue register and related documentation as applicable. Run relevant checks available in the environment. Report failures, limitations, unverified assumptions and decisions that require owner review. Do not claim an implementation or test run that did not occur.
