# Property tests

[Tests](../README.md) · [Harness](../../packages/test-harness/README.md)

[Fixture properties](fixture.test.ts) use a fixed fast-check seed and generated uint32 values; replay the reported seed/path after a failure. Run npm run test:property. These are transport checks, not procedural geometry guarantees.
