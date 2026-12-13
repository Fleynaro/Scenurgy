# Property tests

[Tests](../README.md) · [Harness](../../packages/test-harness/README.md)

[Fixture properties](fixture.test.ts) use a fixed fast-check seed and generated uint32 values; replay the reported seed/path after a failure. Run npm run test:property. These are transport checks, not procedural geometry guarantees.

[Contract properties](contracts.test.ts) verify canonical object-order invariance and safe integer/decimal seed parity with fixed fast-check seeds.

[Spatial solver oracles](spatial-solver.test.ts) exercise the [shared package](../../packages/spatial-solver/README.md)
against independent interval, exhaustive nearest-pair and flood-fill results. Fixed signed
variants cover concavity, edge contact, directed connectivity, resource exhaustion and
reversible search. Run `npm exec vitest run tests/property/spatial-solver.test.ts`.

[Native face/box incidence](clearance-box.test.ts) compares an allocation-free
separating-axis predicate with independent six-plane polygon clipping over 256
seeded faces and their translated/reversed controls. It also checks crossing
without a vertex hit, oblique misses and a tangent degenerate segment.

[Combined site properties](site-composition.test.ts) test the editor decoder and the real installed `World.Generate` registry, not the planner in isolation. Eight symmetries × eight fast-check cases (seeds `75193 + 101 × orientation`) each have a positive and a contradictory branch. The 128 requests change world seed, scale, use, stock, name, quantity, order and finish. A named population member and another service share intersecting concave scopes, with a bent watercourse between two connected endpoints. Independent integer-cell membership, cold footprint and road flood checks do not call the solver. A negative water mark or a fully barred road cut must never publish partial World events or receipts. Replay the reported property seed and shrink path with `npm exec vitest run tests/property/site-composition.test.ts` and fast-check's `path` option. The development cohort does not replace fresh release challenges, actual surface sweeps or inspection of rendered results.
