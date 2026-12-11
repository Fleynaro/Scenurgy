# Optical reference integration

[Integration suite](../README.md) · [Perception module](../../../apps/client/perception/README.md)

[Static ray tests](static-optical-rays.test.ts) run the real, stamped CPU query over validated indexed triangles, not collider picks. An analytic pair of 0.8 panes yields 0.64 throughput even on their shared triangulation seams. The cases distinguish resident and missing intervals, actual aperture, first opaque hit, unknown optical conventions, tiny gaps, stale pose epochs and bounded work. No screenshots or recognition claims follow from these narrow measurements.

Run `npm exec vitest run tests/integration/perception` from the repository root.

The shared [planar fixture](optical-fixture.ts) supports both reference and worker backends. [Worker tests](worker-optical-rays.test.ts) dispatch over a transferable, deliberately fault-injectable pool port. [Real browser cases](../../browser/optical-worker.spec.ts) additionally exercise a retained worker index, cancellation, eviction and actual module loading.

[Scoped surface observations](surface-observation.test.ts) exercise the actual nine-ray field over independently placed planar geometry. Two 0.8 panes transmit 0.64 to an opaque target, so a 0.60 recognition threshold qualifies and 0.65 does not. The nearer opaque surface hides the object behind it. Unfamiliar appearance, coverage gaps and a changed eye cannot disclose privileged names.
