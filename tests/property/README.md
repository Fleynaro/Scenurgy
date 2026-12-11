# Property tests

[Tests](../README.md) · [Harness](../../packages/test-harness/README.md)

[Fixture properties](fixture.test.ts) use a fixed fast-check seed and generated uint32 values; replay the reported seed/path after a failure. Run npm run test:property. These are transport checks, not procedural geometry guarantees.

[Contract properties](contracts.test.ts) verify canonical object-order invariance and safe integer/decimal seed parity with fixed fast-check seeds.

[Spatial solver oracles](spatial-solver.test.ts) exercise the [shared package](../../packages/spatial-solver/README.md)
against independent interval, exhaustive nearest-pair and flood-fill results. Fixed signed
variants cover concavity, edge contact, directed connectivity, resource exhaustion and
reversible search. Run `npm exec vitest run tests/property/spatial-solver.test.ts`.
