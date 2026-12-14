# Optical reference integration

[Integration suite](../README.md) · [Perception module](../../../apps/client/perception/README.md)

[Static ray tests](static-optical-rays.test.ts) run the real, stamped CPU query over validated indexed triangles, not collider picks. An analytic pair of 0.8 panes yields 0.64 throughput even on their shared triangulation seams. The cases distinguish resident and missing intervals, actual aperture, first opaque hit, unknown optical conventions, tiny gaps, stale pose epochs and bounded work. No screenshots or recognition claims follow from these narrow measurements.

Run `npm exec vitest run tests/integration/perception` from the repository root.

The shared [planar fixture](optical-fixture.ts) supports both reference and worker backends. [Worker tests](worker-optical-rays.test.ts) dispatch over a transferable, deliberately fault-injectable pool port. [Real browser cases](../../browser/optical-worker.spec.ts) additionally exercise a retained worker index, cancellation, eviction and actual module loading.

[Scoped surface observations](surface-observation.test.ts) exercise the actual nine-ray field over independently placed planar geometry. Two 0.8 panes transmit 0.64 to an opaque target, so a 0.60 recognition threshold qualifies and 0.65 does not. The nearer opaque surface hides the object behind it. Unfamiliar appearance, coverage gaps and a changed eye cannot disclose privileged names.

### Bounded optical candidates (test-only)

This is a CPU proof, not an installed Worker transport, dispatch count, or mobile performance result. Source backing bytes and two candidate copies, both receipts and the directory are charged in the model. The full offline triangle index for the oracle is separate; the shipping worker still refuses this room. A real integration must obtain prior certified geometry without synchronously indexing the whole scene on the player thread.

The [offline candidate oracle](optical-candidates.test.ts) compares a reduced
indexed candidate view with full reference results. It checks omitted owners,
omitted nearer surfaces, changed stamp and submicrometre ambiguity. This is an
independent CPU proof, not a renderer or a scene-discovery claim.
