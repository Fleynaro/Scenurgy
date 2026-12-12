# Engine packages

[Root](../README.md) · [Architecture](../docs/IMPLEMENTATION_PLAN.md)

Packages expose explicit workspace exports. [Telemetry](telemetry/README.md) owns tracing; [test harness](test-harness/README.md) owns deterministic fixture utilities. Domain, SDK, solver and streaming packages are introduced only when their real contracts are implemented. Runtime and asset providers must not import test helpers.

[Contracts](contracts/README.md) owns the deterministic codec, seed utilities, scoped catalog and typed admission without importing the renderer or World state.

[World](world/README.md) owns the renderer-independent immutable logical projection and in-memory event transaction boundary.

[Solver](solver/README.md) starts the independent finite-domain and resumable feasibility kernel; it does not import concrete packs or mutate World.

[Generation coordination](generation/README.md) owns the attempt-local specialist dependency projection and deterministic component plan.

[Rule SDK](rule-sdk/README.md) compiles trusted pack declarations into checked catalog metadata, discoverable descriptions and serializable programs for the existing solver.

[Asset SDK](asset-sdk/README.md) owns provider request and recipe contracts, construction references and validation of actual geometry buffers. Concrete providers are separate workspaces.

[Asset runtime](asset-runtime/README.md) links exact catalog metadata to authorized provider operations and validates their prepared recipes and CPU outputs.

[Rule SDK](rule-sdk/README.md) compiles typed declarations into pack symbols, formal programs and inspection metadata. [Spatial solver](spatial-solver/README.md) supplies reusable geometric relations and bounded search. [Generation planning](generation/planning/README.md) joins symbolic alternatives to physical trials and the publication barrier.

[Player SDK](player-sdk/README.md) supplies the public form, admission and projection contracts for trusted player extensions.
