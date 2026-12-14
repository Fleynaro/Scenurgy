# Engine packages

[Root](../README.md) · [Generation architecture](../docs/VECTOR_WORLD_GENERATION_PLAN.md)

Packages expose explicit workspace contracts. The [vector generator](../asset-packs/generation/README.md)
uses shared utilities but owns world planning, its class resolver and the
verified geometry sent to the client.

- [Contracts](contracts/README.md): checked engine and asset data.
- [World](world/README.md): renderer-independent entity state and events.
- [Asset SDK](asset-sdk/README.md): recipes, part bindings and draw data.
- [Asset runtime](asset-runtime/README.md): recipe preparation and shared
  runtime operations.
- [Telemetry](telemetry/README.md): tracing and bounded diagnostic export.
- [Test harness](test-harness/README.md): deterministic fixture and
  comparison utilities; not imported by runtime code.
