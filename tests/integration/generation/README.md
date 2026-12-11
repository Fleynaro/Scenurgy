# Shared generation and solver integration tests

[Integration suite map](../README.md)

Cross-package catalog/rule, role binding, coordinator, capability dispatch, canonical evidence and publication fences. Tests call the real public generation boundaries.

**Representative test:** [generation-coordinator.test.ts](generation-coordinator.test.ts). Run the group from the repository root with `npm exec vitest run tests/integration/generation`.

[Scoped relational rule composition](relational-rules/README.md) tests the same association-to-access requirements for different venue types, with independent evidence and bounded branch-local support.

[Spatial field constraints](spatial-field.test.ts) apply one typed field predicate as a hard
requirement and a soft preference to actual candidate footprint projections. Read the
[evaluation contract](../../../packages/solver/evaluation/README.md) for supported shapes.

[Headless terrain portal publication](terrain-portals.test.ts) sends directed paths with different dimensions through one catalog, traverses both cold reconstructed apertures with native physics, and stresses stale, forged and physically sealed proposals without admitting a second World write.
