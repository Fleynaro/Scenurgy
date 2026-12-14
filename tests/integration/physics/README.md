# Native physics queries integration tests

[Integration suite map](../README.md)

Shared Havok construction and query fixtures. Scenario-specific traversal oracles live with their layout tests rather than changing the meaning of a generic contact query.

**Representative test:** [capsule-sweep.test.ts](capsule-sweep.test.ts). Run the group from the repository root with `npm exec vitest run tests/integration/physics`.

[Grounded traversal](grounded-traversal.test.ts) uses the same Havok chamber to exercise the [runtime controller](../../../apps/client/physics/traversal/README.md) against cold World passage colliders, analytic slopes, gaps and stale ownership. Its oracle reads real native metres, not a camera position or render pick.

[Static contact leases](static-contacts.test.ts) test the [production adapter](../../../apps/client/physics/static-contacts/README.md) with a real cold World, tampered or mutable resources, crossed frames, a competing body, and explicit native cleanup.
