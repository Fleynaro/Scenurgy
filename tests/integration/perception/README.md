# Optical reference integration

[Integration suite](../README.md) · [Perception module](../../../apps/client/perception/README.md)

[Static ray tests](static-optical-rays.test.ts) run the real, stamped CPU query over validated indexed triangles, not collider picks. An analytic pair of 0.8 panes yields 0.64 throughput even on their shared triangulation seams. The cases distinguish resident and missing intervals, actual aperture, first opaque hit, unknown optical conventions, tiny gaps, stale pose epochs and bounded work. No screenshots or recognition claims follow from these narrow measurements.

Run `npm exec vitest run tests/integration/perception` from the repository root.
