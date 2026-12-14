# Native physics queries integration tests

[Integration suite map](../README.md)

Shared Havok construction and query fixtures. Scenario-specific traversal oracles live with their layout tests rather than changing the meaning of a generic contact query.

**Representative test:** [capsule-sweep.test.ts](capsule-sweep.test.ts). Run the group from the repository root with `npm exec vitest run tests/integration/physics`.

[Static contact leases](static-contacts.test.ts) test the [production adapter](../../../apps/client/physics/static-contacts/README.md) with a real cold World, tampered or mutable resources, crossed frames, a competing body, and explicit native cleanup.

[Grounded stairs](grounded-flights.test.ts) and [seams](grounded-seams.test.ts)
exercise the runtime controller with real indexed geometry, including signed
reorientation, missing support and intentional obstruction. [Static contact
leases](static-contacts.test.ts) verify tampered and mutable resources, crossed
frames, competing bodies and native cleanup without creating a World.

[Drive residency](drive-residency.test.ts) holds a real Havok chassis at
the edge of a delayed, signed 3 × 3 foreground. Flat test packets and
a NullEngine isolate the [runtime handoff](../../../apps/client/games/drive/README.md):
an uploaded neighbour cannot support tyres until it becomes visible. The
car must keep its pose, then drive beyond the old edge without falling.
