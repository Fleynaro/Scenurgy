# Native physics queries integration tests

[Integration suite map](../README.md)

Shared Havok construction and query fixtures. Scenario-specific traversal oracles live with their layout tests rather than changing the meaning of a generic contact query.

**Representative test:** [capsule-sweep.test.ts](capsule-sweep.test.ts). Run the group from the repository root with `npm run test:integration -- tests/integration/physics`.
