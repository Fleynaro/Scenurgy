# Optical reference integration

[Integration suite](../README.md) · [Perception module](../../../apps/client/perception/README.md)

[Static ray tests](static-optical-rays.test.ts) run the real, stamped CPU query over validated indexed triangles, not collider picks. An analytic pair of 0.8 panes yields 0.64 throughput even on their shared triangulation seams. The cases distinguish resident and missing intervals, actual aperture, first opaque hit, unknown optical conventions, tiny gaps, stale pose epochs and bounded work. No screenshots or recognition claims follow from these narrow measurements.

Run `npm exec vitest run tests/integration/perception` from the repository root.

The shared [planar fixture](optical-fixture.ts) supports both reference and worker backends. [Worker tests](worker-optical-rays.test.ts) dispatch over a transferable, deliberately fault-injectable pool port. [Real browser cases](../../browser/optical-worker.spec.ts) additionally exercise a retained worker index, cancellation, eviction and actual module loading.

[Scoped surface observations](surface-observation.test.ts) exercise the actual nine-ray field over independently placed planar geometry. Two 0.8 panes transmit 0.64 to an opaque target, so a 0.60 recognition threshold qualifies and 0.65 does not. The nearer opaque surface hides the object behind it. Unfamiliar appearance, coverage gaps and a changed eye cannot disclose privileged names.

[Reading room](furnishing-rays.test.ts) starts from two ordinary [Furniture layout requests](reading-room.ts) differing only in first-seat direction. The [floor harness](reading-floor.ts) transfers the actual proposal and measurement packets through a local worker port, recovers the public catalog and owner bindings, and independently rebuilds all six retained reference meshes. Queries identify the exposed trestle or slab, each upholstered front, the wood behind it, seat contact height and clear side at the solved positions. The CPU snapshot covers the furniture in this empty floor grant, not a rendered viewport or actor recognition. A valid coarse representation cannot stand in for reference geometry; missing coverage and stale epochs disclose no hit. Contradictory hard directions leave no domain events or terminal receipt. A separately authorized host cancellation resolves the reserved identity, leaving only that receipt on cold replay.
