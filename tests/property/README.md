# Property tests

[Tests](../README.md) · [Harness](../../packages/test-harness/README.md)

[Fixture properties](fixture.test.ts) use a fixed fast-check seed and generated uint32 values; replay the reported seed/path after a failure. Run npm run test:property. These are transport checks, not procedural geometry guarantees.

[Contract properties](contracts.test.ts) verify canonical object-order invariance and safe integer/decimal seed parity with fixed fast-check seeds.

[Native face/box incidence](clearance-box.test.ts) compares an allocation-free
separating-axis predicate with independent six-plane polygon clipping over 256
seeded faces and their translated/reversed controls. It also checks crossing
without a vertex hit, oblique misses and a tangent degenerate segment.
