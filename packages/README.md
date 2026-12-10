# Engine packages

[Root](../README.md) · [Architecture](../docs/IMPLEMENTATION_PLAN.md)

Packages expose explicit workspace exports. [Telemetry](telemetry/README.md) owns tracing; [test harness](test-harness/README.md) owns deterministic fixture utilities. Domain, SDK, solver and streaming packages are introduced only when their real contracts are implemented. Runtime and asset providers must not import test helpers.

[Contracts](contracts/README.md) begins the shared deterministic codec and seed utilities without importing renderer or World state. Registration, semantic IR, gateway and persistence are later tasks.

[World](world/README.md) owns the renderer-independent immutable logical projection and upcoming event transaction boundary.

[Solver](solver/README.md) starts the independent finite-domain and resumable feasibility kernel; it does not import concrete packs or mutate World.
