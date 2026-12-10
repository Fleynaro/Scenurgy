# Engine packages

[Root](../README.md) · [Architecture](../docs/IMPLEMENTATION_PLAN.md)

Packages expose explicit workspace exports. [Telemetry](telemetry/README.md) owns tracing; [test harness](test-harness/README.md) owns deterministic fixture utilities. Domain, SDK, solver and streaming packages are introduced only when their real contracts are implemented. Runtime and asset providers must not import test helpers.
