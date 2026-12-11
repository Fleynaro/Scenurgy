# Shared generation and solver integration tests

[Integration suite map](../README.md)

Cross-package catalog/rule, role binding, coordinator, capability dispatch, canonical evidence and publication fences. Tests call the real public generation boundaries.

**Representative test:** [generation-coordinator.test.ts](generation-coordinator.test.ts). Run the group from the repository root with `npm exec vitest run tests/integration/generation`.

[Scoped relational rule composition](relational-rules/README.md) tests the same association-to-access requirements for different venue types, with independent evidence and bounded branch-local support.

[Spatial field constraints](spatial-field.test.ts) apply one typed field predicate as a hard
requirement and a soft preference to actual candidate footprint projections. Read the
[evaluation contract](../../../packages/solver/evaluation/README.md) for supported shapes.

[Headless terrain portal publication](terrain-portals.test.ts) sends directed paths with different dimensions through one catalog, traverses both cold reconstructed apertures with native physics, and stresses stale, forged and physically sealed proposals without admitting a second World write.

[Director text review](director-translation/README.md) proves scripted form parity against two actual World installations, scoped discovery, HTTP transport on loopback and stale/cancel behavior. It does not exercise an external language model.

[Functional furnishing](furnishing.test.ts) checks the public multi-object transaction and actual joinery reference measurements, scoped exceptions, replay without replanning and forged spatial proposals.

[Sparse town demand](interior-demand.test.ts) joins the [real provider fixture](detail-town.ts), bounded detail leases, a verified room reservation and cold World recovery. It counts actual materializations and measures CPU geometry bytes across 64 exterior shells, a selected room and its independently demanded underground destination.
